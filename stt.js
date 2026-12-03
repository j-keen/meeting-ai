// stt.js - STT engines + selection.
//
// Engine contract (all engines):
//   name: string
//   supportsPause?: boolean          → pause()/resume() keep the engine alive
//   start(onInterim, onFinal, onError, onReplace, onFatalError, onAudioStart) → { started: boolean } | Promise<{ started }>
//   pause?(), resume?(), stop()      pause/stop may return a promise that settles once the
//                                    engine's last lines (and recording) have been handed over
//   onFinal(text, startedAt?, seq?)  startedAt: wall-clock ms the utterance began, when known
//
// Engines:
//   'android-service' the Android app's foreground service (stt-android.js): records and
//                transcribes with the screen off; chosen whenever the page runs inside the app
//   'native'     WebView bridge → the phone's own speech recognizer (window.__nativeBridge)
//   'keyboard'   the phone keyboard's voice typing into a textarea (stt-keyboard.js)
//   'webspeech'  browser SpeechRecognition (cloud, or on-device when Chrome offers it)
//   'cloud'      OpenAI Realtime transcription — high accuracy, paid per minute (stt-cloud.js)
//   'whisper'    Whisper running in the browser, model downloaded once (stt-whisper.js)

import { t } from './i18n.js';
import { createKeyboardEngine } from './stt-keyboard.js';
import { createCloudEngine, CLOUD_STT_MODELS, primeCloudAudioContext, releasePrimedAudioContext } from './stt-cloud.js';
import { createAndroidServiceEngine, isAndroidServiceAvailable } from './stt-android.js';
import { confirmDialog } from './ui/dialogs.js';
import { getUserApiKey, isCloudSttAvailable, isProbeComplete, waitForProxyProbe, blockCloudStt } from './gemini-api.js';

const DEBUG_KEY = 'meeting-ai-stt-debug';
let debugEnabled = null;
function sttDebug(msg) {
  if (debugEnabled === null) {
    try { debugEnabled = localStorage.getItem(DEBUG_KEY) === '1'; } catch { debugEnabled = false; }
  }
  if (debugEnabled) console.log(msg);
}

const LANG_TAGS = { ko: 'ko-KR', en: 'en-US', ja: 'ja-JP', zh: 'zh-CN' };
export function toLangTag(language) {
  return LANG_TAGS[language] || 'en-US';
}

export function isMobileUA() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
}

/**
 * Pick the engine for the current device + settings. Pure; unit-testable.
 * The cloud engine (OpenAI Realtime gpt-4o-mini-transcribe, server token) is THE engine on
 * every platform whenever it is available — the engine picker is hidden and stored prefs are
 * ignored. Only when the server token is missing do the hidden engines act as a fallback
 * (old explicit whisper/keyboard prefs still apply there). Inside the Android app the native
 * service (same cloud model, but it keeps running in the background) always wins.
 * @returns {'android-service'|'native'|'keyboard'|'webspeech'|'cloud'|'whisper'}
 */
export function resolveEngine(settings = {}, env = {}) {
  if (env.hasAndroidService ?? isAndroidServiceAvailable()) return 'android-service';
  const hasNative = env.hasNative ?? !!window.__nativeBridge?.isNative;
  const hasSpeech = env.hasSpeech ?? !!(window.SpeechRecognition || window.webkitSpeechRecognition);
  const hasCloud = env.hasCloud ?? isCloudSttAvailable();
  if (hasCloud) return 'cloud';
  const pref = settings.sttEngine;
  if (pref === 'whisper' || pref === 'keyboard') return pref;
  if (pref && pref !== 'auto' && pref !== 'cloud') return hasNative ? 'native' : 'webspeech';
  if (hasNative) return 'native';
  if (!hasSpeech) return 'keyboard';
  return 'webspeech';
}

// ===== Chrome on-device recognition (Chrome 138+) =====
async function configureOnDevice(SR, recognition, langTag, settings) {
  if (settings.sttOnDevice === 'off') return false;
  try {
    if (typeof SR.available !== 'function') return false;
    let avail = await SR.available({ langs: [langTag], processLocally: true });
    if (avail === 'downloadable' && settings.sttOnDeviceInstall && typeof SR.install === 'function') {
      const installed = await SR.install({ langs: [langTag], processLocally: true });
      avail = installed ? 'available' : avail;
    }
    if (avail === 'available') {
      recognition.processLocally = true;
      return true;
    }
  } catch (err) {
    sttDebug(`[STT] on-device check failed: ${err.message}`);
  }
  return false;
}

// ===== Web Speech API engine =====
function createWebSpeechEngine(language, settings = {}) {
  let recognition = null;
  let shouldRestart = false;
  let noSpeechCount = 0;
  let restartFailCount = 0;
  let abortCount = 0;
  let lastFinalText = '';
  let lastFinalTime = 0;
  let sessionId = 0;
  let lastFinalSessionId = 0;
  let lastInterimText = '';
  let hadFinalSinceLastInterim = true;
  let speechWatchdog = null;
  let hasResultInSession = false;
  let onDevice = false;
  let selfAbort = false;          // abort() we triggered ourselves (watchdog / empty finals)
  let errorsSinceResult = 0;      // consecutive engine errors with no transcript in between
  let noSpeechNotified = false;
  let audioStartedOnce = false;
  let lastErrorToastAt = 0;
  let dead = false;               // fatal or stopped: late events from the old recognizer are ignored
  let lastEventAt = 0;            // any recognizer event; a long silence means it hung
  let hangTimer = null;
  // Android Chrome fires start/end/error every few seconds; desktop fires no-speech + end
  // at least every ~10 s of silence. Nothing at all for this long means a hung recognizer.
  const HANG_MS = 30000;

  const clearWatchdog = () => {
    if (speechWatchdog) { clearTimeout(speechWatchdog); speechWatchdog = null; }
  };
  const touch = () => { lastEventAt = Date.now(); };

  return {
    name: 'webspeech',
    get variant() { return onDevice ? 'webspeech-local' : 'webspeech'; },

    async start(onInterim, onFinal, onError, onReplace, onFatalError, onAudioStart) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        onError(t('stt.unsupported'));
        return { started: false };
      }

      recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      const langTag = toLangTag(language);
      recognition.lang = langTag;
      onDevice = await configureOnDevice(SpeechRecognition, recognition, langTag, settings);
      if (dead || !recognition) return { started: false };

      let emptyFinalCount = 0;
      let audioStarted = false;
      let sessionStartTime = Date.now();
      let restartCount = 0;

      recognition.onresult = (e) => {
        if (dead) return;
        touch();
        noSpeechCount = 0;
        abortCount = 0;
        errorsSinceResult = 0;
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const result = e.results[i];
          let text = result[0].transcript.trim();
          if (result.isFinal) {
            // Android Chrome sometimes sends empty finals — use last interim as fallback
            if (!text && lastInterimText) {
              text = lastInterimText;
              sttDebug(`FINAL(empty→interim) "${text.slice(0, 40)}"`);
            }
            if (!text) {
              emptyFinalCount++;
              sttDebug(`FINAL(skip) empty #${emptyFinalCount}`);
              if (emptyFinalCount >= 8 && !hasResultInSession && shouldRestart && recognition) {
                sttDebug(`⚠️ Too many empty finals (${emptyFinalCount}) — aborting session`);
                selfAbort = true;
                try { recognition.abort(); } catch { /* ignore */ }
              }
              hadFinalSinceLastInterim = true;
              continue;
            }
            emptyFinalCount = 0;
            hasResultInSession = true;
            clearWatchdog();
            const now = Date.now();
            const gap = lastFinalTime ? now - lastFinalTime : 0;
            const growWindow = 2000;
            const dedupWindow = 2000;
            const isProgressive = text.startsWith(lastFinalText);
            const isSubset = lastFinalText.startsWith(text);
            const shouldGrow = isProgressive && (now - lastFinalTime) < growWindow;
            const shouldDedup = isSubset && (now - lastFinalTime) < dedupWindow;

            if (onReplace && lastFinalText && lastFinalSessionId === sessionId && (shouldGrow || shouldDedup)) {
              sttDebug(`REPLACE(${isProgressive ? 'grow' : 'dedup'}) gap=${gap}ms "${lastFinalText.slice(0, 20)}" → "${text.slice(0, 30)}"`);
              onReplace(isSubset ? lastFinalText : text);
            } else {
              sttDebug(`FINAL gap=${gap}ms sid=${sessionId} "${text.slice(0, 40)}"`);
              onFinal(text);
            }
            if (!isSubset) lastFinalText = text;
            lastFinalTime = now;
            lastFinalSessionId = sessionId;
            lastInterimText = '';
            hadFinalSinceLastInterim = true;
          } else {
            lastInterimText = text;
            hadFinalSinceLastInterim = false;
            if (text) onInterim(text);
          }
        }
      };

      // Android Chrome ends/errors the recognizer every few seconds. Restarts are silent;
      // the user only hears about it when the engine is truly stuck (then the session
      // recovers it) or the mic permission is gone.
      const toastThrottled = (msg) => {
        const now = Date.now();
        if (now - lastErrorToastAt < 30000) return;
        lastErrorToastAt = now;
        onError(msg);
      };
      recognition.onerror = (e) => {
        if (dead) return;
        touch();
        sttDebug(`ERROR: ${e.error} ${e.message || ''}`);
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          dead = true;
          shouldRestart = false;
          onError(t('stt.mic_permission_denied_detail'));
          onFatalError?.(this.variant, 'permanent');
          return;
        }
        if (e.error === 'aborted' && selfAbort) { selfAbort = false; return; } // our own watchdog
        if (e.error === 'no-speech') {
          noSpeechCount++;
          if (noSpeechCount >= 3 && !noSpeechNotified) {
            noSpeechNotified = true;
            onError(t('stt.no_mic_input'));
          }
          return; // silence is normal, never fatal
        }
        errorsSinceResult++;
        if (e.error === 'aborted') abortCount++;
        if (errorsSinceResult >= 8 || abortCount >= 12) {
          // Give up quietly; the session restarts a fresh engine and only warns the
          // user if that keeps failing too.
          dead = true;
          shouldRestart = false;
          onFatalError?.(this.variant);
          return;
        }
        if (e.error !== 'aborted' && e.error !== 'network') toastThrottled(`Speech recognition error: ${e.error}`);
      };

      recognition.onaudiostart = () => {
        touch();
        audioStarted = true;
        hasResultInSession = false;
        sttDebug('🎤 Audio started');
        // Only the first audio start of this engine instance counts as "connected";
        // every later one is an internal restart and must not flap the UI.
        if (!audioStartedOnce) {
          audioStartedOnce = true;
          onAudioStart?.();
        }
      };

      recognition.onstart = () => touch();
      recognition.onspeechstart = () => {
        touch();
        // Watchdog: speech detected but no result within 5s → force restart
        if (!hasResultInSession) {
          clearWatchdog();
          speechWatchdog = setTimeout(() => {
            if (!hasResultInSession && shouldRestart && recognition) {
              sttDebug('⚠️ Watchdog: speech detected but no results in 5s — forcing restart');
              selfAbort = true;
              try { recognition.abort(); } catch { /* ignore */ }
            }
          }, 5000);
        }
      };

      recognition.onaudioend = () => clearWatchdog();

      recognition.onend = () => {
        if (dead) return;
        touch();
        const sessionDur = ((Date.now() - sessionStartTime) / 1000).toFixed(1);
        // Flush pending interim text as final before restarting
        if (lastInterimText && !hadFinalSinceLastInterim) {
          sttDebug(`💾 Flush interim on end: "${lastInterimText.slice(0, 40)}"`);
          onFinal(lastInterimText);
          lastInterimText = '';
          hadFinalSinceLastInterim = true;
        }
        if (!shouldRestart) { sttDebug(`⏹️ Stopped (session ${sessionDur}s)`); return; }

        restartCount++;
        sessionId++;
        lastFinalText = '';
        lastFinalTime = 0;
        emptyFinalCount = 0;
        sttDebug(`🔄 RESTART #${restartCount} sid=${sessionId} (session was ${sessionDur}s)`);
        const scheduleRestart = (delay) => {
          setTimeout(() => {
            if (!shouldRestart || dead || !recognition) return;
            try {
              sessionStartTime = Date.now();
              recognition.start();
              restartFailCount = 0;
            } catch (err) {
              restartFailCount++;
              sttDebug(`❌ Restart failed #${restartFailCount}: ${err.message}`);
              if (restartFailCount >= 3) {
                shouldRestart = false;
                restartFailCount = 0;
                onError(t('stt.restart_failed'));
                onFatalError?.(this.variant);
              } else {
                scheduleRestart(300 * restartFailCount);
              }
            }
          }, delay);
        };
        scheduleRestart(100);
      };

      shouldRestart = true;
      try {
        recognition.start();
      } catch (err) {
        onError(err.message);
        onFatalError?.(this.variant);
        return { started: false };
      }

      // Hang watchdog: no events at all → abort to force an onend/restart; if even that
      // produces nothing, hand over to the session, which starts a fresh recognizer.
      touch();
      const variant = this.variant;
      hangTimer = setInterval(() => {
        if (dead || !shouldRestart) return;
        const idle = Date.now() - lastEventAt;
        if (idle < HANG_MS) return;
        if (idle < HANG_MS + 5000) {
          sttDebug(`⚠️ No recognizer events for ${Math.round(idle / 1000)}s — aborting`);
          selfAbort = true;
          try { recognition?.abort(); } catch { /* ignore */ }
          return;
        }
        sttDebug('⚠️ Recognizer still silent after abort — handing over to the session');
        dead = true;
        shouldRestart = false;
        clearInterval(hangTimer); hangTimer = null;
        try { recognition?.abort(); } catch { /* ignore */ }
        onFatalError?.(variant);
      }, 5000);

      // Network timeout: if no audio input within 10s, notify
      setTimeout(() => {
        if (!audioStarted && shouldRestart) onError(t('stt.network_timeout'));
      }, 10000);

      return { started: true };
    },

    stop() {
      dead = true;
      shouldRestart = false;
      clearWatchdog();
      if (hangTimer) { clearInterval(hangTimer); hangTimer = null; }
      try { recognition?.stop(); } catch { /* ignore */ }
      recognition = null;
    },
  };
}

// ===== Native bridge engine (React Native WebView → device recognizer) =====
function createNativeBridgeEngine(language) {
  const bridge = () => window.__nativeBridge;
  return {
    name: 'native',
    supportsPause: true,
    start(onInterim, onFinal, onError, onReplace, onFatalError, onAudioStart) {
      const b = bridge();
      if (!b) return { started: false };
      b.sttCallbacks = {
        onInterim,
        onFinal: (text) => { if (text?.trim()) onFinal(text); },
        onError,
        onConnected: () => onAudioStart?.(),
      };
      b.startSTT(language);
      return { started: true };
    },
    pause() { bridge()?.pauseSTT?.(); },
    resume() { bridge()?.resumeSTT?.(language); },
    stop() {
      const b = bridge();
      if (!b) return;
      b.stopSTT?.();
      b.sttCallbacks = {};
    },
  };
}

// ===== Keyboard voice-input engine =====
function loadKeyboardEngine(settings) {
  return createKeyboardEngine({ commitIdleMs: settings.keyboardCommitMs || 2500 });
}

// ===== Unified STT interface =====
export function createSTT() {
  let engine = null;
  let isRunning = false;
  let isPaused = false;

  return {
    get isRunning() { return isRunning && !isPaused; },
    get isPaused() { return isPaused; },
    get engineName() { return engine?.variant || engine?.name || null; },
    get supportsPause() { return !!engine?.supportsPause; },

    /**
     * @returns {Promise<boolean>} whether an engine started. On false the error has
     * already been reported through onError.
     */
    async start({ language, settings, onInterim, onFinal, onError, onReplace, onFatalError, onConnecting, onConnected, onRecordingStream, session }) {
      if (isRunning) return true;
      const cfg = settings || {};
      // Synchronously prime AudioContext inside the user tap gesture (iOS Safari / mobile Chrome)
      // before any async probe or getUserMedia awaits can expire the gesture activation.
      // Only when the cloud engine may still be the one: it is the only engine that uses it.
      const cloudPossible = !isAndroidServiceAvailable() && (isCloudSttAvailable() || !isProbeComplete());
      if (cloudPossible && cfg.sttEngine !== 'keyboard') primeCloudAudioContext?.();
      // If the initial /api/realtime-token probe is still in flight on slow mobile networks,
      // wait briefly so we don't fall back to Web Speech prematurely.
      if (typeof isProbeComplete === 'function' && !isProbeComplete() && !isCloudSttAvailable() && cfg.sttEngine !== 'keyboard') {
        onConnecting?.();
        await waitForProxyProbe?.(3000);
      }
      const which = resolveEngine(cfg);
      sttDebug(`[STT] engine=${which} platform=${isMobileUA() ? 'mobile' : 'desktop'}`);
      if (which !== 'cloud') releasePrimedAudioContext?.(); // primed for nothing: close it

      const safeFinal = (text, ...meta) => { if (text && text.trim()) onFinal(text, ...meta); };
      // settled: what the engine's stop() returned (the Android service still hands over its
      // last lines and recording after this), so the session can wait for it.
      const fatal = (variant, reason) => {
        sttDebug(`[STT] fatal engine error (${reason || 'unknown'}) — resetting`);
        // The cloud engine cannot transcribe (no credit left / failing utterances): stop
        // choosing it until a reload, so the session's restart lands on the device's own
        // recognizer instead of the same dead end.
        if (reason === 'cloud-unavailable') blockCloudStt(reason);
        let settled;
        try { settled = engine?.stop(); } catch { /* already torn down */ }
        isRunning = false;
        isPaused = false;
        engine = null;
        onFatalError?.(variant || which, reason, settled);
      };

      // Keyboard engine must focus its textarea inside the user gesture: no awaits before start().
      let desktopMicStream = null;
      if (which === 'keyboard') {
        engine = loadKeyboardEngine(cfg);
      } else if (which === 'android-service') {
        engine = createAndroidServiceEngine({
          language, model: CLOUD_STT_MODELS[0], getPersonalKey: () => getUserApiKey('openai'),
          confirm: confirmDialog, session: session || {},
        });
      } else if (which === 'cloud') {
        // Fixed to gpt-4o-mini-transcribe ($0.003/min; silence is not billed, only VAD speech).
        engine = createCloudEngine({ language, model: CLOUD_STT_MODELS[0], getPersonalKey: () => getUserApiKey('openai') });
      } else if (which === 'whisper') {
        try {
          const spec = './stt-whisper.js';
          const mod = await import(/* @vite-ignore */ spec);
          engine = mod.createWhisperEngine({ language, modelId: cfg.whisperModel });
        } catch (err) {
          sttDebug(`[STT] whisper engine unavailable: ${err.message}`);
          onError(t('settings.whisper_unsupported'));
          return false;
        }
      } else if (which === 'native') {
        engine = createNativeBridgeEngine(language);
      } else {
        // Desktop browsers: grab the mic once so audio recording can share the stream.
        // Mobile: getUserMedia and SpeechRecognition cannot coexist on Android.
        if (!isMobileUA()) {
          try {
            desktopMicStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          } catch (err) {
            sttDebug(`[STT] Mic permission failed: ${err.name} - ${err.message}`);
            if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') onError(t('stt.mic_not_found'));
            else onError(t('stt.mic_permission_denied_detail'));
            return false;
          }
        }
        engine = createWebSpeechEngine(language, cfg);
      }

      const mine = engine;
      onConnecting?.();
      const started = await mine.start(
        onInterim, safeFinal, onError, onReplace, fatal,
        () => onConnected?.(mine?.variant || mine?.name || which),
        onRecordingStream, // engines that own a mic stream (cloud) share a clone with the recorder
      );
      if (engine !== mine) {
        try { mine.stop(); } catch { /* ignore */ }
        desktopMicStream?.getTracks().forEach(tr => tr.stop());
        return false;
      }
      if (!started?.started) {
        desktopMicStream?.getTracks().forEach(tr => tr.stop());
        engine = null;
        return false;
      }
      if (desktopMicStream) {
        if (onRecordingStream) onRecordingStream(desktopMicStream);
        else desktopMicStream.getTracks().forEach(tr => tr.stop());
      }
      isRunning = true;
      isPaused = false;
      return true;
    },

    /** @returns {any} what the engine's pause() returned (a promise for the Android service) */
    pause() {
      if (!engine?.supportsPause || !isRunning || isPaused) return undefined;
      const settled = engine.pause();
      isPaused = true;
      return settled;
    },

    resume() {
      if (!engine?.supportsPause || !isPaused) return;
      engine.resume();
      isPaused = false;
    },

    /** A clone of the engine's own mic stream (cloud engine), for restarting the recorder. */
    cloneRecordingStream() {
      return isRunning ? (engine?.cloneStream?.() || null) : null;
    },

    /** Page visible again: let the engine revive its audio/socket immediately. */
    ensureAlive() {
      if (isRunning && !isPaused) engine?.ensureAlive?.();
    },

    /** @returns {any} what the engine's stop() returned (a promise for the Android service) */
    stop() {
      const settled = engine?.stop();
      engine = null;
      isRunning = false;
      isPaused = false;
      return settled;
    },
  };
}
