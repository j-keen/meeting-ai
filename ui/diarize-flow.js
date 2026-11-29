// ui/diarize-flow.js - Post-session speaker diarization, UI half.
//   • save sheet option "화자 구분해서 다시 받아쓰기" (default OFF every time, hidden for 강의)
//   • the save-flow step (save → diarize → apply → note) with progress and a safe fallback
//   • the saved-session viewer's "화자 구분하기" button, speaker bar and note regeneration
//   • the live panel's speaker bar (swap / rename / original live transcript)
// The engine (upload, gpt-4o-transcribe-diarize, label alignment, naming) is diarize.js.

import { state, emit } from '../event-bus.js';
import { t } from '../i18n.js';
import { canDiarize, estimateDiarize, runDiarization, applyDiarization, renameSpeaker, swapMeOther } from '../diarize.js';
import { getMeeting, saveMeeting } from '../storage.js';
import { isAiAvailable } from '../gemini-api.js';
import { getFinalDocKind, generateFinalMinutes } from '../ai.js';
import { modelFor } from '../models.js';
import { showToast } from './toast.js';
import { confirmDialog } from './dialogs.js';
import { addTranscriptLine, addMemoLine } from './transcript.js';
import { renderSpeakerBar, refreshSpeakerLabels, showLiveTranscriptOverlay, hasSpeakers } from './speakers.js';

const $ = (sel) => document.querySelector(sel);

let hooks = { autoSave: null, renderAnalysis: null };
/** recording.js wires persistence and analysis rendering in (avoids an import cycle). */
export function configureDiarizeFlow(h) { hooks = { ...hooks, ...h }; }

// ─── Session-type helpers ────────────────────────────────────────────────────
export function isLectureMeeting(m) {
  if (!m) return false;
  if (m.preset === 'lecture' || m.sessionType === 'lecture') return true;
  return getFinalDocKind(m.preset, m.categories || []) === 'lecture';
}
function isConversationMeeting(m) {
  if (!m) return false;
  if (m.sessionType === 'one_on_one') return true;
  return getFinalDocKind(m.preset, m.categories || []) === 'conversation';
}

// ─── Formatting ──────────────────────────────────────────────────────────────
export function formatEstimate(seconds, usd) {
  const s = Math.max(1, Math.round(Number(seconds) || 0));
  const time = s < 60 ? t('diarize.est_sec', { n: s }) : t('diarize.est_min', { n: Math.ceil(s / 60) });
  const cost = `$${Math.max(0.01, Number(usd) || 0).toFixed(2)}`;
  return { time, cost };
}

function estimateLine(m, durationSec) {
  const est = estimateDiarize(durationSec || 0);
  const { time, cost } = formatEstimate(est.seconds, est.usd);
  return t(isConversationMeeting(m) ? 'diarize.sub_1on1' : 'diarize.sub_meeting', { time, cost });
}

/** Progress text for one diarize stage. */
export function progressText(stage, done, total) {
  const n = total > 1 ? ` (${done}/${total})` : '';
  switch (stage) {
    case 'upload': return t('diarize.stage_upload') + n;
    case 'transcribe': return t('diarize.stage_transcribe') + n;
    case 'align': return t('diarize.stage_align');
    case 'name': return t('diarize.stage_name');
    default: return t('diarize.stage_transcribe');
  }
}

/**
 * Toast text for a failed run, by DiarizeError.code: whether waiting, reconnecting or nothing
 * will help. Unknown errors keep the generic text.
 * @param {any} error
 * @param {'note'|'unchanged'} tail what happens instead (save flow → live-transcript note)
 */
export function failureText(error, tail) {
  const code = error?.code;
  let reason = '';
  if (code === 'rate_limited') reason = t('diarize.fail_rate_limited');
  else if (code === 'network') reason = t('diarize.fail_network');
  else if (code === 'server') reason = t('diarize.fail_server');
  else if ((code === 'no_audio' || code === 'decode') && error?.message && error.message !== code) reason = error.message;
  if (!reason) return tail === 'note' ? t('diarize.failed_fallback') : t('diarize.failed');
  return `${reason} ${tail === 'note' ? t('diarize.fail_tail_note') : t('diarize.fail_tail_unchanged')}`;
}

// ─── Core: diarize one saved meeting ─────────────────────────────────────────
/**
 * Run the engine on a saved meeting, apply the result and persist it. Never throws: on failure
 * the stored meeting is untouched and `{ ok: false }` comes back.
 * @returns {Promise<{ ok: true, meeting: any } | { ok: false, error: any }>}
 */
export async function diarizeMeeting(meeting, { onProgress } = {}) {
  try {
    const result = await runDiarization(meeting, {
      onProgress: (stage, done, total) => { try { onProgress?.(progressText(stage, done, total)); } catch { /* ui only */ } },
    });
    if (!result || !Array.isArray(result.segments) || result.segments.length === 0) {
      throw new Error('empty diarization result');
    }
    // Re-read: the meeting may have been edited (title, tags …) while the request ran.
    const latest = getMeeting(meeting.id) || meeting;
    const updated = applyDiarization(latest, result);
    // The diarize model's text replaces the live STT: no correction pass needed on these lines.
    updated.transcript = (updated.transcript || []).map(l => ({ ...l, corrChecked: true }));
    if (updated.hasAudio === undefined) updated.hasAudio = true;
    saveMeeting(updated);
    if (window.saveMeetingWithSync) window.saveMeetingWithSync(updated);
    return { ok: true, meeting: updated };
  } catch (error) {
    console.warn('[diarize] failed:', error);
    return { ok: false, error };
  }
}

// ─── Live workspace state ────────────────────────────────────────────────────
/** Diarization fields persisted by autoSave (recording.js). */
export function diarizeFieldsForSave() {
  if (!hasSpeakers(state) && !state.liveTranscript) return {};
  return {
    speakers: state.speakers || [],
    liveTranscript: state.liveTranscript || undefined,
    diarized: state.diarized || undefined,
    speakersEditedAt: state.speakersEditedAt || undefined,
  };
}

export function clearSpeakerState() {
  state.speakers = null;
  state.liveTranscript = null;
  state.diarized = null;
  state.speakersEditedAt = null;
  const bar = $('#speakerBar');
  if (bar) { bar.innerHTML = ''; bar.hidden = true; }
}

/** Load diarization fields from a stored meeting into the workspace (open from history). */
export function adoptSpeakersFromMeeting(meeting) {
  state.speakers = hasSpeakers(meeting) ? meeting.speakers : null;
  state.liveTranscript = meeting?.liveTranscript || null;
  state.diarized = meeting?.diarized || null;
  state.speakersEditedAt = meeting?.speakersEditedAt || null;
  refreshSpeakerLabels($('#transcriptList'), state.speakers);
  refreshPanelSpeakerBar();
}

/** Replace the workspace transcript with a diarized meeting's and redraw the panel. */
export function adoptDiarizedIntoState(meeting) {
  state.transcript = meeting.transcript || [];
  state.speakers = meeting.speakers || [];
  state.liveTranscript = meeting.liveTranscript || null;
  state.diarized = meeting.diarized || null;
  state.speakersEditedAt = meeting.speakersEditedAt || null;
  rerenderTranscriptPanel();
  refreshPanelSpeakerBar();
}

export function rerenderTranscriptPanel() {
  const list = $('#transcriptList');
  if (!list) return;
  list.querySelectorAll('.transcript-line').forEach(el => el.remove());
  const merged = [
    ...state.transcript.map(l => ({ ...l, _type: 'transcript' })),
    ...(state.memos || []).map(m => ({ ...m, _type: 'memo' })),
  ].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
  merged.forEach(item => {
    const { _type, ...line } = item;
    if (_type === 'memo') addMemoLine(line); else addTranscriptLine(line);
  });
}

function applySpeakerUpdate(updated, { persist = true } = {}) {
  state.speakers = updated.speakers || state.speakers;
  if (updated.diarized) state.diarized = updated.diarized;
  let relabelled = false;
  if (Array.isArray(updated.transcript) && updated.transcript.length === state.transcript.length) {
    updated.transcript.forEach((l, i) => {
      const cur = state.transcript[i];
      if (cur && l.speaker && cur.speaker !== l.speaker) { cur.speaker = l.speaker; relabelled = true; }
    });
  }
  if (relabelled) rerenderTranscriptPanel();
  else refreshSpeakerLabels($('#transcriptList'), state.speakers);
  if (persist) {
    state.speakersEditedAt = Date.now();
    try { hooks.autoSave?.(); } catch { /* ignore */ }
  }
  refreshPanelSpeakerBar();
}

function workspaceMeetingLike() {
  return {
    id: state.meetingId, speakers: state.speakers, transcript: state.transcript,
    liveTranscript: state.liveTranscript, diarized: state.diarized, speakersEditedAt: state.speakersEditedAt,
  };
}

/** The panel's one-line "화자: 나 ↔ 상대 [바꾸기]" bar. */
export function refreshPanelSpeakerBar() {
  const bar = $('#speakerBar');
  if (!bar) return;
  if (!hasSpeakers(state)) { bar.innerHTML = ''; bar.hidden = true; return; }
  renderSpeakerBar(bar, {
    speakers: state.speakers,
    onSwap: () => applySpeakerUpdate(swapMeOther(workspaceMeetingLike())),
    onRename: (id, name) => applySpeakerUpdate(renameSpeaker(workspaceMeetingLike(), id, name)),
    onShowLive: state.liveTranscript?.length
      ? () => showLiveTranscriptOverlay(state.liveTranscript, state.meetingStartTime)
      : null,
    extra: isAiAvailable() && isNoteStale(state) ? [noteButton(state.meetingId)] : [],
  });
}

// ─── Save sheet option ───────────────────────────────────────────────────────
let optionToken = 0;

/**
 * Show / hide / enable the "화자 구분해서 다시 받아쓰기" checkbox. Always starts unchecked.
 * @param {{ isEditMode: boolean, meetingLike: any }} opts
 */
export async function renderDiarizeOption({ isEditMode, meetingLike }) {
  const wrap = $('#endMeetingDiarizeOption');
  const box = /** @type {HTMLInputElement|null} */ ($('#endMeetingDiarize'));
  const sub = $('#endMeetingDiarizeSub');
  if (!wrap || !box || !sub) return;
  const token = ++optionToken;
  box.checked = false; // default OFF, never remembered
  if (isEditMode || !meetingLike?.id || isLectureMeeting(meetingLike) || !isAiAvailable()) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  setOptionEnabled(false);
  sub.textContent = t('diarize.checking');

  let res = await safeCanDiarize(meetingLike);
  // The recorder finalizes its last chunk right after the pause; look once more before giving up.
  if (!res.ok && res.reason === 'no_audio' && meetingLike.recordingActive) {
    await new Promise(r => setTimeout(r, 1500));
    if (token !== optionToken) return;
    res = await safeCanDiarize(meetingLike);
  }
  if (token !== optionToken) return;
  if (res.reason === 'lecture') { wrap.hidden = true; return; }
  if (!res.ok) {
    setOptionEnabled(false);
    sub.textContent = res.reason === 'too_short' ? t('diarize.too_short') : t('diarize.no_audio');
    return;
  }
  setOptionEnabled(true);
  sub.textContent = estimateLine(meetingLike, res.durationSec || meetingLike.durationSec);
}

function setOptionEnabled(on) {
  const wrap = $('#endMeetingDiarizeOption');
  const box = /** @type {HTMLInputElement|null} */ ($('#endMeetingDiarize'));
  if (!wrap || !box) return;
  box.disabled = !on;
  if (!on) box.checked = false;
  wrap.classList.toggle('is-disabled', !on);
}

async function safeCanDiarize(m) {
  try { return (await canDiarize(m)) || { ok: false, reason: 'no_audio' }; } catch { return { ok: false, reason: 'no_audio' }; }
}

/** Is the save sheet's option visible, enabled and checked? */
export function isDiarizeChecked() {
  const wrap = $('#endMeetingDiarizeOption');
  const box = /** @type {HTMLInputElement|null} */ ($('#endMeetingDiarize'));
  return !!(wrap && !wrap.hidden && box && !box.disabled && box.checked);
}

/**
 * The save flow's diarize step, run after the meeting is persisted. On success the workspace
 * shows the speaker-labelled transcript; on failure it keeps the live one and says so.
 * @param {(text: string) => void} setLabel progress sink
 * @returns {Promise<boolean>}
 */
export async function diarizeInSaveFlow(setLabel) {
  const meeting = state.meetingId ? getMeeting(state.meetingId) : null;
  if (!meeting) { showToast(t('diarize.failed_fallback'), 'warning'); return false; }
  setLabel?.(t('diarize.stage_upload'));
  const res = await diarizeMeeting(meeting, { onProgress: setLabel });
  if (!res.ok) {
    showToast(failureText(res.error, 'note'), 'warning');
    return false;
  }
  adoptDiarizedIntoState(res.meeting);
  try { hooks.autoSave?.(); } catch { /* stored meeting already has it */ }
  showToast(t('diarize.done'), 'success');
  return true;
}

// ─── Saved-session viewer ────────────────────────────────────────────────────
let viewerToken = 0;
const running = new Set();        // meeting ids with a diarize / note request in flight

function viewerShows(id) {
  return !$('#viewerModal')?.hidden && $('#viewerSpeakerSlot')?.dataset.meetingId === id;
}

function hasFinalNote(m) {
  return (m?.analysisHistory || []).some(a => a && a.isFinalMinutes);
}

/** Speakers were separated / swapped / renamed after the last final note was written. */
export function isNoteStale(m) {
  const finals = (m?.analysisHistory || []).filter(a => a && a.isFinalMinutes);
  if (finals.length === 0) return false;
  const noteAt = Math.max(...finals.map(a => Number(a.timestamp) || 0));
  const changedAt = Math.max(Number(m.speakersEditedAt) || 0, Number(m.diarized?.at) || 0);
  return changedAt > noteAt;
}

/** Speaker bar / "화자 구분하기" row above the viewer's columns. */
export async function renderViewerSpeakerSection(meeting) {
  const slot = $('#viewerSpeakerSlot');
  if (!slot || !meeting) return;
  const token = ++viewerToken;
  slot.innerHTML = '';
  slot.dataset.meetingId = meeting.id;
  slot.hidden = true;

  const aiOk = isAiAvailable();
  const check = aiOk && !isLectureMeeting(meeting) ? await safeCanDiarize(meeting) : { ok: false };
  if (token !== viewerToken) return;

  if (hasSpeakers(meeting)) {
    slot.hidden = false;
    const bar = document.createElement('div');
    slot.appendChild(bar);
    const extra = [];
    if (aiOk && isNoteStale(meeting)) extra.push(noteButton(meeting.id));
    if (check.ok) extra.push(rerunButton(meeting));
    renderSpeakerBar(bar, {
      speakers: meeting.speakers,
      onSwap: () => updateSavedSpeakers(meeting.id, m => swapMeOther(m)),
      onRename: (id, name) => updateSavedSpeakers(meeting.id, m => renameSpeaker(m, id, name)),
      onShowLive: meeting.liveTranscript?.length
        ? () => showLiveTranscriptOverlay(meeting.liveTranscript, meeting.startTime || meeting.createdAt)
        : null,
      extra,
    });
    if (running.has(meeting.id)) markBusy(slot, t('diarize.running'));
    return;
  }

  if (!check.ok) return;
  slot.hidden = false;
  const row = document.createElement('div');
  row.className = 'viewer-diarize-row';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-sm viewer-diarize-btn';
  btn.textContent = t('diarize.viewer_button');
  const sub = document.createElement('span');
  sub.className = 'viewer-diarize-sub';
  sub.textContent = estimateLine(meeting, check.durationSec);
  btn.onclick = () => startViewerDiarize(meeting.id);
  row.append(btn, sub);
  slot.appendChild(row);
  if (running.has(meeting.id)) markBusy(slot, t('diarize.running'));
}

function rerunButton(meeting) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn-xs btn-ghost speaker-bar-rerun';
  b.textContent = t('diarize.rerun');
  b.onclick = async () => {
    if (!(await confirmDialog({ message: t('diarize.rerun_confirm'), confirmText: t('diarize.rerun') }))) return;
    startViewerDiarize(meeting.id);
  };
  return b;
}

function noteButton(id) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn-xs btn-accent speaker-bar-note';
  b.textContent = t('diarize.regen_note');
  b.onclick = async () => {
    b.disabled = true;
    b.textContent = t('diarize.note_running');
    const ran = await regenerateNoteForSavedMeeting(id);
    if (!ran) {
      b.disabled = false;
      b.textContent = t('diarize.regen_note');
    }
  };
  return b;
}

function markBusy(slot, text) {
  slot.querySelectorAll('button').forEach(b => { b.disabled = true; });
  let status = slot.querySelector('.viewer-diarize-status');
  if (!status) {
    status = document.createElement('span');
    status.className = 'viewer-diarize-status';
    status.setAttribute('role', 'status');
    slot.appendChild(status);
  }
  status.innerHTML = '';
  const spin = document.createElement('span');
  spin.className = 'ai-loading-spinner';
  const label = document.createElement('span');
  label.textContent = text;
  status.append(spin, label);
  return label;
}

function updateSavedSpeakers(id, fn) {
  const m = getMeeting(id);
  if (!m) return;
  const updated = fn(m);
  if (!updated || updated === m) return;
  updated.speakersEditedAt = Date.now();
  saveMeeting(updated);
  if (window.saveMeetingWithSync) window.saveMeetingWithSync(updated);
  if (state.meetingId === id) {
    state.speakersEditedAt = updated.speakersEditedAt;
    applySpeakerUpdate(updated, { persist: false });
  }
  if (viewerShows(id)) {
    refreshSpeakerLabels($('#viewerTranscript'), updated.speakers);
    renderViewerSpeakerSection(updated);
  }
}

export async function startViewerDiarize(id) {
  if (running.has(id)) return;
  const meeting = getMeeting(id);
  if (!meeting) return;
  running.add(id);
  const slot = $('#viewerSpeakerSlot');
  let label = viewerShows(id) && slot ? markBusy(slot, t('diarize.stage_upload')) : null;
  const res = await diarizeMeeting(meeting, {
    onProgress: (text) => {
      if (!viewerShows(id)) return;
      if (!label || !label.isConnected) label = slot ? markBusy(slot, text) : null;
      if (label) label.textContent = text;
    },
  });
  running.delete(id);
  if (!res.ok) {
    showToast(failureText(res.error, 'unchanged'), 'error');
    if (viewerShows(id)) renderViewerSpeakerSection(getMeeting(id) || meeting);
    return;
  }
  if (state.meetingId === id) {
    adoptDiarizedIntoState(res.meeting);
    try { hooks.autoSave?.(); } catch { /* ignore */ }
  }
  showToast(t('diarize.done'), 'success');
  if (viewerShows(id)) emit('meeting:view', { id });
  if (!isAiAvailable()) return;
  const ask = hasFinalNote(res.meeting) ? 'diarize.regen_confirm' : 'diarize.make_confirm';
  if (await confirmDialog({ message: t(ask), confirmText: t('diarize.regen_ok') })) {
    await regenerateNoteForSavedMeeting(id);
  } else if (hasFinalNote(res.meeting)) {
    if (viewerShows(id)) renderViewerSpeakerSection(getMeeting(id));
  }
}

/** Write the final note (대화 노트 / 회의록) again for a stored meeting, using speaker names. */
export async function regenerateNoteForSavedMeeting(id) {
  const meeting = getMeeting(id);
  if (!meeting || running.has(id)) return false;
  if (!(meeting.transcript || []).length) return false;
  running.add(id);
  const analysisEl = viewerShows(id) ? $('#viewerAnalysis') : null;
  const slot = $('#viewerSpeakerSlot');
  if (viewerShows(id) && slot) markBusy(slot, t('diarize.note_running'));
  if (analysisEl) {
    analysisEl.innerHTML = '';
    const p = document.createElement('div');
    p.className = 'viewer-note-loading';
    const spin = document.createElement('span');
    spin.className = 'ai-loading-spinner';
    const txt = document.createElement('span');
    txt.textContent = t('diarize.note_running');
    p.append(spin, txt);
    analysisEl.appendChild(p);
  }
  try {
    const result = await generateFinalMinutes({
      transcript: meeting.transcript,
      analysisHistory: meeting.analysisHistory || [],
      meetingContext: meeting.meetingContext || '',
      meetingPreset: meeting.preset,
      elapsedTime: meeting.duration || '',
      memos: meeting.memos || [],
      userProfile: state.settings?.userProfile || '',
      model: modelFor('minutes'),
      speakers: meeting.speakers || [],
      metadata: {
        title: meeting.title,
        participants: (meeting.participants || []).map(p => p?.name || p),
        tags: meeting.tags || [],
        categories: meeting.categories || [],
        location: meeting.location,
        datetime: meeting.startTime || meeting.createdAt,
        starRating: meeting.starRating,
      },
    });
    result.transcriptLength = meeting.transcript.length;
    const latest = getMeeting(id) || meeting;
    latest.analysisHistory = [...(latest.analysisHistory || []), result];
    saveMeeting(latest);
    if (window.saveMeetingWithSync) window.saveMeetingWithSync(latest);
    if (state.meetingId === id) {
      state.analysisHistory.push(result);
      state.currentAnalysis = result;
      try { hooks.renderAnalysis?.(result); } catch { /* panel only */ }
    }
    showToast(t('diarize.note_done'), 'success');
  } catch (err) {
    showToast(t('toast.final_minutes_fail') + (err?.message || ''), 'error');
  } finally {
    running.delete(id);
    if (state.meetingId === id) refreshPanelSpeakerBar();
    if (viewerShows(id)) emit('meeting:view', { id });
  }
  return true;
}
