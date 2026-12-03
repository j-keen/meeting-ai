// @ts-check
// meeting-session.js - The single owner of the meeting lifecycle.
//
//   idle ──start()──▶ recording ──pause(reason)──▶ paused ──markEnded()──▶ ended
//                        ▲                           │                       │
//                        └──────── resume() ─────────┴───────────────────────┘
//   idle ──adoptDraft()/adoptImport()──▶ paused        any ──loadMeeting()──▶ ended (source=loaded)
//   any  ──reset()──▶ idle
//
// Everything else is a logged no-op. This module is the only writer of state.phase
// (besides the legacy accessors in event-bus.js), the only place STT callbacks are
// built, the only place recording timers are registered/cleared, and the only
// visibilitychange listener in the app.

import { state, on, emit } from './event-bus.js';
import { createSTT } from './stt.js';
import { createTimerGroup } from './session-timers.js';
import { syncSessionUI, setSessionStatusOverride, renderClock } from './session-ui.js';
import {
  showToast, showInterim, clearInterim, addTranscriptLine, addMemoLine, renderAnalysis,
  updateTranscriptLineUI, showTranscriptConnecting, showTranscriptWaiting,
  resetTranscriptEmpty, resetAiEmpty, resetChatEmpty,
} from './ui.js';
import { t } from './i18n.js';
import { startAudioRecording, stopAudioRecording, isAudioRecording, importRecordingPart } from './audio-recorder.js';
import { loadChatHistory } from './chat.js';
import * as wakeLock from './wake-lock.js';
import { noteSpeechActivity, attachStreamLevel, detachStreamLevel } from './mic-level.js';
import { startKeepAlive, stopKeepAlive, isMobileLike } from './background-keepalive.js';

const $ = (sel) => document.querySelector(sel);

const MAX_RECORDING_MS = 6 * 60 * 60 * 1000;

/** Timers that live only while phase === 'recording' (cleared on every pause). */
export const recTimers = createTimerGroup();
/** Timers that live for the whole meeting (draft autosave); cleared on reset(). */
export const sessionTimers = createTimerGroup();

/** @type {ReturnType<typeof createSTT> | null} */
let stt = null;
let webspeechFatalCount = 0;
let switchOfferShown = false;
let connectedShown = false;   // "connected" toast once per recording run, not per engine restart
let sttRecoverAttempts = 0;   // silent auto-recovery after an engine gives up

/**
 * Hooks let recording.js keep analysis/persistence logic without a circular import.
 * @type {{
 *   onFinalLine?: (line: any) => void,
 *   onReplaceLine?: (line: any) => void,
 *   autoSave?: () => void,
 *   onRecordingTimers?: (timers: ReturnType<typeof createTimerGroup>) => void,
 *   onSessionTimers?: (timers: ReturnType<typeof createTimerGroup>) => void,
 *   clearDraftRecovery?: () => void,
 *   onReset?: () => void,
 * }}
 */
let hooks = {};

export function configureSession(h) {
  hooks = { ...hooks, ...h };
}

export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

export function getPhase() {
  return state.phase;
}

export function getTotalPausedMs() {
  return state.pausedDuration + (state.pauseStartTime ? Date.now() - state.pauseStartTime : 0);
}

/** Elapsed meeting time in ms, excluding pauses. */
/** Timestamp of the last transcript line or memo, or null when there is no content. */
function lastActivityTs() {
  const ts = [
    ...state.transcript.map(l => l.timestamp),
    ...state.memos.map(m => m.timestamp),
  ].filter(Boolean);
  return ts.length ? Math.max(...ts) : null;
}

export function getElapsedMs() {
  if (!state.meetingStartTime) return 0;
  if (state.source === 'loaded' && state.phase !== 'recording') {
    // A saved meeting's clock is frozen at its last activity, never wall-clock time.
    const last = lastActivityTs();
    return last ? Math.max(0, last - state.meetingStartTime) : 0;
  }
  return Math.max(0, Date.now() - state.meetingStartTime - getTotalPausedMs());
}

function log(msg) {
  if (state.settings?.debugLifecycle) console.log(`[session] ${msg}`);
}

function applyPhase(to, reason) {
  const from = state.phase;
  if (from === to) return;
  state.phase = to;
  log(`${from}→${to} (${reason})`);
  emit('session:transition', { from, to, reason });
}

// Any transition (including legacy setters in event-bus.js) re-syncs the chrome
// and keeps the wake lock in step with the phase.
on('session:transition', ({ to }) => {
  syncSessionUI();
  if (to === 'recording') acquireWakeLock();
  else releaseWakeLock();
});

// ===== Wake lock =====
let wakeLockWarned = false;
async function acquireWakeLock() {
  if (state.settings?.keepScreenAwake === false) return;
  if (!wakeLock.isSupported()) return;
  const ok = await wakeLock.acquire();
  // Only phones/tablets need this warning — on desktop the screen timeout doesn't
  // stop recording, so a toast there is just noise.
  if (!ok && !wakeLockWarned && isTouchDevice()) {
    wakeLockWarned = true;
    showToast(t('toast.wake_lock_failed'), 'warning');
  }
}
function isTouchDevice() {
  if (isMobileLike()) return true;
  try { return !!window.matchMedia?.('(pointer: coarse)').matches; } catch { return false; }
}
async function releaseWakeLock() {
  await wakeLock.release();
}

// ===== STT =====

/**
 * The one place STT callbacks are built. Used by start(), resume() and the
 * background-return restart so they can never drift apart again.
 */
export function buildSttCallbacks({ withStream }) {
  const meetingId = state.meetingId;
  return {
    language: state.settings.language || 'ko',
    settings: state.settings,
    // For engines that record and number lines themselves (the Android app's service).
    session: {
      id: meetingId,
      recordAudio: !!state.settings.audioRecording,
      getElapsedMs,
      seqFloor: lastNativeSeq(),
      isCurrent: () => state.meetingId === meetingId,
      storeRun: (part) => importRecordingPart(meetingId, part),
      onRecordingImported: () => {
        if (state.meetingId !== meetingId) return;
        state._audioRecorded = true; // end-meeting audio download / hasAudio / diarize
        syncSessionUI();
      },
    },
    // Any engine that owns a mic stream hands it (or a clone) here: desktop Web Speech at
    // start, the cloud engine on every start. A new run starts when the recorder isn't
    // already capturing — at session start, or when a restarted engine replaces a mic the
    // OS took away. Stays on-device (audio-recorder.js); diarize.js uploads only on request.
    onRecordingStream: (stream) => {
      const wanted = state.settings.audioRecording && state.meetingId
        && (withStream || state._audioRecorded) && !isAudioRecording();
      if (wanted) {
        try {
          startAudioRecording(state.meetingId, stream);
          state._audioRecordingActive = true;
          state._audioRecorded = true; // survives pause: end-meeting audio download / hasAudio
          // Pocket-mode meter on the recorder's stream (no second mic) — unless the engine
          // already meters its own capture graph (cloud).
          if (stt?.engineName !== 'cloud') attachStreamLevel(stream);
          syncSessionUI();
        } catch (err) {
          // Audio capture is optional; never let it block transcription.
          log(`audio recording unavailable: ${err.message}`);
          stream.getTracks().forEach(tr => tr.stop());
        }
      } else {
        stream.getTracks().forEach(tr => tr.stop());
      }
    },
    onInterim: (text) => { noteSpeechActivity(); showInterim(text); },
    // startedAt: when the utterance began (engines that deliver late, e.g. after the Android
    // app was in the background); seq: the Android service's line number (dedupe / catch-up).
    onFinal: (text, startedAt, seq) => {
      sttRecoverAttempts = 0;
      noteSpeechActivity();
      // Meeting-wide dedupe of service lines: an engine torn down by a fatal can still flush
      // the same seq numbers its replacement already pulled.
      if (seq && state.transcript.some((l) => l.nseq === seq)) return;
      const now = Date.now();
      const ts = Number.isFinite(startedAt) && startedAt > 0 ? Math.min(startedAt, now) : now;
      const line = { id: generateId(), text, timestamp: ts, bookmarked: false };
      if (seq) line.nseq = seq;
      state.transcript.push(line);
      addTranscriptLine(line);
      emit('transcript:add', line);
      hooks.onFinalLine?.(line);
    },
    onReplace: (text) => {
      const lastLine = state.transcript[state.transcript.length - 1];
      if (!lastLine) return;
      lastLine.text = text;
      lastLine.timestamp = Date.now();
      updateTranscriptLineUI(lastLine.id);
      hooks.onReplaceLine?.(lastLine);
    },
    // In the slow-retry phase the same failure would toast every 30s; stay quiet there.
    onError: (err) => { if (sttRecoverAttempts <= 5) showToast(err, 'error'); },
    // 'user-stopped': ended from outside the page (the Android app's notification) → pause.
    // settled: the dead engine's stop() result — pause waits for its last lines/recording.
    onFatalError: (engineName, reason, settled) => {
      if (reason === 'user-stopped') { pause('user', settled); return; }
      recoverStt(engineName, reason);
    },
    onConnecting: () => { if (!connectedShown) showTranscriptConnecting(); },
    onConnected: (engine) => {
      state.sttEngineName = engine;
      if (!connectedShown) {
        connectedShown = true;
        showTranscriptWaiting();
        // No toast: the recording-state bar and #sttStatusChip already show it.
      }
      syncSessionUI();
    },
  };
}

/** Highest Android-service line number already in the transcript (0 when none). */
function lastNativeSeq() {
  let max = 0;
  for (const l of state.transcript) if (l.nseq > max) max = l.nseq;
  return max;
}

let sttStarting = null;   // in-flight startStt(): concurrent callers share it

function startStt(opts) {
  // Recovery timer, background return and user actions can all ask for a start at the
  // same moment; two parallel starts would leave two engines on the mic.
  if (sttStarting) return sttStarting;
  sttStarting = doStartStt(opts).finally(() => { sttStarting = null; });
  return sttStarting;
}

async function doStartStt({ withStream }) {
  recTimers.clear('sttRecover'); // whoever starts now supersedes a pending recovery
  if (stt) { stt.stop(); stt = null; }
  const mine = createSTT();
  stt = mine;
  let started = false;
  try {
    started = await mine.start(buildSttCallbacks({ withStream }));
  } catch (err) {
    log(`stt.start threw: ${err.message}`);
    showToast(t('toast.record_fail') + err.message, 'error');
  }
  if (!started) {
    mine.stop();
    if (stt === mine) stt = null;
    return false;
  }
  if (stt !== mine) { mine.stop(); return false; } // superseded while starting
  return true;
}

/** @returns {any} the engine's stop() result (a promise when it still hands over lines/audio) */
function stopStt() {
  if (!stt) return undefined;
  const settled = stt.stop();
  stt = null;
  state.sttEngineName = null;
  return settled;
}

/** Wait (bounded) for an engine to hand over its last lines and recording. */
async function awaitSettled(settled, ms = 30000) {
  if (!settled || typeof settled.then !== 'function') return;
  let timer;
  await Promise.race([
    Promise.resolve(settled).catch(() => {}),
    new Promise((r) => { timer = setTimeout(r, ms); }),
  ]);
  clearTimeout(timer);
}

/**
 * An engine gave up mid-meeting (Android Chrome does this): restart it quietly with
 * backoff while the phase is still 'recording'. Only after repeated failures do we
 * tell the user and, on mobile, offer the keyboard engine.
 */
function recoverStt(engineName, reason) {
  if (state.phase !== 'recording') return;
  if (reason === 'permanent') {
    // Mic permission denied / no key: retrying can't help and would only nag.
    log(`stt recovery skipped: permanent failure (${engineName})`);
    return;
  }
  if (recTimers.has('sttRecover')) return; // a retry is already scheduled
  if (reason === 'cloud-unavailable') {
    // Cloud STT cannot transcribe (no credit left / failing) and stt.js has switched it off
    // for this page load, so this restart picks the device's own recognizer. Not a retry of
    // the same engine: no backoff, no "reconnecting" count.
    log('stt: cloud unavailable — switching to the device recognizer');
    recTimers.after('sttRecover', 300, async () => {
      if (state.phase !== 'recording') return;
      // Android's recognizer cannot share the mic with a getUserMedia stream, and the
      // recorder still holds the cloud engine's clone: finish that recording run first.
      if (isMobileLike() && state._audioRecordingActive) {
        state._audioRecordingActive = false;
        detachStreamLevel();
        await stopAudioRecording().catch(() => {});
        if (state.phase !== 'recording') return;
      }
      const ok = await startStt({ withStream: false });
      if (!ok) recoverStt(engineName);
    });
    return;
  }
  sttRecoverAttempts++;
  if (sttRecoverAttempts === 1) {
    setSessionStatusOverride(t('stt.reconnecting'));
  }
  if (sttRecoverAttempts === 6) {
    // Tell the user once, with a direct retry button, while keeping slow background retries.
    log('stt recovery: fast retries exhausted, continuing every 30s');
    const reasonHint = reason === 'mic' ? t('stt.recover_mic_hint')
      : reason === 'connect' ? t('stt.recover_net_hint')
      : t('stt.connection_failed');
    const retryNow = () => {
      if (state.phase !== 'recording') return;
      sttRecoverAttempts = 0;
      recTimers.clear('sttRecover');
      startStt({ withStream: false });
    };
    retryNow._undoLabel = t('stt.retry_now');
    import('./ui.js').then(({ showUndoToast }) => showUndoToast(reasonHint, retryNow, 8000));
    if (engineName === 'webspeech' || engineName === 'webspeech-local') offerKeyboardSwitch();
  }
  const delay = sttRecoverAttempts > 5 ? 30000 : Math.min(1000 * sttRecoverAttempts, 5000);
  log(`stt recovery #${sttRecoverAttempts} in ${delay}ms`);
  recTimers.after('sttRecover', delay, async () => {
    if (state.phase !== 'recording') return;
    const ok = await startStt({ withStream: false });
    // A failing start usually reported its own fatal (which already scheduled the next try).
    if (!ok) recoverStt(engineName);
  });
}

function offerKeyboardSwitch() {
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  webspeechFatalCount++;
  if (!isMobile || webspeechFatalCount < 2 || switchOfferShown) return;
  switchOfferShown = true;
  const undo = () => { switchSttEngine('keyboard'); };
  undo._undoLabel = t('stt.switch_to_keyboard_action');
  import('./ui.js').then(({ showUndoToast }) => showUndoToast(t('stt.switch_to_keyboard'), undo, 8000));
}

// Settings / the high-accuracy button change state.settings.sttEngine and emit this.
on('stt:engine-changed', ({ engine }) => { switchSttEngine(engine); });

/** Swap the STT engine without touching phase or transcript. */
export async function switchSttEngine(engineName) {
  state.settings.sttEngine = engineName;
  if (state.phase !== 'recording') return;
  stopStt();
  await startStt({ withStream: false });
}

// ===== Transitions =====

let transitioning = false;

export async function start() {
  if (transitioning || state.phase !== 'idle') { log(`start() ignored in phase ${state.phase}`); return false; }
  transitioning = true;
  state.meetingId = state.meetingId || generateId();
  state.meetingStartTime = Date.now();
  state.pausedDuration = 0;
  state.pauseStartTime = null;
  state.source = 'live';
  webspeechFatalCount = 0;
  switchOfferShown = false;
  connectedShown = false;
  sttRecoverAttempts = 0;

  let ok = false;
  try {
    ok = await startStt({ withStream: true });
  } finally {
    transitioning = false;
  }
  if (!ok) {
    // Nothing started: leave no half-created meeting behind.
    state.meetingId = null;
    state.meetingStartTime = null;
    return false;
  }

  applyPhase('recording', 'start');
  afterRecordingStarted();
  emit('recording:started');
  return true;
}

export async function resume() {
  if (transitioning || (state.phase !== 'paused' && state.phase !== 'ended')) { log(`resume() ignored in phase ${state.phase}`); return false; }
  transitioning = true;
  const wasLoaded = state.source === 'loaded';
  const prevPauseStart = state.pauseStartTime;

  connectedShown = false;
  sttRecoverAttempts = 0;

  let ok = false;
  try {
    const resumedInPlace = !!(stt && stt.isPaused);
    // A loaded (saved) meeting also records again: the recorder appends a new run to the stored
    // recording, so speech after 이어서 녹음 can be diarized with the rest.
    ok = resumedInPlace ? (stt.resume(), true) : await startStt({ withStream: true });
    // pause() finished the recording run; an engine that kept its mic open (cloud) gives the
    // recorder a fresh clone so the new run continues without a second getUserMedia.
    if (ok && resumedInPlace && !wasLoaded) {
      const clone = stt?.cloneRecordingStream?.();
      if (clone) buildSttCallbacks({ withStream: true }).onRecordingStream(clone);
    }
  } finally {
    transitioning = false;
  }
  if (!ok) {
    // keep the original pauseStartTime (or now if absent) without mutating pausedDuration
    if (!wasLoaded && !prevPauseStart) state.pauseStartTime = Date.now();
    return false;
  }

  // Commit the pause gap into pausedDuration only after STT actually resumed
  if (wasLoaded) {
    const lastActivity = lastActivityTs() || state.meetingStartTime;
    state.pausedDuration += Math.max(0, Date.now() - lastActivity);
  } else if (prevPauseStart) {
    state.pausedDuration += Date.now() - prevPauseStart;
  }
  state.pauseStartTime = null;

  if (wasLoaded) {
    state.loadedMeetingId = null;
    state.loadedMeetingOriginal = null;
  }
  state.source = 'live';
  applyPhase('recording', wasLoaded ? 'resume-loaded' : 'resume');
  afterRecordingStarted();
  emit('recording:started');
  return true;
}

function afterRecordingStarted() {
  // Screen-off recording: media-session keep-alive so Android keeps the tab (and mic) alive.
  // Not needed in the Android app: its foreground service keeps recording by itself.
  if (isMobileLike() && stt?.engineName !== 'android-service') startKeepAlive({ title: state.meetingTitle || 'Meeting AI' }).then(ok => log(`keep-alive ${ok ? 'on' : 'unavailable'}`));
  if (window.__nativeBridge?.isNative && window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify({
      type: 'recordingStarted', title: state.meetingTitle || 'Meeting AI',
    }));
  }
  recTimers.clearAll();
  recTimers.every('clock', 1000, () => renderClock(getElapsedMs()));
  recTimers.after('maxDuration', MAX_RECORDING_MS, () => {
    pause('maxDuration');
    showToast(t('guard.max_duration'), 'warning');
  });
  hooks.onRecordingTimers?.(recTimers);
  hooks.onSessionTimers?.(sessionTimers);
  renderClock(getElapsedMs());
}

/**
 * @param {'user'|'idle'|'maxDuration'|'end'|'switch'} reason
 * @param {any} [pending] a stopped engine's settle promise to wait for as well
 */
export async function pause(reason = 'user', pending = undefined) {
  if (state.phase !== 'recording') { log(`pause(${reason}) ignored in phase ${state.phase}`); return false; }

  const settled = (reason !== 'end' && stt?.supportsPause) ? stt.pause() : stopStt();

  if (window.__nativeBridge?.isNative && window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'recordingStopped' }));
  }
  let audioStopPromise = null;
  if (state._audioRecordingActive) {
    state._audioRecordingActive = false;
    audioStopPromise = stopAudioRecording().catch(() => {});
  }
  detachStreamLevel();
  state.pauseStartTime = Date.now();
  clearInterim();
  recTimers.clearAll();
  stopKeepAlive();

  applyPhase('paused', reason);
  emit('recording:stopped');
  // Wait for audio finalization + Android service drain before saving, without delaying
  // the phase transition (so synchronous callers like markEnded() see 'paused' right away).
  await Promise.all([audioStopPromise, awaitSettled(settled), awaitSettled(pending)]);
  // A failed save must never block the end sheet that follows a pause('end').
  try { hooks.autoSave?.(); } catch (err) { log(`autoSave failed on pause: ${err?.message || err}`); }
  return true;
}

/** paused → ended (after the meeting has been persisted by the caller). */
export function markEnded() {
  if (state.phase === 'recording') { log('markEnded() while recording — pausing first'); pause('end'); }
  if (state.phase !== 'paused') { log(`markEnded() ignored in phase ${state.phase}`); return false; }
  applyPhase('ended', 'finalize');
  return true;
}

/** Draft / crash recovery: idle → paused with restored content. */
export function adoptDraft(draft, source) {
  if (state.phase !== 'idle') reset();
  state.meetingId = draft.meetingId;
  state.meetingTitle = draft.meetingTitle || '';
  state.meetingStartTime = draft.meetingStartTime;
  state.pausedDuration = draft.pausedDuration || 0;
  // Everything since the draft was saved counts as pause time
  state.pauseStartTime = draft.savedAt || Date.now();
  state.meetingLocation = draft.meetingLocation || '';
  state.transcript = draft.transcript || [];
  state.memos = draft.memos || [];
  state.chatHistory = draft.chatHistory || [];
  state.analysisHistory = draft.analysisHistory || [];
  state.currentAnalysis = draft.currentAnalysis || null;
  state.userInsights = draft.userInsights || [];
  state.tags = draft.tags || [];
  state.starRating = draft.starRating || 3;
  state.categories = draft.categories || [];
  state.participants = draft.participants || [];
  state.attachedMaterials = draft.attachedMaterials || [];
  if (draft.settings) {
    if (draft.settings.meetingPreset) state.settings.meetingPreset = draft.settings.meetingPreset;
    if (draft.settings.meetingContext) state.settings.meetingContext = draft.settings.meetingContext;
  }
  state.source = 'live';

  state.transcript.forEach(line => addTranscriptLine(line));
  state.memos.forEach(memo => addMemoLine(memo));
  loadChatHistory();
  if (state.currentAnalysis) renderAnalysis(state.currentAnalysis);
  renderClock(getElapsedMs());

  const launcher = $('#launcherModal');
  if (launcher) launcher.hidden = true;

  setSessionStatusOverride(source === 'crash' ? t('draft.crash_recovered_status') : t('draft.recovered_status'));
  applyPhase('paused', `adoptDraft:${source}`);
  hooks.onSessionTimers?.(sessionTimers);
}

/** Pasted / uploaded transcript: idle → paused (source=imported). */
export function adoptImport(transcript, type) {
  if (state.phase !== 'idle') reset();
  state.meetingId = generateId();
  state.meetingStartTime = transcript[0]?.timestamp || Date.now();
  state.isImported = true;
  state.importType = type;
  state.source = 'imported';
  state.transcript = transcript;
  state.pausedDuration = 0;
  state.pauseStartTime = Date.now();
  transcript.forEach(line => addTranscriptLine(line));
  applyPhase('paused', `adoptImport:${type}`);
  hooks.autoSave?.();
}

/** Open a saved meeting read-only-ish: any → ended (source=loaded). */
export function loadMeeting(meeting) {
  reset();
  state.meetingId = meeting.id;
  state.meetingTitle = meeting.title || '';
  state.meetingStartTime = meeting.startTime || meeting.createdAt;
  state.meetingLocation = meeting.location || '';
  state.transcript = meeting.transcript || [];
  state.memos = meeting.memos || [];
  state.analysisHistory = meeting.analysisHistory || [];
  state.chatHistory = meeting.chatHistory || [];
  state.userInsights = meeting.userInsights || [];
  state.tags = meeting.tags || [];
  state.starRating = meeting.starRating || 3;
  state.categories = meeting.categories || [];
  state.participants = meeting.participants || [];
  state.analysisContext = meeting.analysisContext || '';
  state.attachedMaterials = meeting.attachedMaterials || [];
  state.loadedMeetingId = meeting.id;
  state.loadedMeetingOriginal = JSON.parse(JSON.stringify(meeting));
  state._loadedHadAudio = !!meeting.hasAudio; // its recording is still on the device even if resume records nothing new
  state.source = 'loaded';
  state.pausedDuration = 0;
  state.pauseStartTime = null;

  const merged = [
    ...state.transcript.map(l => ({ ...l, _type: 'transcript' })),
    ...state.memos.map(m => ({ ...m, _type: 'memo' })),
  ].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  merged.forEach(item => (item._type === 'memo' ? addMemoLine(item) : addTranscriptLine(item)));

  const lastAnalysis = state.analysisHistory[state.analysisHistory.length - 1];
  if (lastAnalysis) {
    state.currentAnalysis = lastAnalysis;
    renderAnalysis(lastAnalysis);
  }
  loadChatHistory();
  renderClock(getElapsedMs());

  applyPhase('ended', 'loadMeeting');
}

/** any → idle. Clears content, timers, STT, and lifecycle chrome. */
export function reset() {
  stopStt();
  stopKeepAlive();
  detachStreamLevel();
  if (state._audioRecordingActive) {
    // Fire-and-forget: the recorder finalizes the old meeting's chunks on its own.
    stopAudioRecording().catch(() => {});
  }
  recTimers.clearAll();
  sessionTimers.clearAll();
  hooks.clearDraftRecovery?.();

  state.meetingId = null;
  state.meetingStartTime = null;
  state.pausedDuration = 0;
  state.pauseStartTime = null;
  state.sttEngineName = null;
  state.isImported = false;
  state.importType = null;
  state._audioRecordingActive = false;
  state._audioRecorded = false;
  state._loadedHadAudio = false;
  state.loadedMeetingId = null;
  state.loadedMeetingOriginal = null;
  state.meetingLocation = '';
  state.meetingDescription = '';
  state.meetingTitle = '';
  state.starRating = 3;
  state.categories = [];
  state.participants = [];
  state.transcript = [];
  state.memos = [];
  state.analysisHistory = [];
  state.currentAnalysis = null;
  state.chatHistory = [];
  state.userInsights = [];
  state.tags = [];
  state.analysisContext = '';
  state.attachedMaterials = [];
  state.analysisCorrections = [];
  state.aiTitleCached = null;
  state.aiMetadataCached = null;
  state.documents = [];
  state._aiTags = null;
  state.minutesVersions = [];
  state.minutesPromptConfig = { referenceDoc: '', basePromptOverride: '', userInstruction: '', docKind: '' };
  state.referenceIds = null;
  state.autoDetectedKind = null;
  state.sessionHelpGoals = [];
  state.source = 'live';
  webspeechFatalCount = 0;
  switchOfferShown = false;

  const tl = $('#transcriptList'); if (tl) tl.innerHTML = '';
  resetTranscriptEmpty();
  const ai = $('#aiSections'); if (ai) ai.innerHTML = '';
  resetAiEmpty();
  const chat = $('#chatMessages'); if (chat) chat.innerHTML = '';
  resetChatEmpty();

  hooks.onReset?.();
  const wasIdle = state.phase === 'idle';
  applyPhase('idle', 'reset');
  if (wasIdle) syncSessionUI(); // no transition fired; still redraw chrome
}

// ===== Background return: the only visibilitychange listener for the lifecycle =====
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') return;
  if (state.phase !== 'recording') return;
  acquireWakeLock();
  if (stt && stt.isRunning) { stt.ensureAlive?.(); return; }
  log('page visible — STT died in background, restarting');
  const ok = await startStt({ withStream: false });
  if (ok) showToast(t('stt.reconnected'), 'success');
});
