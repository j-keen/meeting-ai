// @ts-check
// diarize.js - Optional post-session speaker separation ("화자 구분해서 다시 받아쓰기").
//
// The session recording (audio-recorder.js, on-device) is cut into standalone pieces under
// the Vercel body limit (audio-split.js — no re-encoding for WebM/fragmented MP4; decode +
// 16 kHz WAV otherwise), each piece goes to /api/diarize (gpt-4o-transcribe-diarize), and the
// segments are put back on the meeting's timeline.
//
// Stable speaker labels across pieces: the first piece(s) run alone; for every speaker found
// a 2–6 s reference clip is cut from the decoded audio and sent with later pieces as
// known_speaker_names[] = 'S1'… / known_speaker_references[] = data:audio/wav (verified
// 2026-09-27: the model returns the given names for matched voices, 'A'/'B'… for new ones).
// Up to 4 references. Once two speakers are known the remaining pieces run in parallel.
//
// Naming: a cheap light-tier call guesses which label is the recording's owner ('나') from
// content, participants, the user's profile and loudness (the phone is usually closest to
// its owner); ≤ 2 speakers → 나 / 상대, more → 화자 1, 2, 3 unless the transcript names them.

import { getRecordingParts, getRecordingInfo, initAudioDB } from './audio-recorder.js';
import { splitEncodedAudio, encodeWav, silenceCutPoints } from './audio-split.js';
import { t, getAiLanguage } from './i18n.js';
import { state } from './event-bus.js';
import { modelFor } from './models.js';
import { callGeminiGuarded, isAiAvailable } from './gemini-api.js';

export const DIARIZE_MODEL = 'gpt-4o-transcribe-diarize';

/**
 * Tunables. Price: gpt-4o-transcribe-diarize bills tokens ($2.50/M audio in, $10/M text out).
 * Measured 2026-09-27 on Korean 2-speaker audio: ~10 audio tokens/s in, ~29 tokens/s out
 * (diarized_json is verbose) → ≈ $0.019/min for one request; with 60 s pieces, 10 s overlaps
 * and reference clips a 4.2-min run cost $0.110 (≈ $0.026/min) → estimate with $0.027/min.
 */
const config = {
  endpoint: '/api/diarize',
  maxUploadBytes: 2_800_000,   // + ≤ 4 reference clips (≤ 4 × 350 KB) stays under Vercel's ~4.5 MB
  // Latency grows ~0.3 s per audio second per request (250 s in one request took 81 s), so
  // pieces are short and run in parallel. Pieces overlap by one MediaRecorder cluster (10 s)
  // so words straddling a cut are heard whole once.
  pieceSec: 60,
  overlapSec: 8,
  concurrency: 5,
  usdPerMin: 0.027,
  latencyBaseSec: 4,           // per request
  latencyPerAudioSec: 0.3,     // measured 2026-09-27 (20–250 s pieces: 0.25–0.33 s per audio second)
  minDurationSec: 5,
  refMaxSec: 8,
  refMinSec: 1.5,
  maxKnown: 4,
  wavRate: 16000,
  retries: 2,
};

/** Override tunables (tests: force small chunks). */
export function configureDiarize(partial) {
  Object.assign(config, partial || {});
  return { ...config };
}
try {
  const g = /** @type {any} */ (globalThis);
  if (g.__diarizeConfig) configureDiarize(g.__diarizeConfig);
} catch { /* no globals */ }

class DiarizeError extends Error {
  /** @param {string} code @param {string} [message] */
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

// ===== Eligibility / estimate =====

/** 강의 (lecture) sessions don't get speaker separation. */
export function isLectureMeeting(meeting) {
  return meeting?.preset === 'learning';
}

function parseDuration(str) {
  if (!str || typeof str !== 'string') return 0;
  const p = str.split(':').map(Number);
  if (p.some(n => !Number.isFinite(n))) return 0;
  return p.reduce((acc, n) => acc * 60 + n, 0);
}

/** Recorded length when the recording record doesn't know it (old recordings). */
export function meetingDurationSec(meeting) {
  const fromStr = parseDuration(meeting?.duration);
  if (fromStr) return fromStr;
  const lines = Array.isArray(meeting?.transcript) ? meeting.transcript : [];
  if (lines.length < 2) return 0;
  return Math.max(0, (lines[lines.length - 1].timestamp - (meeting.startTime || lines[0].timestamp)) / 1000);
}

/**
 * @returns {Promise<{ ok: boolean, reason?: 'no_audio'|'lecture'|'too_short', durationSec?: number }>}
 */
export async function canDiarize(meeting) {
  if (!meeting) return { ok: false, reason: 'no_audio' };
  if (isLectureMeeting(meeting)) return { ok: false, reason: 'lecture' };
  try { await initAudioDB(); } catch { return { ok: false, reason: 'no_audio' }; }
  const info = await getRecordingInfo(meeting.id);
  if (!info || !info.size) return { ok: false, reason: 'no_audio' };
  const durationSec = Math.round(info.durationSec || meetingDurationSec(meeting));
  if (durationSec < config.minDurationSec) return { ok: false, reason: 'too_short', durationSec };
  return { ok: true, durationSec };
}

/**
 * Rough wait and price for the save sheet ("약 N초 · 약 $X").
 * @param {number} durationSec
 * @returns {{ seconds: number, usd: number }}
 */
export function estimateDiarize(durationSec) {
  const d = Math.max(0, Number(durationSec) || 0);
  // First piece alone (it provides the voice references), the rest `concurrency` at a time.
  const pieceSec = config.pieceSec + 10;
  const pieces = Math.max(1, Math.ceil(d / config.pieceSec));
  const first = Math.min(d, pieceSec);
  const waves = Math.ceil((pieces - 1) / config.concurrency);
  const perPiece = config.latencyBaseSec + pieceSec * config.latencyPerAudioSec;
  const seconds = Math.round(config.latencyBaseSec + first * config.latencyPerAudioSec + waves * perPiece
    + 5 /* naming */ + d / 120 /* reading + decoding on the device */);
  const usd = Math.round((d / 60) * config.usdPerMin * 1000) / 1000;
  return { seconds, usd };
}

// ===== Audio pieces =====

function baseMime(mime) {
  return String(mime || 'audio/webm').split(';')[0].trim() || 'audio/webm';
}

function extFor(mime) {
  const m = baseMime(mime);
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'mp4';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('mpeg') || m.includes('mp3')) return 'mp3';
  return 'webm';
}

/**
 * Decode an encoded clip to mono samples at `rate` (browser only).
 * @param {Uint8Array | ArrayBuffer} bytes
 */
async function decodeMono(bytes, rate = config.wavRate) {
  const g = /** @type {any} */ (globalThis);
  const OAC = g.OfflineAudioContext || g.webkitOfflineAudioContext;
  if (!OAC) throw new DiarizeError('decode', 'audio decoding unavailable');
  const ctx = new OAC(1, rate, rate);
  const src = bytes instanceof Uint8Array ? bytes.slice().buffer : bytes.slice(0);
  const buf = await ctx.decodeAudioData(src);
  if (buf.numberOfChannels === 1) return { samples: buf.getChannelData(0), rate: buf.sampleRate };
  const out = new Float32Array(buf.length);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const ch = buf.getChannelData(c);
    for (let i = 0; i < out.length; i++) out[i] += ch[i] / buf.numberOfChannels;
  }
  return { samples: out, rate: buf.sampleRate };
}

/** Fallback for containers audio-split can't cut: decode and cut at quiet moments into WAV. */
async function wavPieces(bytes) {
  const { samples, rate } = await decodeMono(bytes);
  const maxSamples = Math.floor((config.maxUploadBytes - 44) / 2);
  const starts = silenceCutPoints(samples, rate, maxSamples);
  return starts.map((s, i) => ({
    bytes: encodeWav(samples.subarray(s, starts[i + 1] ?? samples.length), rate),
    startSec: s / rate,
  }));
}

/**
 * Upload units for a recording: [{ blob, ext, offsetSec }] with offsetSec on the meeting timeline.
 * @param {{ blob: Blob, mimeType: string, startedAt: number }[]} parts
 * @param {number} meetingStart ms
 */
export async function buildUnits(parts, meetingStart) {
  const units = [];
  for (const part of parts) {
    const partOffset = part.startedAt && meetingStart ? Math.max(0, (part.startedAt - meetingStart) / 1000) : 0;
    const bytes = new Uint8Array(await part.blob.arrayBuffer());
    /** @type {{ bytes: Uint8Array, startSec: number, keepFromSec?: number, keepUntilSec?: number }[] | null} */
    let pieces = splitEncodedAudio(bytes, config.maxUploadBytes, { maxSec: config.pieceSec, overlapSec: config.overlapSec });
    let mime = baseMime(part.mimeType || part.blob.type);
    if (!pieces) { pieces = await wavPieces(bytes); mime = 'audio/wav'; }
    for (const p of pieces) {
      units.push({
        blob: new Blob([/** @type {any} */ (p.bytes)], { type: mime }),
        ext: extFor(mime),
        offsetSec: partOffset + p.startSec,
        // Overlapping pieces: each keeps only the segments centred in its own share.
        keepFrom: partOffset + (p.keepFromSec ?? -Infinity),
        keepUntil: partOffset + (p.keepUntilSec ?? Infinity),
        bytes: p.bytes,
      });
    }
  }
  return units;
}

// ===== Transcription requests =====

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * One piece → the server → diarized segments (times relative to the piece).
 * @param {{ blob: Blob, ext: string }} unit
 * @param {{ id: string, ref: string }[]} known
 * @param {string} language
 */
async function transcribeUnit(unit, known, language) {
  let lastErr = null;
  for (let attempt = 0; attempt <= config.retries; attempt++) {
    if (attempt) await sleep(1500 * attempt);
    const fd = new FormData();
    fd.append('file', unit.blob, `chunk.${unit.ext}`);
    fd.append('language', language);
    for (const k of known) {
      fd.append('known_speaker_names[]', k.id);
      fd.append('known_speaker_references[]', k.ref);
    }
    let res;
    try {
      res = await fetch(config.endpoint, { method: 'POST', body: fd });
    } catch (err) {
      lastErr = new DiarizeError('network', err?.message || 'network error');
      continue;
    }
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { segments: Array.isArray(data.segments) ? data.segments : [], duration: Number(data.duration) || 0, usage: data.usage || null };
    if (res.status === 429) throw new DiarizeError('rate_limited', data.error || 'rate limited');
    if (res.status === 413) throw new DiarizeError('too_large', data.error || 'chunk too large');
    if (res.status === 400 && known.length) {
      // A reference the API didn't like shouldn't sink the run: retry this piece without them.
      known = [];
      lastErr = new DiarizeError('server', data.error || `HTTP ${res.status}`);
      continue;
    }
    lastErr = new DiarizeError(res.status >= 500 ? 'server' : 'request', data.error || `HTTP ${res.status}`);
    if (res.status < 500) break;
  }
  throw lastErr || new DiarizeError('server');
}

// ===== Speaker references =====

/**
 * Longest stretch each label talks without interruption (consecutive segments, small gaps).
 * @param {{ speaker: string, start: number, end: number }[]} segs sorted by start
 * @returns {Map<string, { start: number, end: number }>}
 */
export function longestRuns(segs, maxGap = 0.8) {
  const best = new Map();
  let run = null;
  const close = () => {
    if (!run) return;
    const b = best.get(run.speaker);
    if (!b || run.end - run.start > b.end - b.start) best.set(run.speaker, { start: run.start, end: run.end });
    run = null;
  };
  for (const s of segs) {
    if (run && s.speaker === run.speaker && s.start - run.end <= maxGap) { run.end = Math.max(run.end, s.end); continue; }
    close();
    run = { speaker: s.speaker, start: s.start, end: s.end };
  }
  close();
  return best;
}

function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, /** @type {any} */ (bytes.subarray(i, i + 0x8000)));
  return btoa(bin);
}

/** RMS in dBFS of samples[a, b). */
function rmsDb(samples, a, b) {
  let sum = 0; let n = 0;
  for (let i = Math.max(0, a); i < Math.min(samples.length, b); i++) { sum += samples[i] * samples[i]; n++; }
  if (!n || !sum) return -100;
  return 10 * Math.log10(sum / n);
}

/**
 * Pitch (F0, Hz) of voiced 40 ms frames in samples[a, b) — plain autocorrelation, at most
 * maxFrames frames spread over the range. Used to tell voices apart when the API invents an
 * extra speaker in a 1:1 conversation.
 */
export function pitchFrames(samples, rate, a, b, maxFrames = 40) {
  const frame = Math.round(rate * 0.04);
  const minLag = Math.floor(rate / 400), maxLag = Math.ceil(rate / 60);
  const start = Math.max(0, a), end = Math.min(samples.length, b) - frame - maxLag;
  if (end <= start) return [];
  const count = Math.min(maxFrames, Math.floor((end - start) / frame));
  const step = count ? (end - start) / count : 0;
  const out = [];
  for (let k = 0; k < count; k++) {
    const o = Math.floor(start + k * step);
    let e0 = 0;
    for (let i = 0; i < frame; i++) e0 += samples[o + i] * samples[o + i];
    if (e0 / frame < 1e-5) continue; // silence (< -50 dBFS)
    const rs = new Float32Array(maxLag + 2);
    let best = 0;
    for (let lag = minLag; lag <= maxLag; lag++) {
      let c = 0, e1 = 0;
      for (let i = 0; i < frame; i++) { c += samples[o + i] * samples[o + i + lag]; e1 += samples[o + i + lag] * samples[o + i + lag]; }
      rs[lag] = c / Math.sqrt(e0 * e1 || 1);
      if (rs[lag] > best) best = rs[lag];
    }
    if (best <= 0.6) continue; // unvoiced
    // The first peak close to the best one is the period (later ones are its multiples).
    let lagAt = 0;
    for (let lag = minLag + 1; lag < maxLag; lag++) {
      if (rs[lag] >= 0.9 * best && rs[lag] >= rs[lag - 1] && rs[lag] >= rs[lag + 1]) { lagAt = lag; break; }
    }
    if (lagAt) out.push(rate / lagAt);
  }
  return out;
}

function median(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

/**
 * 1:1 conversations have two voices. When the API still returns a third label (it sometimes
 * splits one voice inside a piece), fold each extra label into the closest of the two main
 * speakers by pitch and loudness. Pure.
 * @param {{ speaker: string, start: number, end: number }[]} segs
 * @param {Record<string, { db?: number, f0?: number | null }>} voices
 */
export function foldExtraSpeakers(segs, voices, keep = 2) {
  const talk = new Map();
  for (const s of segs) talk.set(s.speaker, (talk.get(s.speaker) || 0) + Math.max(0, s.end - s.start));
  if (talk.size <= keep) return segs;
  const main = [...talk.entries()].sort((a, b) => b[1] - a[1]).slice(0, keep).map(([id]) => id);
  const dist = (x, y) => {
    const a = voices[x] || {}, b = voices[y] || {};
    let d = 0, n = 0;
    if (a.f0 && b.f0) { d += Math.abs(12 * Math.log2(a.f0 / b.f0)) / 2; n++; }
    if (Number.isFinite(a.db) && Number.isFinite(b.db)) { d += Math.abs(a.db - b.db) / 6; n++; }
    return n ? d / n : Infinity;
  };
  const target = new Map();
  for (const id of talk.keys()) {
    if (main.includes(id)) continue;
    const scored = main.map(m => [m, dist(id, m)]).sort((a, b) => a[1] - b[1]);
    if (Number.isFinite(scored[0][1])) target.set(id, scored[0][0]);
  }
  return segs.map((s, i) => {
    if (main.includes(s.speaker)) return s;
    if (target.has(s.speaker)) return { ...s, speaker: target.get(s.speaker) };
    // No acoustic evidence: the neighbour who isn't speaking right before is the likely one.
    const prev = segs.slice(0, i).reverse().find(x => main.includes(x.speaker));
    const other = prev ? main.find(m => m !== prev.speaker) : main[0];
    return { ...s, speaker: other || main[0] };
  });
}

// ===== Timeline assembly =====

/**
 * Merge a speaker's consecutive fragments into readable lines; fold one-off stray labels
 * (a cough labelled 'C') into the neighbouring speaker. Pure.
 * @param {{ speaker: string, start: number, end: number, text: string }[]} segs sorted
 */
export function assembleSegments(segs, { maxGap = 1.5, maxChars = 400 } = {}) {
  const sorted = [...segs].filter(s => s && String(s.text || '').trim()).sort((a, b) => a.start - b.start);
  const total = sorted.reduce((n, s) => n + Math.max(0, s.end - s.start), 0);
  const stats = new Map();
  for (const s of sorted) {
    const st = stats.get(s.speaker) || { dur: 0, count: 0 };
    st.dur += Math.max(0, s.end - s.start); st.count++;
    stats.set(s.speaker, st);
  }
  const stray = new Set([...stats.entries()]
    .filter(([, st]) => stats.size > 1 && st.count <= 2 && st.dur < Math.max(2, total * 0.03))
    .map(([id]) => id));
  const relabeled = sorted.map((s, i) => {
    if (!stray.has(s.speaker)) return { ...s, text: String(s.text).trim() };
    const prev = sorted.slice(0, i).reverse().find(x => !stray.has(x.speaker));
    const next = sorted.slice(i + 1).find(x => !stray.has(x.speaker));
    return { ...s, text: String(s.text).trim(), speaker: (prev || next || s).speaker };
  });
  const out = [];
  for (const s of relabeled) {
    const last = out[out.length - 1];
    if (last && last.speaker === s.speaker && s.start - last.end <= maxGap && last.text.length + s.text.length < maxChars) {
      last.text = `${last.text} ${s.text}`;
      last.end = Math.max(last.end, s.end);
    } else {
      out.push({ speaker: s.speaker, start: s.start, end: s.end, text: s.text });
    }
  }
  return out;
}

/** Renumber labels S1…Sn by first appearance. Pure. */
export function renumberSpeakers(segs) {
  const map = new Map();
  for (const s of segs) if (!map.has(s.speaker)) map.set(s.speaker, `S${map.size + 1}`);
  return { segments: segs.map(s => ({ ...s, speaker: map.get(s.speaker) })), map };
}

// ===== Naming =====

function defaultNames(ids, meId) {
  if (ids.length === 2) {
    const me = meId && ids.includes(meId) ? meId : ids[0];
    return ids.map(id => ({ id, name: id === me ? t('diarize.me') : t('diarize.other') }));
  }
  return ids.map((id, i) => ({ id, name: t('diarize.speaker_n', { n: i + 1 }) }));
}

function parseJsonObject(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch { /* fall through */ }
  const m = String(text).match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* ignore */ } }
  return null;
}

/**
 * Build the naming prompt. Pure (exported for tests).
 * @param {{ meeting: any, segments: any[], ids: string[], loudness: Record<string, number>, lang: string, profile?: string }} p
 */
export function buildNamingPrompt({ meeting, segments, ids, loudness, lang, profile = '' }) {
  const perSpeaker = ids.map(id => {
    const mine = segments.filter(s => s.speaker === id);
    const secs = Math.round(mine.reduce((n, s) => n + (s.end - s.start), 0));
    const sample = mine.slice(0, 12).map(s => `  - ${s.text.slice(0, 140)}`).join('\n');
    const loud = Number.isFinite(loudness[id]) ? `, loudness ${loudness[id].toFixed(1)} dBFS` : '';
    return `${id} (${mine.length} lines, ${secs}s${loud}):\n${sample}`;
  }).join('\n\n');
  const flow = segments.slice(0, 40).map(s => `${s.speaker}: ${s.text.slice(0, 100)}`).join('\n');
  const participants = Array.isArray(meeting?.participants) ? meeting.participants.map(p => (typeof p === 'string' ? p : p?.name)).filter(Boolean) : [];
  const kind = meeting?.preset === 'conversation' ? '1:1 conversation' : 'meeting';
  return `A ${kind} was recorded on the owner's phone and split by voice into speakers ${ids.join(', ')}.
Decide which speaker is the phone's OWNER, and give a speaker a real name only when the transcript makes it clear (someone is addressed by name right before they answer, or introduces themselves). Never invent names; use null when unsure.
Hints: the phone is usually closest to its owner, so the owner is often the loudest speaker, but content wins over loudness.
${profile ? `Owner profile: ${profile.slice(0, 300)}\n` : ''}${participants.length ? `Known participants: ${participants.join(', ')}\n` : ''}${meeting?.title ? `Title: ${meeting.title}\n` : ''}${meeting?.meetingContext ? `Context: ${String(meeting.meetingContext).slice(0, 300)}\n` : ''}
Speakers:
${perSpeaker}

Opening of the conversation:
${flow}

Return a JSON object: {"me": "<speaker id or null>", "names": {${ids.map(id => `"${id}": "<name or null>"`).join(', ')}}}${lang === 'ko' ? ' (names as written in Korean)' : ''}`;
}

/**
 * Guess the owner and names. Never throws: falls back to loudness / order.
 * @returns {Promise<{ speakers: { id: string, name: string }[], meId?: string }>}
 */
async function nameSpeakers(meeting, segments, ids, loudness) {
  if (!ids.length) return { speakers: [] };
  const loudest = ids.filter(id => Number.isFinite(loudness[id])).sort((a, b) => loudness[b] - loudness[a])[0];
  let meId = loudest || ids[0];
  let names = {};
  if (ids.length >= 2 && isAiAvailable()) {
    try {
      const prompt = buildNamingPrompt({ meeting, segments, ids, loudness, lang: getAiLanguage(), profile: state.settings?.userProfile || '' });
      const data = await callGeminiGuarded(modelFor('speakers'), {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
      }, {});
      const parsed = parseJsonObject(data?.candidates?.[0]?.content?.parts?.[0]?.text || '');
      if (parsed && ids.includes(parsed.me)) meId = parsed.me;
      if (parsed?.names && typeof parsed.names === 'object') names = parsed.names;
    } catch (err) {
      console.warn('[diarize] naming failed, using defaults:', err?.message || err);
    }
  }
  // A clearly louder voice (≥ 6 dB) is the phone's owner whatever the content suggests.
  const byLoud = ids.filter(id => Number.isFinite(loudness[id])).sort((a, b) => loudness[b] - loudness[a]);
  if (ids.length === 2 && byLoud.length === 2 && loudness[byLoud[0]] - loudness[byLoud[1]] >= 6) meId = byLoud[0];
  if (ids.length === 1) return { speakers: [{ id: ids[0], name: t('diarize.speaker_n', { n: 1 }) }] };
  if (ids.length === 2) return { speakers: defaultNames(ids, meId), meId };
  const speakers = defaultNames(ids).map(sp => {
    const n = names[sp.id];
    const clean = typeof n === 'string' ? n.trim().slice(0, 30) : '';
    return clean && clean.toLowerCase() !== 'null' ? { ...sp, name: clean } : sp;
  });
  return { speakers, meId };
}

// ===== Main =====

/**
 * Re-transcribe the meeting's recording with speaker labels.
 * @param {any} meeting saved meeting ({ id, startTime, preset, transcript, … })
 * @param {{ onProgress?: (stage: 'upload'|'transcribe'|'align'|'name', done: number, total: number) => void, language?: string }} [opts]
 * @returns {Promise<{ segments: { speaker: string, start: number, end: number, text: string }[], coverage: { start: number, end: number }[], speakers: { id: string, name: string }[], meId?: string, stats: any }>}
 */
export async function runDiarization(meeting, { onProgress, language } = {}) {
  const progress = (stage, done, total) => { try { onProgress?.(stage, done, total); } catch { /* UI only */ } };
  if (!meeting?.id) throw new DiarizeError('no_audio', t('diarize.err_no_audio'));
  await initAudioDB().catch(() => {});
  const parts = await getRecordingParts(meeting.id);
  if (!parts.length) throw new DiarizeError('no_audio', t('diarize.err_no_audio'));
  const lang = language || state.settings?.language || 'ko';
  const t0 = Date.now();

  progress('upload', 0, 1);
  let units;
  try {
    units = await buildUnits(parts, meeting.startTime || parts[0].startedAt);
  } catch {
    throw new DiarizeError('decode', t('diarize.err_decode'));
  }
  if (!units.length) throw new DiarizeError('no_audio', t('diarize.err_no_audio'));
  progress('upload', 1, 1);

  /** @type {{ id: string, ref: string }[]} */
  const known = [];
  let nextId = 1;
  const voiceSum = new Map(); // stable id → { e, secs, f0s }
  const results = new Array(units.length);
  const usage = { input: 0, output: 0 };
  let done = 0;
  progress('transcribe', 0, units.length);

  const runUnit = async (i) => {
    const unit = units[i];
    const r = await transcribeUnit(unit, known.slice(0, config.maxKnown), lang);
    if (r.usage) { usage.input += r.usage.input_tokens || 0; usage.output += r.usage.output_tokens || 0; }
    // Local label → stable id ('S3' comes back as 'S3'; 'A' is new in this piece).
    const knownIds = new Set(known.map(k => k.id));
    const local = new Map();
    const segs = r.segments.map(s => {
      const label = String(s.speaker);
      if (!local.has(label)) local.set(label, knownIds.has(label) ? label : `S${nextId++}`);
      return { speaker: local.get(label), start: unit.offsetSec + s.start, end: unit.offsetSec + s.end, text: s.text, _rel: s.start, _relEnd: s.end };
    });
    results[i] = segs.filter(s => {
      const mid = (s.start + s.end) / 2;
      return mid >= unit.keepFrom && mid < unit.keepUntil;
    });
    // New voices (and loudness) need the decoded piece.
    const fresh = [...new Set(segs.map(s => s.speaker))].filter(id => !known.some(k => k.id === id));
    if (fresh.length || i === 0) {
      try {
        const { samples, rate } = await decodeMono(unit.bytes);
        // Some decoders pad a piece that doesn't start at 0 s; line the clip up with the API's time.
        const pad = r.duration && samples.length / rate - r.duration > 0.5 ? samples.length / rate - r.duration : 0;
        const at = (sec) => Math.round((sec + pad) * rate);
        for (const s of segs) {
          const st = voiceSum.get(s.speaker) || { e: 0, secs: 0, f0s: [] };
          const d = Math.max(0, s._relEnd - s._rel);
          st.e += Math.pow(10, rmsDb(samples, at(s._rel), at(s._relEnd)) / 10) * d; st.secs += d;
          if (st.f0s.length < 200) st.f0s.push(...pitchFrames(samples, rate, at(s._rel), at(s._relEnd), 8));
          voiceSum.set(s.speaker, st);
        }
        const runs = longestRuns(segs.map(s => ({ speaker: s.speaker, start: s._rel, end: s._relEnd })));
        for (const id of fresh) {
          if (known.length >= config.maxKnown || known.some(k => k.id === id)) continue;
          const run = runs.get(id);
          if (!run || run.end - run.start < config.refMinSec) continue;
          const clip = samples.subarray(at(run.start), at(Math.min(run.end, run.start + config.refMaxSec)));
          if (clip.length < Math.round(config.refMinSec * rate)) continue;
          known.push({ id, ref: `data:audio/wav;base64,${bytesToBase64(encodeWav(clip, rate))}` });
        }
      } catch (err) {
        console.warn('[diarize] reference clip unavailable:', err?.message || err);
      }
    }
    done++;
    progress('transcribe', done, units.length);
  };

  // Warm-up: pieces one at a time until two voices are known (or nothing left), then the rest in parallel.
  let i = 0;
  while (i < units.length && known.length < Math.min(2, config.maxKnown)) await runUnit(i++);
  const queue = [];
  for (; i < units.length; i++) queue.push(i);
  const workers = Array.from({ length: Math.min(config.concurrency, queue.length) }, async () => {
    while (queue.length) await runUnit(/** @type {number} */ (queue.shift()));
  });
  await Promise.all(workers);

  progress('align', 0, 1);
  /** @type {Record<string, { db?: number, f0?: number | null }>} */
  const voices = {};
  for (const [id, st] of voiceSum) voices[id] = { db: st.secs > 0 ? 10 * Math.log10(st.e / st.secs || 1e-10) : undefined, f0: median(st.f0s) };
  let flat = results.flat().map(({ speaker, start, end, text }) => ({ speaker, start, end, text }));
  if (meeting.preset === 'conversation') flat = foldExtraSpeakers(flat, voices, 2);
  const assembled = assembleSegments(flat);
  const { segments, map } = renumberSpeakers(assembled);
  const ids = [...new Set(segments.map(s => s.speaker))];
  const loudness = {};
  const pitch = {};
  for (const [oldId, v] of Object.entries(voices)) {
    const nid = map.get(oldId);
    if (!nid) continue;
    if (Number.isFinite(v.db)) loudness[nid] = v.db;
    if (v.f0) pitch[nid] = Math.round(v.f0);
  }
  progress('align', 1, 1);

  progress('name', 0, 1);
  const named = await nameSpeakers(meeting, segments, ids, loudness);
  progress('name', 1, 1);

  const audioSec = flat.reduce((m, s) => Math.max(m, s.end), 0);
  return {
    segments,
    coverage: recordedRanges(parts, meeting.startTime || parts[0].startedAt, audioSec),
    speakers: named.speakers,
    ...(named.meId ? { meId: named.meId } : {}),
    stats: {
      pieces: units.length,
      knownReferences: known.length,
      ms: Date.now() - t0,
      usage,
      usd: Math.round(((usage.input * 2.5 + usage.output * 10) / 1e6) * 10000) / 10000,
      audioSec: Math.round(audioSec),
      loudness,
      pitch,
      labelsBeforeFold: voiceSum.size,
    },
  };
}

// ===== Meeting helpers (pure) =====

/**
 * Wall-clock stretches (ms) the recording covers, one per run. Lines outside them (e.g. said
 * after 이어서 녹음 with no new run) are not in the diarized result and must be kept as they are.
 * Old single-blob records don't know their end: assume they cover what was transcribed.
 * @param {{ startedAt: number, endedAt: number }[]} parts
 * @param {number} meetingStart ms
 * @param {number} audioSec furthest diarized segment end (s, meeting timeline)
 * @returns {{ start: number, end: number }[]}
 */
export function recordedRanges(parts, meetingStart, audioSec = 0) {
  const out = [];
  for (const p of parts || []) {
    const start = Number(p?.startedAt) || Number(meetingStart) || 0;
    const end = Number(p?.endedAt) > start ? Number(p.endedAt) : 0;
    if (!end) return []; // unknown → treat everything as covered (legacy behaviour)
    out.push({ start, end });
  }
  if (!out.length && audioSec > 0 && meetingStart) out.push({ start: meetingStart, end: meetingStart + audioSec * 1000 });
  return out;
}

/** Is a live line's timestamp inside a recorded stretch? (STT finals land a little after the words.) */
function isCovered(ts, ranges) {
  if (!ranges.length) return true;
  return ranges.some(r => ts >= r.start - 2000 && ts <= r.end + 4000);
}

/**
 * The full live transcript of a meeting: the kept original plus live lines added since the last
 * diarization (they have no speaker and aren't in liveTranscript yet), in time order.
 */
export function currentLiveLines(meeting) {
  const cur = Array.isArray(meeting?.transcript) ? meeting.transcript : [];
  if (!Array.isArray(meeting?.liveTranscript)) return cur;
  const prev = meeting.liveTranscript;
  const ids = new Set(prev.map(l => l?.id).filter(Boolean));
  const keys = new Set(prev.map(l => `${l?.timestamp}|${l?.text}`));
  const added = cur.filter(l => l && !l.speaker && !(l.id && ids.has(l.id)) && !keys.has(`${l.timestamp}|${l.text}`));
  if (!added.length) return prev;
  return [...prev, ...added].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
}

let idSeq = 0;
function newLineId() {
  idSeq = (idSeq + 1) % 1e6;
  return `d${Date.now().toString(36)}${idSeq.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Put the speaker-labelled transcript on the meeting (returns a new object).
 * The live transcript is kept as meeting.liveTranscript (a re-run keeps the original plus live
 * lines added since, e.g. after 이어서 녹음). Live lines outside the recording stay in the transcript.
 */
export function applyDiarization(meeting, result) {
  const start = Number(meeting?.startTime) || 0;
  const original = currentLiveLines(meeting);
  const marks = original.filter(l => l?.bookmarked).map(l => l.timestamp);
  const ranges = Array.isArray(result?.coverage) ? result.coverage : [];
  // Live lines the recording doesn't cover stay in the transcript, unlabeled.
  const uncovered = ranges.length ? original.filter(l => l && !isCovered(Number(l.timestamp) || 0, ranges)) : [];
  const diarizedLines = (result?.segments || []).map(s => {
    const ts = Math.round(start + s.start * 1000);
    const endTs = Math.round(start + s.end * 1000);
    const line = { id: newLineId(), text: s.text, timestamp: ts, speaker: s.speaker };
    // Keep ★ bookmarks: a live line bookmarked while this stretch was being said.
    if (marks.some(m => m >= ts - 1000 && m <= endTs + 3000)) line.bookmarked = true;
    return line;
  });
  const transcript = uncovered.length
    ? [...diarizedLines, ...uncovered.map(l => ({ ...l }))].sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
    : diarizedLines;
  const named = keepEarlierNames(meeting, result);
  return {
    ...meeting,
    liveTranscript: original,
    transcript,
    speakers: named.speakers,
    diarized: { at: Date.now(), model: DIARIZE_MODEL, ...(named.meId ? { meId: named.meId } : {}) },
  };
}

/**
 * A re-run hears the same recording, so labels come back as the same ids (S1, S2 are anchored on
 * the first piece). Keep the names — and who is 나 — the user already had, so a re-run never
 * silently flips 나/상대 or undoes a rename. New ids get the fresh AI names.
 */
function keepEarlierNames(meeting, result) {
  const fresh = (result?.speakers || []).map(sp => ({ id: sp.id, name: sp.name }));
  const prev = Array.isArray(meeting?.speakers) ? meeting.speakers : [];
  const prevMe = meeting?.diarized?.meId;
  const ids = new Set(fresh.map(s => s.id));
  const sameSet = prev.length > 0 && prev.length === fresh.length && prev.every(p => ids.has(p.id));
  if (!sameSet) return { speakers: fresh, meId: result?.meId };
  const byId = new Map(prev.map(p => [p.id, p.name]));
  return {
    speakers: fresh.map(s => ({ id: s.id, name: byId.get(s.id) || s.name })),
    meId: prevMe && ids.has(prevMe) ? prevMe : result?.meId,
  };
}

/** Rename one speaker label (returns a new meeting; blank names are ignored). */
export function renameSpeaker(meeting, id, name) {
  const clean = String(name ?? '').trim().slice(0, 30);
  if (!clean || !Array.isArray(meeting?.speakers)) return meeting;
  if (!meeting.speakers.some(sp => sp.id === id)) return meeting;
  return { ...meeting, speakers: meeting.speakers.map(sp => (sp.id === id ? { ...sp, name: clean } : sp)) };
}

/** 나 ↔ 상대 in one tap: swap the two speakers' names (two-speaker meetings only). */
export function swapMeOther(meeting) {
  const sp = meeting?.speakers;
  if (!Array.isArray(sp) || sp.length !== 2) return meeting;
  const [a, b] = sp;
  const meId = meeting.diarized?.meId;
  const nextMe = meId === a.id ? b.id : meId === b.id ? a.id : undefined;
  return {
    ...meeting,
    speakers: [{ ...a, name: b.name }, { ...b, name: a.name }],
    ...(meeting.diarized ? { diarized: { ...meeting.diarized, ...(nextMe ? { meId: nextMe } : {}) } } : {}),
  };
}

/** Display name for a transcript line's speaker label (null when the meeting has none). */
export function speakerName(meeting, id) {
  if (!id || !Array.isArray(meeting?.speakers)) return null;
  return meeting.speakers.find(sp => sp.id === id)?.name || id;
}
