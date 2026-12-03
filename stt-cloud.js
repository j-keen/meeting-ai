// @ts-check
// stt-cloud.js - High-accuracy cloud STT engine: OpenAI Realtime transcription over WebSocket.
//
// Auth: a personal OpenAI key from settings is used directly (it is already in this browser);
// otherwise the server mints a short-lived secret at /api/realtime-token from OPENAI_API_KEY.
// Audio: mic → AudioContext @ 24 kHz → PCM16 → base64 `input_audio_buffer.append`.
// Server VAD closes each utterance; deltas → onInterim, completed → onFinal.
// Verified 2026-09-20 against the GA Realtime API (subprotocol auth, no beta header).

import { t } from './i18n.js';
import { setLevelAnalyser, clearLevelAnalyser } from './mic-level.js';

const WS_URL = 'wss://api.openai.com/v1/realtime?intent=transcription';
const SAMPLE_RATE = 24000;
export const CLOUD_STT_MODELS = ['gpt-4o-mini-transcribe', 'gpt-4o-transcribe'];

/** Linearly resample mono Float32 audio from `fromRate` to `toRate` (no-op when rates match). */
export function resampleFloat32(input, fromRate, toRate = SAMPLE_RATE) {
  if (!input || !input.length || !fromRate || Math.abs(fromRate - toRate) < 1) return input;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcIdx = i * ratio;
    const i0 = Math.floor(srcIdx);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const frac = srcIdx - i0;
    out[i] = input[i0] + (input[i1] - input[i0]) * frac;
  }
  return out;
}

/**
 * True when the account behind the key cannot pay for transcription (no credit, quota or
 * billing problem). Retrying this engine cannot help until the account is topped up.
 * @param {{ type?: string, code?: string } | null | undefined} error
 */
export function isCloudQuotaError(error) {
  const tag = `${error?.type || ''} ${error?.code || ''}`.toLowerCase();
  return /insufficient_quota|quota_exceeded|credit|billing/.test(tag);
}

/** Create an AudioContext preferring 24 kHz, falling back to device default rate if unsupported. */
function createAudioContext() {
  const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
  if (!AC) return null;
  try {
    return new AC({ sampleRate: SAMPLE_RATE });
  } catch {
    return new AC();
  }
}

/**
 * Pre-created AudioContext unlocked synchronously inside the user's tap gesture (stt.js).
 * iOS Safari & mobile Chrome require AudioContext creation/resume inside a user gesture;
 * awaiting a proxy probe or getUserMedia first causes AudioContext to stay suspended.
 */
let _primedCtx = null;
export function primeCloudAudioContext() {
  try {
    if (!_primedCtx || _primedCtx.state === 'closed') {
      _primedCtx = createAudioContext();
    }
    _primedCtx?.resume?.()?.catch?.(() => {});
  } catch { /* ignore */ }
}

/**
 * Close a primed context nobody took: another engine was chosen after all. Left open it keeps
 * an audio output stream running for the rest of the page (and browsers allow only a handful
 * of contexts), which matters on phones where the device recognizer starts next.
 */
export function releasePrimedAudioContext() {
  const c = _primedCtx;
  _primedCtx = null;
  try { if (c && c.state !== 'closed') c.close()?.catch?.(() => {}); } catch { /* ignore */ }
}

function takePrimedAudioContext() {
  const c = _primedCtx;
  _primedCtx = null;
  if (c && c.state !== 'closed') return c;
  return createAudioContext();
}

/**
 * Quick 1-second mic + cloud STT readiness check (B5).
 * Opens the mic briefly, measures peak level, verifies AudioContext runs, and probes /api/realtime-token.
 */
export async function runMicQuickCheck({ durationMs = 900 } = {}) {
  let testStream = null;
  let testCtx = null;
  try {
    testCtx = createAudioContext();
    testCtx?.resume?.().catch?.(() => {});
    const [media, cloudOk] = await Promise.all([
      navigator.mediaDevices.getUserMedia({ audio: true }),
      fetch('/api/realtime-token', { method: 'GET' })
        .then(r => r.json().catch(() => ({})))
        .then(d => d?.configured === true)
        .catch(() => false),
    ]);
    testStream = media;
    let peak = 0;
    if (testCtx && typeof testCtx.createAnalyser === 'function') {
      await testCtx.resume?.().catch?.(() => {});
      const src = testCtx.createMediaStreamSource(testStream);
      const analyser = testCtx.createAnalyser();
      analyser.fftSize = 512;
      src.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const end = Date.now() + durationMs;
      while (Date.now() < end) {
        analyser.getFloatTimeDomainData(buf);
        for (let i = 0; i < buf.length; i++) {
          const v = Math.abs(buf[i]);
          if (v > peak) peak = v;
        }
        await new Promise(r => setTimeout(r, 80));
      }
    }
    return {
      ok: true,
      micOk: true,
      cloudOk,
      sampleRate: testCtx?.sampleRate || SAMPLE_RATE,
      peakLevel: peak,
      audioState: testCtx?.state || 'unknown',
    };
  } catch (err) {
    return {
      ok: false,
      micOk: false,
      cloudOk: false,
      sampleRate: 0,
      peakLevel: 0,
      error: err?.name || err?.message || 'mic_error',
    };
  } finally {
    try { testStream?.getTracks?.().forEach(tr => tr.stop()); } catch { /* ignore */ }
    try { testCtx?.close?.().catch?.(() => {}); } catch { /* ignore */ }
  }
}

/**
 * @param {{ language?: string, model?: string, getPersonalKey?: () => string }} opts
 */
export function createCloudEngine({ language = 'ko', model = CLOUD_STT_MODELS[0], getPersonalKey = () => '' } = {}) {
  /** @type {WebSocket | null} */ let ws = null;
  /** @type {MediaStream | null} */ let stream = null;
  /** @type {AudioContext | null} */ let ctx = null;
  /** @type {ScriptProcessorNode | null} */ let processor = null;
  /** @type {AudioWorkletNode | null} */ let worklet = null;
  /** @type {AnalyserNode | null} */ let meter = null; // pocket-mode level, same capture graph
  let active = false;
  let paused = false;
  let reconnects = 0;
  let interim = '';
  let captureMode = 'none';
  let cb = /** @type {any} */ ({});
  let reconnectTimer = null;
  let healthTimer = null;
  let workletFallbackTimer = null;
  let silentGain = null;
  let lastChunkAt = 0;          // last PCM chunk from the capture node (flows even in silence)
  let dead = false;             // handed to the session for a full restart; ignore late events
  let connectStartedAt = 0;
  const CONNECT_TIMEOUT_MS = 15000; // a socket stuck in CONNECTING (Wi-Fi ↔ LTE switch)

  // Liveness thresholds. Audio chunks arrive every ~100 ms, so a gap this long means the
  // AudioContext was suspended/interrupted or the mic track died.
  const AUDIO_STALL_RESUME_MS = 4000;
  const AUDIO_STALL_FATAL_MS = 12000;
  const MAX_BUFFERED_BYTES = 2 * 1024 * 1024; // ~40 s of audio stuck in the socket → reconnect
  const MAX_RECONNECTS = 5;
  const MAX_FAILED_UTTERANCES = 3; // heard by the server but not transcribed, in a row
  let failedUtterances = 0;

  const lang = ['ko', 'en', 'ja', 'zh'].includes(language) ? language : 'ko';
  const sttModel = CLOUD_STT_MODELS.includes(model) ? model : CLOUD_STT_MODELS[0];

  async function getSecret() {
    const personal = (getPersonalKey() || '').trim();
    if (personal) return personal;
    const res = await fetch('/api/realtime-token', {
      method: 'POST',
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: sttModel, language: lang }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.value) {
      const msg = String(data.error || '');
      if (res.status === 404 || /not configured/i.test(msg)) throw new Error(t('stt.cloud_no_key'));
      if (res.status === 429) throw new Error(t('stt.cloud_rate_limited'));
      throw new Error(msg || `realtime token error (${res.status})`);
    }
    return data.value;
  }

  function floatToPcm16Base64(float32) {
    const int16 = new Int16Array(float32.length);
    for (let i = 0; i < float32.length; i++) {
      const s = Math.max(-1, Math.min(1, float32[i]));
      int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    let bin = '';
    const bytes = new Uint8Array(int16.buffer);
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, /** @type {any} */ (bytes.subarray(i, i + 0x8000)));
    }
    return btoa(bin);
  }

  async function connect() {
    const secret = await getSecret();
    if (!active || dead) throw new Error('stopped');
    const socket = new WebSocket(WS_URL, ['realtime', `openai-insecure-api-key.${secret}`]);
    ws = socket;
    connectStartedAt = Date.now();

    socket.onopen = () => {
      reconnects = 0;
      // Personal-key sessions start unconfigured: set model/language/VAD explicitly.
      socket.send(JSON.stringify({
        type: 'session.update',
        session: {
          type: 'transcription',
          audio: {
            input: {
              format: { type: 'audio/pcm', rate: SAMPLE_RATE },
              transcription: { model: sttModel, language: lang },
              turn_detection: { type: 'server_vad', silence_duration_ms: 700 },
            },
          },
        },
      }));
      cb.onConnected?.();
    };

    socket.onmessage = (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      switch (msg.type) {
        case 'conversation.item.input_audio_transcription.delta':
          interim += msg.delta || '';
          if (interim.trim()) cb.onInterim?.(interim);
          break;
        case 'conversation.item.input_audio_transcription.completed': {
          const text = (msg.transcript || interim || '').trim();
          interim = '';
          failedUtterances = 0;
          if (text) cb.onFinal?.(text);
          break;
        }
        case 'conversation.item.input_audio_transcription.failed':
          interim = '';
          transcriptionFailed(msg.error);
          break;
        case 'error':
          if (isCloudQuotaError(msg.error)) transcriptionFailed(msg.error);
          else cb.onError?.(`Cloud STT: ${msg.error?.message || 'unknown error'}`);
          break;
        default:
          break;
      }
    };

    socket.onerror = () => { /* onclose follows; reconnect logic lives there */ };

    socket.onclose = () => {
      if (ws !== socket) return; // superseded
      ws = null;
      scheduleReconnect();
    };
  }

  /**
   * Reconnect with backoff. A failed attempt (e.g. the token fetch fails while the phone
   * is between networks) schedules the next one instead of silently leaving the engine
   * without a socket; after MAX_RECONNECTS the session restarts the whole engine.
   */
  function scheduleReconnect(delayMs) {
    if (!active || dead || ws || reconnectTimer) return;
    if (reconnects >= MAX_RECONNECTS) { giveUp('connection lost'); return; }
    reconnects++;
    const delay = delayMs ?? Math.min(1000 * reconnects, 5000);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (!active || dead || ws) return;
      connect().catch(() => scheduleReconnect());
    }, delay);
  }

  /** Hand over to the session (meeting-session.js recoverStt), which starts a fresh engine. */
  function giveUp(reason) {
    if (dead || !active) return;
    dead = true;
    teardown();
    cb.onFatalError?.('cloud', reason);
  }

  /**
   * The server heard an utterance but returned no text. One stray failure is ignored. An
   * account that cannot pay (no credit left) or a run of failures means this engine will not
   * produce a single line — while the token is still minted, the socket still opens and VAD
   * still fires, so the screen would say "listening…" forever. Tell the user and hand over
   * with 'cloud-unavailable': stt.js stops choosing the cloud engine for this page load and
   * the session restarts on the device's own recognizer.
   */
  function transcriptionFailed(error) {
    if (dead || !active) return;
    const quota = isCloudQuotaError(error);
    failedUtterances++;
    if (!quota && failedUtterances < MAX_FAILED_UTTERANCES) return;
    cb.onError?.(quota ? t('stt.cloud_quota') : t('stt.cloud_failing', { message: error?.message || error?.code || 'error' }));
    giveUp('cloud-unavailable');
  }

  function bytesToBase64(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, /** @type {any} */ (bytes.subarray(i, i + 0x8000)));
    }
    return btoa(bin);
  }

  function sendPcm(base64) {
    lastChunkAt = Date.now();
    if (paused || !ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'input_audio_buffer.append', audio: base64 }));
  }

  function resumeCtx() {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    try { ctx.resume?.()?.catch?.(() => {}); } catch { /* ignore */ }
  }

  /** Periodic liveness check: suspended audio, dead mic, missing or stalled socket. */
  function checkHealth() {
    if (!active || dead || paused) return;
    const stalledFor = Date.now() - lastChunkAt;
    resumeCtx();
    if (stalledFor > AUDIO_STALL_FATAL_MS) { giveUp('audio stalled'); return; }
    if (stalledFor > AUDIO_STALL_RESUME_MS) { try { ctx?.resume?.()?.catch?.(() => {}); } catch { /* ignore */ } }
    if (!ws) scheduleReconnect();
    else if (ws.readyState === 0 && Date.now() - connectStartedAt > CONNECT_TIMEOUT_MS) {
      try { ws.close(); } catch { /* ignore */ } // onclose → scheduleReconnect
    } else if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      // Network is stalled: frames pile up locally. Drop the socket; onclose reconnects.
      try { ws.close(); } catch { /* ignore */ }
    }
  }

  function teardown() {
    if (healthTimer) { clearInterval(healthTimer); healthTimer = null; }
    if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    if (workletFallbackTimer) { clearTimeout(workletFallbackTimer); workletFallbackTimer = null; }
    if (worklet) { try { worklet.port.onmessage = null; worklet.disconnect(); } catch { /* ignore */ } worklet = null; }
    if (processor) { try { processor.onaudioprocess = null; processor.disconnect(); } catch { /* ignore */ } processor = null; }
    if (silentGain) { try { silentGain.disconnect(); } catch { /* ignore */ } silentGain = null; }
    if (meter) { clearLevelAnalyser(meter); meter = null; }
    if (ctx) { ctx.close().catch(() => {}); ctx = null; }
    if (stream) { stream.getTracks().forEach(tr => { tr.onended = null; tr.stop(); }); stream = null; }
    if (ws) {
      const s = ws; ws = null;
      try { s.close(); } catch { /* ignore */ }
    }
    interim = '';
  }

  function shareStream(onRecordingStream) {
    if (typeof onRecordingStream !== 'function' || !stream || typeof stream.clone !== 'function') return;
    try { onRecordingStream(stream.clone()); } catch { /* recording is optional */ }
  }

  function attachScriptProcessor(source) {
    if (!ctx) return;
    const actualRate = ctx.sampleRate || SAMPLE_RATE;
    processor = ctx.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = (e) => {
      const ch = e.inputBuffer.getChannelData(0);
      const samples = actualRate !== SAMPLE_RATE ? resampleFloat32(ch, actualRate, SAMPLE_RATE) : ch;
      sendPcm(floatToPcm16Base64(samples));
    };
    source.connect(processor);
    // Route through a 0-gain node so mobile echo cancellers never mute the mic.
    if (typeof ctx.createGain === 'function') {
      if (!silentGain) {
        silentGain = ctx.createGain();
        silentGain.gain.value = 0;
        silentGain.connect(ctx.destination);
      }
      processor.connect(silentGain);
    } else {
      processor.connect(ctx.destination);
    }
  }

  async function startAudio(mediaStream) {
    // Reuse the AudioContext pre-created inside the user-gesture call of start() so iOS Safari
    // and mobile Chrome do not start suspended after async getUserMedia/connect awaits.
    if (!ctx || ctx.state === 'closed') {
      ctx = takePrimedAudioContext();
    }
    if (!ctx) return 'none';
    if (ctx.state === 'suspended') {
      try { await ctx.resume(); } catch { /* will retry on health check */ }
    }
    if (!active || !ctx) return 'none';
    const source = ctx.createMediaStreamSource(mediaStream);
    // Level meter on the same source (no second mic): read by the pocket-mode overlay.
    if (typeof ctx.createAnalyser === 'function') {
      try {
        meter = ctx.createAnalyser();
        meter.fftSize = 1024;
        source.connect(meter);
        setLevelAnalyser(meter);
      } catch { meter = null; }
    }
    // Preferred: AudioWorklet — runs on the audio thread, so capture continues while the
    // tab is in the background / the screen is off (main-thread ScriptProcessor is throttled).
    if (ctx.audioWorklet && typeof ctx.audioWorklet.addModule === 'function') {
      try {
        await ctx.audioWorklet.addModule('./pcm-worklet.js');
        if (!active || !ctx) return 'none';
        let workletChunks = 0;
        // numberOfOutputs: 1 + 0-gain sink to ctx.destination is required on iOS Safari / WebKit
        // and some Android WebViews so the audio pull-graph actually invokes process().
        worklet = new AudioWorkletNode(ctx, 'pcm-capture', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
        worklet.port.onmessage = (e) => {
          workletChunks++;
          sendPcm(bytesToBase64(new Uint8Array(e.data)));
        };
        source.connect(worklet);
        if (typeof ctx.createGain === 'function' && typeof worklet.connect === 'function') {
          silentGain = ctx.createGain();
          silentGain.gain.value = 0;
          worklet.connect(silentGain);
          silentGain.connect(ctx.destination);
        }
        // Safety net: if a mobile browser loads AudioWorklet but never delivers any PCM chunk
        // within 2.5s, fall back to ScriptProcessor automatically.
        workletFallbackTimer = setTimeout(() => {
          workletFallbackTimer = null;
          if (!active || dead || !ctx || workletChunks > 0) return;
          try { worklet?.port && (worklet.port.onmessage = null); worklet?.disconnect?.(); } catch { /* ignore */ }
          worklet = null;
          try {
            attachScriptProcessor(source);
            captureMode = 'scriptprocessor';
          } catch { /* health check handles stall */ }
        }, 2500);
        return 'worklet';
      } catch { /* fall back below */ }
    }
    if (!active || !ctx) return 'none';
    attachScriptProcessor(source);
    return 'scriptprocessor';
  }

  return {
    name: 'cloud',
    supportsPause: true,

    /**
     * @param {(stream: MediaStream) => void} [onRecordingStream] receives a clone of the mic
     *   stream for the audio recorder (it owns and stops the clone; this engine keeps its own).
     */
    async start(onInterim, onFinal, onError, onReplace, onFatalError, onAudioStart, onRecordingStream) {
      cb = { onInterim, onFinal, onError, onFatalError, onConnected: onAudioStart };
      active = true;
      paused = false;
      dead = false;
      reconnects = 0;
      failedUtterances = 0;
      interim = '';
      // Take or create AudioContext synchronously inside the user-gesture turn (iOS Safari).
      if (!ctx || ctx.state === 'closed') {
        ctx = takePrimedAudioContext();
      }
      resumeCtx();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        if (!active) { teardown(); return { started: false }; } // stopped while asking for the mic
        active = false;
        teardown();
        onError?.(t('stt.cloud_mic_unavailable', { reason: err.name }));
        onFatalError?.('cloud', err.name === 'NotAllowedError' || err.name === 'SecurityError' ? 'permanent' : 'mic');
        return { started: false };
      }
      // stop() may have been called while we awaited (session restarted STT meanwhile):
      // never bring up a zombie engine that nobody can stop.
      if (!active) { teardown(); return { started: false }; }
      try {
        await connect();
      } catch (err) {
        if (!active) { teardown(); return { started: false }; }
        active = false;
        teardown();
        const noKey = err.message === t('stt.cloud_no_key');
        onError?.(noKey ? err.message : t('stt.cloud_error', { message: err.message }));
        onFatalError?.('cloud', noKey ? 'permanent' : 'connect');
        return { started: false };
      }
      if (!active) { teardown(); return { started: false }; }
      captureMode = await startAudio(stream);
      if (!active) { teardown(); return { started: false }; }
      // The OS can take the mic away (another app, a call) — restart the engine.
      stream.getAudioTracks?.().forEach(tr => { tr.onended = () => giveUp('mic ended'); });
      // Suspended/interrupted audio (calls, other media, screen lock on some phones).
      if (ctx) ctx.onstatechange = () => {
        if (!active || paused || !ctx) return;
        if (ctx.state === 'running') lastChunkAt = Date.now(); // fresh grace period after a resume
        else resumeCtx();
      };
      lastChunkAt = Date.now();
      healthTimer = setInterval(checkHealth, 2000);
      // Same mic for the recorder: a clone, so stopping the recording (pause) never ends the
      // engine's track and an engine restart never cuts the recording.
      shareStream(onRecordingStream);
      return { started: true };
    },

    get captureMode() { return captureMode; },

    /** A clone of the live mic stream for the recorder (null when not capturing). */
    cloneStream() {
      if (!active || dead || !stream || typeof stream.clone !== 'function') return null;
      const live = stream.getAudioTracks?.().some(tr => tr.readyState !== 'ended');
      return live === false ? null : stream.clone();
    },
    pause() { paused = true; worklet?.port.postMessage('pause'); },
    resume() {
      paused = false;
      lastChunkAt = Date.now();
      worklet?.port.postMessage('resume');
      resumeCtx();
    },

    /** Called when the page becomes visible again: revive audio and the socket right away. */
    ensureAlive() {
      if (!active || dead || paused) return;
      // Back from a freeze: wall-clock time jumped while no chunks could arrive. Give the
      // resumed audio a fresh grace period instead of declaring an instant stall.
      lastChunkAt = Date.now();
      resumeCtx();
      if (!ws) {
        if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
        scheduleReconnect(0);
      }
    },

    stop() {
      active = false;
      paused = false;
      teardown();
    },
  };
}
