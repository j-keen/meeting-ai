// mic-level.js - A live "is it hearing me?" level for the pocket-mode overlay.
//
// No second microphone is ever opened here. Sources, best first:
//   1. an AnalyserNode the cloud STT engine hangs on its own capture graph (stt-cloud.js),
//   2. an AnalyserNode on a stream the session already holds (desktop Web Speech + recorder),
//   3. a level pushed from outside the page (the Android app's recording service, ~5 Hz),
//   4. speech activity: interim/final STT results pulse the level (engines with no stream,
//      e.g. Android Web Speech or the native bridge).

/** @type {AnalyserNode | null} */
let analyser = null;
/** @type {Float32Array | null} */
let buf = null;
let activityAt = 0;
let external = 0;
let externalAt = 0;

const ACTIVITY_DECAY_MS = 1200;
const EXTERNAL_FRESH_MS = 1500;

/** A 0..1 level measured elsewhere (native recorder). Stale after 1.5 s. */
export function setExternalLevel(level, now = Date.now()) {
  external = Math.max(0, Math.min(1, Number(level) || 0));
  externalAt = now;
}

export function clearExternalLevel() {
  externalAt = 0;
  external = 0;
}

function externalFresh(now) {
  return externalAt > 0 && now - externalAt >= 0 && now - externalAt < EXTERNAL_FRESH_MS;
}

/** Map an RMS amplitude (0..1) to a 0..1 meter value on a -60..-10 dBFS scale. */
export function levelFromRms(rms) {
  if (!(rms > 0)) return 0;
  const db = 20 * Math.log10(rms);
  return Math.max(0, Math.min(1, (db + 60) / 50));
}

/** RMS of a block of float samples. */
export function rmsOf(samples) {
  if (!samples || !samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}

export function setLevelAnalyser(node) {
  analyser = node || null;
  buf = analyser ? new Float32Array(analyser.fftSize || 1024) : null;
}

/** Drop the analyser (only if it is still the registered one). */
export function clearLevelAnalyser(node) {
  if (!node || analyser === node) { analyser = null; buf = null; }
}

/** A transcript interim/final arrived: the mic is clearly hearing speech. */
export function noteSpeechActivity(now = Date.now()) {
  activityAt = now;
}

/** True when the level comes from real audio samples, not from transcript activity. */
export function hasLiveLevel(now = Date.now()) {
  return !!analyser || externalFresh(now);
}

/** Current level 0..1. */
export function getMicLevel(now = Date.now()) {
  if (externalFresh(now)) return external;
  if (analyser && buf) {
    try {
      analyser.getFloatTimeDomainData(/** @type {any} */ (buf));
      return levelFromRms(rmsOf(buf));
    } catch { /* context closed: fall through to activity */ }
  }
  const dt = now - activityAt;
  return dt >= 0 && dt < ACTIVITY_DECAY_MS ? 0.65 * (1 - dt / ACTIVITY_DECAY_MS) : 0;
}

/**
 * Hang an analyser on a stream the session already owns (no new getUserMedia).
 * The small AudioContext closes itself when the stream's tracks end.
 */
let closeStreamLevel = null;
export function detachStreamLevel() {
  closeStreamLevel?.();
}

export function attachStreamLevel(stream) {
  closeStreamLevel?.(); // a previous run's context (stopped tracks do not fire 'ended')
  try {
    const AC = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AC || !stream) return;
    const ctx = new AC();
    const node = ctx.createAnalyser();
    node.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(node);
    setLevelAnalyser(node);
    const close = () => {
      if (closeStreamLevel === close) closeStreamLevel = null;
      clearLevelAnalyser(node);
      ctx.close().catch(() => {});
    };
    closeStreamLevel = close;
    stream.getAudioTracks?.().forEach(tr => tr.addEventListener?.('ended', close, { once: true }));
  } catch { /* metering is optional */ }
}
