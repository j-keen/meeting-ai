// MOCK — replaced by engine branch.
//
// diarize.js - post-session speaker diarization (shared contract).
// The UI half codes against these exports; the engine branch's real implementation (upload →
// gpt-4o-transcribe-diarize → label alignment → naming) wins on merge. This mock keeps the exact
// signatures and returns a realistic fixture built from the meeting's own transcript so every UI
// state can be exercised without the server. Test hooks (browser only):
//   window.__diarizeMock = { fail: true }        → runDiarization rejects after 'upload'
//   window.__diarizeMock = { audio: true }       → canDiarize pretends a recording exists
//   window.__diarizeMock = { speakers: 3 }       → force the number of speakers
//   window.__diarizeMock = { delayMs: 300 }      → per-step delay

import { hasRecording } from './audio-recorder.js';

const MODEL = 'gpt-4o-transcribe-diarize';
const MIN_SECONDS = 5;

function mockOpts() {
  try { return (typeof window !== 'undefined' && window.__diarizeMock) || {}; } catch { return {}; }
}

function isLecture(meeting) {
  if (!meeting) return false;
  if (meeting.preset === 'learning' || meeting.preset === 'lecture') return true;
  return Array.isArray(meeting.categories) && meeting.categories.includes('교육');
}

function isOneOnOne(meeting) {
  return ['conversation', 'one_on_one', 'oneonone', '1on1'].includes(meeting?.preset);
}

/** "12:34" / "1:02:03" / ms number → seconds. */
function parseDurationSec(meeting) {
  if (Number(meeting?.durationSec) > 0) return Math.round(Number(meeting.durationSec));
  const d = meeting?.duration;
  const min = typeof d === 'string' && d.match(/^(\d+)\s*(분|min)/);
  if (min && Number(min[1]) > 0) return Number(min[1]) * 60;
  if (typeof d === 'number' && Number.isFinite(d)) return d > 100000 ? Math.round(d / 1000) : d;
  if (typeof d === 'string' && /^\d+(:\d+){1,2}$/.test(d.trim())) {
    return d.trim().split(':').map(Number).reduce((acc, n) => acc * 60 + n, 0);
  }
  const lines = meeting?.transcript || [];
  if (lines.length > 1) {
    const first = Number(lines[0].timestamp), last = Number(lines[lines.length - 1].timestamp);
    if (Number.isFinite(first) && Number.isFinite(last)) return Math.max(0, Math.round((last - first) / 1000) + 5);
  }
  return 0;
}

/**
 * @param {any} meeting
 * @returns {Promise<{ ok: boolean, reason?: 'no_audio'|'lecture'|'too_short', durationSec?: number }>}
 */
export async function canDiarize(meeting) {
  if (!meeting?.id) return { ok: false, reason: 'no_audio' };
  if (isLecture(meeting)) return { ok: false, reason: 'lecture' };
  const durationSec = parseDurationSec(meeting);
  let audio = !!mockOpts().audio;
  if (!audio) { try { audio = await hasRecording(meeting.id); } catch { audio = false; } }
  if (!audio) return { ok: false, reason: 'no_audio', durationSec };
  if (durationSec > 0 && durationSec < MIN_SECONDS) return { ok: false, reason: 'too_short', durationSec };
  return { ok: true, durationSec };
}

/**
 * Conservative estimate. Measured: 42 s → 16 s latency; 531 audio-in / 1218 out tokens
 * ($2.50/M in, $10/M out) ≈ $0.014 → ~$0.02/min, padded.
 * @param {number} durationSec
 */
export function estimateDiarize(durationSec) {
  const sec = Math.max(0, Number(durationSec) || 0);
  const seconds = Math.max(10, Math.round(8 + sec * 0.4));
  const usd = Math.max(0.01, Math.round(sec / 60 * 0.025 * 100) / 100);
  return { seconds, usd };
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * @param {any} meeting
 * @param {{ onProgress?: (stage: 'upload'|'transcribe'|'align'|'name', done: number, total: number) => void }} [opts]
 */
export async function runDiarization(meeting, { onProgress } = {}) {
  const o = mockOpts();
  const delay = o.delayMs ?? 400;
  const lines = (meeting?.transcript || []).filter(l => l && l.text);
  if (lines.length === 0) throw new Error('No audio to diarize');
  const chunks = Math.max(1, Math.ceil(lines.length / 12));
  for (let i = 0; i < chunks; i++) { onProgress?.('upload', i + 1, chunks); await sleep(delay / 2); }
  if (o.fail) throw new Error('diarize mock failure');
  for (let i = 0; i < chunks; i++) { onProgress?.('transcribe', i + 1, chunks); await sleep(delay); }
  onProgress?.('align', 1, 1); await sleep(delay / 2);
  onProgress?.('name', 1, 1); await sleep(delay / 2);

  const n = o.speakers || (isOneOnOne(meeting) || lines.length < 6 ? 2 : 3);
  const ids = Array.from({ length: n }, (_, i) => `S${i + 1}`);
  const start = Number(meeting.startTime) || Number(lines[0].timestamp) || 0;
  const segments = lines.map((l, i) => {
    const s = Math.max(0, ((Number(l.timestamp) || start) - start) / 1000);
    return { speaker: ids[i % n], start: s, end: s + 3, text: l.text };
  });
  const speakers = n === 2
    ? [{ id: 'S1', name: '나' }, { id: 'S2', name: '상대' }]
    : ids.map((id, i) => ({ id, name: `화자 ${i + 1}` }));
  return { segments, speakers, meId: n === 2 ? 'S1' : undefined };
}

/**
 * Pure: returns a new meeting with the speaker-labelled transcript.
 * @param {any} meeting
 * @param {{ segments: any[], speakers: any[], meId?: string }} result
 */
export function applyDiarization(meeting, result) {
  const start = Number(meeting.startTime) || Number(meeting.createdAt) || Date.now();
  const stamp = Date.now().toString(36);
  const transcript = (result.segments || []).map((s, i) => ({
    id: `d${stamp}_${i}`,
    text: String(s.text || '').trim(),
    timestamp: start + Math.round((Number(s.start) || 0) * 1000),
    speaker: s.speaker,
  })).filter(l => l.text);
  return {
    ...meeting,
    liveTranscript: meeting.liveTranscript || meeting.transcript || [],
    transcript,
    speakers: (result.speakers || []).map(s => ({ ...s })),
    meSpeakerId: result.meId,
    diarized: { at: Date.now(), model: MODEL },
  };
}

/** Pure: rename one speaker label. */
export function renameSpeaker(meeting, id, name) {
  const clean = String(name || '').trim().slice(0, 30);
  if (!clean) return meeting;
  return { ...meeting, speakers: (meeting.speakers || []).map(s => (s.id === id ? { ...s, name: clean } : s)) };
}

/** Pure: 나 ↔ 상대 (2 speakers). With more speakers, moves "나" to the next speaker. */
export function swapMeOther(meeting) {
  const speakers = (meeting.speakers || []).map(s => ({ ...s }));
  if (speakers.length < 2) return meeting;
  if (speakers.length === 2) {
    const [a, b] = speakers;
    [a.name, b.name] = [b.name, a.name];
    const meId = speakers.find(s => s.name === '나')?.id;
    return { ...meeting, speakers, meSpeakerId: meId };
  }
  const idx = speakers.findIndex(s => s.name === '나');
  if (idx < 0) return meeting;
  const next = (idx + 1) % speakers.length;
  [speakers[idx].name, speakers[next].name] = [speakers[next].name, speakers[idx].name];
  return { ...meeting, speakers, meSpeakerId: speakers[next].id };
}
