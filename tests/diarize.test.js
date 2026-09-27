import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../gemini-api.js', () => ({
  callGeminiGuarded: vi.fn(),
  isAiAvailable: vi.fn(() => true),
}));
vi.mock('../audio-recorder.js', async (importOriginal) => ({
  ...(await importOriginal()),
  initAudioDB: vi.fn(async () => ({})),
  getRecordingParts: vi.fn(async () => []),
  getRecordingInfo: vi.fn(async () => null),
}));

import { callGeminiGuarded, isAiAvailable } from '../gemini-api.js';
import { getRecordingParts, getRecordingInfo, groupChunksIntoRuns } from '../audio-recorder.js';
import { parseWebm, parseFragmentedMp4, splitEncodedAudio, encodeWav, silenceCutPoints } from '../audio-split.js';
import {
  canDiarize, estimateDiarize, runDiarization, applyDiarization, renameSpeaker, swapMeOther,
  assembleSegments, renumberSpeakers, longestRuns, buildNamingPrompt, configureDiarize, speakerName, DIARIZE_MODEL,
  foldExtraSpeakers, pitchFrames, recordedRanges,
} from '../diarize.js';
import { buildUpstreamForm, slimSegments } from '../api/diarize.js';

// ---------- synthetic containers ----------
const u8 = (...parts) => {
  const arrs = parts.map(p => (p instanceof Uint8Array ? p : new Uint8Array(p)));
  const out = new Uint8Array(arrs.reduce((n, a) => n + a.length, 0));
  let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
};
const idBytes = (id) => { const b = []; let v = id; while (v > 0) { b.unshift(v & 0xff); v = Math.floor(v / 256); } return b; };
const size8 = (n) => { const b = [0x01]; for (let i = 6; i >= 0; i--) b.push(Math.floor(n / 2 ** (8 * i)) & 0xff); return b; };
const el = (id, data) => u8(idBytes(id), size8(data.length), data);
const UNKNOWN = [0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff];
function webm(clusterCount, blockBytes = 1000, stepMs = 10000, t0 = 0) {
  const ebml = el(0x1A45DFA3, el(0x4282, u8([...'webm'].map(c => c.charCodeAt(0)))));
  const info = el(0x1549A966, el(0x2AD7B1, u8([0x0F, 0x42, 0x40])));
  const tracks = el(0x1654AE6B, u8([0xAE, 0x80]));
  const clusters = [];
  for (let i = 0; i < clusterCount; i++) {
    const tc = t0 + i * stepMs;
    clusters.push(u8(idBytes(0x1F43B675), UNKNOWN, el(0xE7, u8([(tc >> 16) & 0xff, (tc >> 8) & 0xff, tc & 0xff])), el(0xA3, new Uint8Array(blockBytes).fill(i + 1))));
  }
  return u8(ebml, idBytes(0x18538067), UNKNOWN, info, tracks, ...clusters);
}
const box = (type, data) => { const len = 8 + data.length; return u8([len >>> 24, (len >> 16) & 0xff, (len >> 8) & 0xff, len & 0xff], [...type].map(c => c.charCodeAt(0)), data); };
function fmp4(fragments, bytes = 800, timescale = 48000, step = 48000 * 5) {
  const mdhd = box('mdhd', u8([0, 0, 0, 0], new Uint8Array(8), [(timescale >>> 24) & 0xff, (timescale >> 16) & 0xff, (timescale >> 8) & 0xff, timescale & 0xff], new Uint8Array(8)));
  const moov = box('moov', box('trak', box('mdia', mdhd)));
  const frags = [];
  for (let i = 0; i < fragments; i++) {
    const t = i * step;
    const tfdt = box('tfdt', u8([1, 0, 0, 0], [0, 0, 0, 0, (t >>> 24) & 0xff, (t >> 16) & 0xff, (t >> 8) & 0xff, t & 0xff]));
    frags.push(box('moof', box('traf', tfdt)), box('mdat', new Uint8Array(bytes)));
  }
  return u8(box('ftyp', u8([...'iso5'].map(c => c.charCodeAt(0)))), moov, ...frags);
}

describe('audio-split', () => {
  it('parses a MediaRecorder-style WebM (unknown-size segment and clusters)', () => {
    const p = parseWebm(webm(4));
    expect(p.clusters).toHaveLength(4);
    expect(p.clusters.map(c => c.timeSec)).toEqual([0, 10, 20, 30]);
  });

  it('splits WebM at cluster boundaries into standalone pieces under the limit', () => {
    const bytes = webm(7, 1000);
    const pieces = splitEncodedAudio(bytes, 2600);
    expect(pieces.length).toBeGreaterThanOrEqual(3);
    for (const piece of pieces) {
      expect(piece.bytes.length).toBeLessThanOrEqual(2600);
      const again = parseWebm(piece.bytes); // each piece has its own header
      expect(again).not.toBeNull();
      expect(again.clusters.length).toBeGreaterThan(0);
    }
    expect(pieces.map(p => p.startSec)).toEqual([0, 20, 40, 60]);
    expect(pieces.reduce((n, p) => n + parseWebm(p.bytes).clusters.length, 0)).toBe(7);
  });

  it('caps piece duration and overlaps pieces by a cluster, splitting the overlap for dedupe', () => {
    const pieces = splitEncodedAudio(webm(12, 100), 1e6, { maxSec: 40, overlapSec: 8 });
    expect(pieces.map(p => p.startSec)).toEqual([0, 30, 60, 90]);
    // piece 0 = clusters 0..3 (0–40 s), piece 1 starts one cluster back (30 s)
    expect(parseWebm(pieces[0].bytes).clusters).toHaveLength(4);
    expect(pieces[0].keepFromSec).toBe(-Infinity);
    expect(pieces[0].keepUntilSec).toBe(35);
    expect(pieces[1].keepFromSec).toBe(35);
    expect(pieces[3].keepUntilSec).toBe(Infinity);
    // every time is owned by exactly one piece
    for (let t = 0; t < 120; t += 0.5) {
      expect(pieces.filter(p => t >= p.keepFromSec && t < p.keepUntilSec)).toHaveLength(1);
    }
  });

  it('normalizes piece times when the first cluster does not start at 0', () => {
    const pieces = splitEncodedAudio(webm(4, 1000, 10000, 500), 2600);
    expect(pieces[0].startSec).toBe(0);
    expect(pieces[1].startSec).toBe(20);
  });

  it('returns the file as-is when it already fits', () => {
    const bytes = webm(2);
    const pieces = splitEncodedAudio(bytes, 1e6);
    expect(pieces).toHaveLength(1);
    expect(pieces[0].bytes).toBe(bytes);
  });

  it('splits fragmented MP4 (Safari) at moof boundaries', () => {
    const bytes = fmp4(6);
    expect(parseFragmentedMp4(bytes).fragments.map(f => f.timeSec)).toEqual([0, 5, 10, 15, 20, 25]);
    const pieces = splitEncodedAudio(bytes, 2000);
    expect(pieces.length).toBeGreaterThan(1);
    for (const piece of pieces) {
      expect(piece.bytes.length).toBeLessThanOrEqual(2000);
      expect(parseFragmentedMp4(piece.bytes)).not.toBeNull();
    }
  });

  it('gives up (null) on unknown containers so the caller can decode instead', () => {
    expect(splitEncodedAudio(new Uint8Array(5000).fill(7), 1000)).toBeNull();
  });

  it('encodes 16-bit mono WAV', () => {
    const wav = encodeWav(new Float32Array([0, 1, -1, 0.5]), 16000);
    expect(wav.length).toBe(44 + 8);
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF');
    const v = new DataView(wav.buffer);
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getInt16(46, true)).toBe(32767);
    expect(v.getInt16(48, true)).toBe(-32768);
  });

  it('cuts PCM at the quietest window near each limit', () => {
    const rate = 1000;
    const s = new Float32Array(rate * 25).fill(0.5);
    s.fill(0, 9000, 9300); // quiet spot inside the last 20 % of the first 10 s window
    const cuts = silenceCutPoints(s, rate, rate * 10);
    expect(cuts[0]).toBe(0);
    expect(cuts[1]).toBeGreaterThanOrEqual(9000);
    expect(cuts[1]).toBeLessThanOrEqual(9300);
    for (let i = 1; i < cuts.length; i++) expect(cuts[i] - cuts[i - 1]).toBeLessThanOrEqual(rate * 10);
  });
});

describe('api/diarize form handling', () => {
  const file = () => new Blob([new Uint8Array(10)], { type: 'audio/webm' });
  it('pins the model and forwards known speakers', () => {
    const f = new FormData();
    f.append('file', file(), 'a.webm');
    f.append('language', 'ko');
    f.append('known_speaker_names[]', 'S1');
    f.append('known_speaker_references[]', 'data:audio/wav;base64,AAAA');
    f.append('model', 'whisper-1'); // ignored
    const r = buildUpstreamForm(f);
    expect(r.ok).toBe(true);
    expect(r.upstream.get('model')).toBe('gpt-4o-transcribe-diarize');
    expect(r.upstream.get('response_format')).toBe('diarized_json');
    expect(r.upstream.get('chunking_strategy')).toBe('auto');
    expect(r.upstream.getAll('known_speaker_names[]')).toEqual(['S1']);
  });
  it('rejects bad input', () => {
    const noFile = new FormData();
    expect(buildUpstreamForm(noFile).ok).toBe(false);
    const f = new FormData();
    f.append('file', file(), 'a.webm');
    f.append('known_speaker_names[]', 'S1');
    expect(buildUpstreamForm(f).ok).toBe(false); // names without references
    const g = new FormData();
    g.append('file', file(), 'a.webm');
    g.append('known_speaker_names[]', 'S1');
    g.append('known_speaker_references[]', 'https://evil.example/x.wav');
    expect(buildUpstreamForm(g).ok).toBe(false);
  });
  it('slims OpenAI segments', () => {
    expect(slimSegments({ segments: [{ type: 'x', id: 'seg_0', speaker: 'A', start: 0, end: 1.5, text: ' 안녕 ' }, { speaker: 'B', start: 2, end: 3, text: '  ' }] }))
      .toEqual([{ speaker: 'A', start: 0, end: 1.5, text: '안녕' }]);
  });
});

describe('audio-recorder runs', () => {
  it('groups stored chunks into ordered runs with wall-clock times', () => {
    const runs = groupChunksIntoRuns([
      { runId: 200, runStartedAt: 200, chunkIndex: 1, blob: new Blob(['b']), timestamp: 20200, mimeType: 'audio/webm' },
      { runId: 100, runStartedAt: 100, chunkIndex: 0, blob: new Blob(['a']), timestamp: 10100, mimeType: 'audio/webm' },
      { runId: 200, runStartedAt: 200, chunkIndex: 0, blob: new Blob(['c']), timestamp: 10200, mimeType: 'audio/webm' },
    ]);
    expect(runs).toHaveLength(2);
    expect(runs[0].startedAt).toBe(100);
    expect(runs[1].startedAt).toBe(200);
    expect(runs[1].endedAt).toBe(20200);
    expect(runs[1].size).toBe(2);
  });
});

describe('diarize: pure helpers', () => {
  it('estimates cost conservatively (~$0.027/min) and wait time', () => {
    const e = estimateDiarize(600);
    expect(e.usd).toBeCloseTo(0.27, 3);
    // 250 s measured end-to-end at 48–62 s
    const s = estimateDiarize(252).seconds;
    expect(s).toBeGreaterThanOrEqual(40);
    expect(s).toBeLessThanOrEqual(75);
    expect(e.seconds).toBeGreaterThan(10);
    expect(estimateDiarize(3600).seconds).toBeGreaterThan(e.seconds);
    expect(estimateDiarize(0).usd).toBe(0);
  });

  it('merges fragments and folds stray one-off labels into the neighbour', () => {
    const segs = [
      { speaker: 'A', start: 0, end: 0.4, text: '안녕하세요?' },
      { speaker: 'A', start: 1, end: 3, text: '오늘 감사합니다.' },
      { speaker: 'C', start: 3.1, end: 3.3, text: '음' },
      { speaker: 'B', start: 7, end: 9, text: '네, 봤습니다.' },
      { speaker: 'B', start: 9.2, end: 12, text: '좋네요.' },
      { speaker: 'A', start: 13, end: 20, text: '그럼 진행하죠.' },
    ];
    const out = assembleSegments(segs);
    expect(out.map(s => s.speaker)).toEqual(['A', 'B', 'A']);
    expect(out[0].text).toBe('안녕하세요? 오늘 감사합니다. 음');
    expect(out[1]).toMatchObject({ start: 7, end: 12, text: '네, 봤습니다. 좋네요.' });
  });

  it('1:1: folds an invented third label into the closest voice', () => {
    const segs = [
      { speaker: 'S1', start: 0, end: 10 }, { speaker: 'S2', start: 10, end: 20 },
      { speaker: 'S3', start: 20, end: 25 }, { speaker: 'S2', start: 25, end: 30 }, { speaker: 'S1', start: 30, end: 40 },
    ];
    const voices = { S1: { db: -18, f0: 160 }, S2: { db: -21, f0: 98 }, S3: { db: -17.5, f0: 152 } };
    expect(foldExtraSpeakers(segs, voices).map(s => s.speaker)).toEqual(['S1', 'S2', 'S1', 'S2', 'S1']);
    // no acoustic evidence: the voice that isn't the previous speaker
    expect(foldExtraSpeakers(segs, {}).map(s => s.speaker)).toEqual(['S1', 'S2', 'S1', 'S2', 'S1']);
    const two = segs.filter(s => s.speaker !== 'S3');
    expect(foldExtraSpeakers(two, voices)).toBe(two);
  });

  it('estimates pitch of a voiced tone', () => {
    const rate = 16000;
    const s = new Float32Array(rate);
    for (let i = 0; i < s.length; i++) s[i] = 0.3 * Math.sin(2 * Math.PI * 150 * i / rate);
    const f = pitchFrames(s, rate, 0, rate, 10);
    expect(f.length).toBeGreaterThan(5);
    for (const x of f) expect(Math.abs(x - 150)).toBeLessThan(5);
    expect(pitchFrames(new Float32Array(rate), rate, 0, rate)).toEqual([]); // silence
  });

  it('renumbers labels by first appearance', () => {
    const { segments } = renumberSpeakers([{ speaker: 'S3' }, { speaker: 'S1' }, { speaker: 'S3' }]);
    expect(segments.map(s => s.speaker)).toEqual(['S1', 'S2', 'S1']);
  });

  it('finds each speaker’s longest uninterrupted stretch', () => {
    const runs = longestRuns([
      { speaker: 'A', start: 0, end: 1 }, { speaker: 'A', start: 1.3, end: 4 },
      { speaker: 'B', start: 5, end: 6 }, { speaker: 'A', start: 7, end: 8 },
    ]);
    expect(runs.get('A')).toEqual({ start: 0, end: 4 });
    expect(runs.get('B')).toEqual({ start: 5, end: 6 });
  });

  const meeting = () => ({
    id: 'm1', startTime: 1_000_000, preset: 'conversation', title: 't',
    transcript: [
      { id: 'l1', text: 'live one', timestamp: 1_000_500 },
      { id: 'l2', text: 'live two', timestamp: 1_006_000, bookmarked: true },
    ],
  });
  const result = {
    segments: [{ speaker: 'S1', start: 0, end: 3, text: 'hello' }, { speaker: 'S2', start: 4, end: 6, text: 'hi' }],
    speakers: [{ id: 'S1', name: '나' }, { id: 'S2', name: '상대' }],
    meId: 'S1',
  };

  it('applyDiarization keeps the live transcript once and labels lines', () => {
    const m = applyDiarization(meeting(), result);
    expect(m.liveTranscript.map(l => l.id)).toEqual(['l1', 'l2']);
    expect(m.transcript).toHaveLength(2);
    expect(m.transcript[0]).toMatchObject({ text: 'hello', timestamp: 1_000_000, speaker: 'S1' });
    expect(m.transcript[1]).toMatchObject({ timestamp: 1_004_000, speaker: 'S2', bookmarked: true });
    expect(m.speakers).toEqual(result.speakers);
    expect(m.diarized).toMatchObject({ model: DIARIZE_MODEL, meId: 'S1' });
    // Re-run: the original live transcript stays.
    const again = applyDiarization(m, { ...result, segments: [{ speaker: 'S1', start: 0, end: 1, text: 'x' }] });
    expect(again.liveTranscript.map(l => l.id)).toEqual(['l1', 'l2']);
    expect(again.transcript.map(l => l.text)).toEqual(['x']);
    expect(meeting().liveTranscript).toBeUndefined(); // pure
  });

  it('a re-run keeps the names and 나 the user set (never flips 나/상대)', () => {
    const first = applyDiarization(meeting(), result);
    const renamed = renameSpeaker(swapMeOther(first), 'S1', '김팀장'); // S1 is now 상대 → renamed 김팀장, S2 is 나
    // The AI naming of the re-run guesses the other way round…
    const again = applyDiarization(renamed, { ...result, speakers: [{ id: 'S1', name: '나' }, { id: 'S2', name: '상대' }], meId: 'S1' });
    expect(again.speakers).toEqual([{ id: 'S1', name: '김팀장' }, { id: 'S2', name: '나' }]);
    expect(again.diarized.meId).toBe('S2');
    // A different speaker set (new voice) takes the fresh names.
    const three = applyDiarization(renamed, { ...result, speakers: [...result.speakers, { id: 'S3', name: '화자 3' }] });
    expect(three.speakers.map(s => s.name)).toEqual(['나', '상대', '화자 3']);
  });

  it('applyDiarization keeps live lines the recording does not cover (이어서 녹음 without a new run)', () => {
    const cov = [{ start: 1_000_000, end: 1_007_000 }];
    const m = applyDiarization(meeting(), { ...result, coverage: cov });
    expect(m.transcript).toHaveLength(2);
    // Resume adds a live line 196 s in; the recording still ends at +7 s.
    const resumed = { ...m, transcript: [...m.transcript, { id: 'l3', text: 'later', timestamp: 1_196_000 }] };
    const again = applyDiarization(resumed, { ...result, coverage: cov });
    expect(again.transcript.map(l => l.text)).toEqual(['hello', 'hi', 'later']);
    expect(again.transcript[2].speaker).toBeUndefined();
    expect(again.liveTranscript.map(l => l.id)).toEqual(['l1', 'l2', 'l3']);
    // A third run doesn't duplicate the kept line.
    const third = applyDiarization(again, { ...result, coverage: cov });
    expect(third.liveTranscript.map(l => l.id)).toEqual(['l1', 'l2', 'l3']);
    expect(third.transcript.map(l => l.text)).toEqual(['hello', 'hi', 'later']);
    // Once a new run covers it, the diarized segment replaces it.
    const cov2 = [...cov, { start: 1_190_000, end: 1_200_000 }];
    const fourth = applyDiarization(third, { ...result, segments: [...result.segments, { speaker: 'S2', start: 191, end: 195, text: 'later!' }], coverage: cov2 });
    expect(fourth.transcript.map(l => l.text)).toEqual(['hello', 'hi', 'later!']);
    expect(recordedRanges([{ startedAt: 5, endedAt: 0 }], 5, 10)).toEqual([]);
    expect(recordedRanges([{ startedAt: 5, endedAt: 9 }], 1, 10)).toEqual([{ start: 5, end: 9 }]);
  });

  it('swapMeOther swaps names and the owner; renameSpeaker renames one label', () => {
    const m = applyDiarization(meeting(), result);
    const s = swapMeOther(m);
    expect(s.speakers).toEqual([{ id: 'S1', name: '상대' }, { id: 'S2', name: '나' }]);
    expect(s.diarized.meId).toBe('S2');
    expect(m.speakers[0].name).toBe('나'); // pure
    const r = renameSpeaker(m, 'S2', '  김팀장 ');
    expect(speakerName(r, 'S2')).toBe('김팀장');
    expect(renameSpeaker(m, 'S2', '   ')).toBe(m);
    expect(renameSpeaker(m, 'S9', 'x')).toBe(m);
    const three = { speakers: [{ id: 'S1', name: 'a' }, { id: 'S2', name: 'b' }, { id: 'S3', name: 'c' }] };
    expect(swapMeOther(three)).toBe(three);
  });

  it('naming prompt carries samples, loudness and participants', () => {
    const p = buildNamingPrompt({
      meeting: { preset: 'conversation', participants: [{ name: '김민수' }] },
      segments: [{ speaker: 'S1', start: 0, end: 2, text: '민수 씨 안녕하세요' }, { speaker: 'S2', start: 2, end: 4, text: '네 안녕하세요' }],
      ids: ['S1', 'S2'], loudness: { S1: -20, S2: -30 }, lang: 'ko',
    });
    expect(p).toContain('1:1 conversation');
    expect(p).toContain('김민수');
    expect(p).toContain('-20.0 dBFS');
    expect(p).toContain('"S2": "<name or null>"');
  });
});

describe('canDiarize', () => {
  it('reports lecture / no_audio / too_short / ok', async () => {
    expect(await canDiarize({ id: 'x', preset: 'learning' })).toEqual({ ok: false, reason: 'lecture' });
    getRecordingInfo.mockResolvedValueOnce(null);
    expect(await canDiarize({ id: 'x', preset: 'conversation' })).toEqual({ ok: false, reason: 'no_audio' });
    getRecordingInfo.mockResolvedValueOnce({ size: 10, durationSec: 2, parts: 1 });
    expect(await canDiarize({ id: 'x', preset: 'minutes' })).toMatchObject({ ok: false, reason: 'too_short' });
    getRecordingInfo.mockResolvedValueOnce({ size: 10, durationSec: 0, parts: 1 });
    expect(await canDiarize({ id: 'x', preset: 'minutes', duration: '00:02:05' })).toEqual({ ok: true, durationSec: 125 });
  });
});

describe('runDiarization (mocked server)', () => {
  let requests;
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    requests = [];
    configureDiarize({ maxUploadBytes: 2600, retries: 0, concurrency: 2 });
    getRecordingParts.mockResolvedValue([{ blob: new Blob([webm(7, 1000)], { type: 'audio/webm;codecs=opus' }), mimeType: 'audio/webm;codecs=opus', startedAt: 1_000_000, endedAt: 1_070_000, size: 7300 }]);
    // Fake decoder: 25 s of constant tone, louder in the first half.
    globalThis.OfflineAudioContext = class {
      constructor(ch, len, rate) { this.rate = rate; }
      async decodeAudioData() {
        const rate = this.rate; const data = new Float32Array(rate * 20);
        data.fill(0.5, 0, rate * 3); data.fill(0.05, rate * 3);
        return { numberOfChannels: 1, sampleRate: rate, length: data.length, getChannelData: () => data };
      }
    };
    globalThis.fetch = vi.fn(async (url, init) => {
      const fd = init.body;
      const names = fd.getAll('known_speaker_names[]');
      requests.push({ url, names, refs: fd.getAll('known_speaker_references[]'), file: fd.get('file') });
      const [a, b] = names.length >= 2 ? names : ['A', 'B'];
      return new Response(JSON.stringify({
        segments: [
          { speaker: a, start: 0, end: 3, text: `piece ${requests.length} first` },
          { speaker: b, start: 4, end: 9, text: `piece ${requests.length} second` },
        ],
        duration: 20,
        usage: { input_tokens: 200, output_tokens: 580 },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    callGeminiGuarded.mockResolvedValue({ candidates: [{ content: { parts: [{ text: '{"me":"S2","names":{"S1":null,"S2":null}}' }] } }] });
    isAiAvailable.mockReturnValue(true);
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    delete globalThis.OfflineAudioContext;
    configureDiarize({ maxUploadBytes: 3_000_000, retries: 2, concurrency: 3 });
  });

  it('uploads ≥3 pieces, keeps labels stable with reference clips, names 나/상대', async () => {
    // Equal loudness: the AI's guess (S2) decides who is 나.
    globalThis.OfflineAudioContext = class {
      constructor(ch, len, rate) { this.rate = rate; }
      async decodeAudioData() {
        const data = new Float32Array(this.rate * 20).fill(0.2);
        return { numberOfChannels: 1, sampleRate: this.rate, length: data.length, getChannelData: () => data };
      }
    };
    const stages = [];
    const res = await runDiarization({ id: 'm1', startTime: 1_000_000, preset: 'conversation' }, { onProgress: (s, d, t) => stages.push(`${s}:${d}/${t}`) });
    expect(requests.length).toBeGreaterThanOrEqual(3);
    expect(requests[0].names).toEqual([]);
    for (const r of requests.slice(1)) {
      expect(r.names).toEqual(['S1', 'S2']);
      expect(r.refs.every(x => x.startsWith('data:audio/wav;base64,'))).toBe(true);
    }
    expect(new Set(res.segments.map(s => s.speaker))).toEqual(new Set(['S1', 'S2']));
    // Times land on the meeting timeline: piece k starts at 20·k s.
    expect(res.segments.some(s => s.start >= 20)).toBe(true);
    expect(res.speakers).toEqual([{ id: 'S1', name: 'Other' }, { id: 'S2', name: 'Me' }]);
    expect(res.meId).toBe('S2');
    expect(res.stats.usage.input).toBe(200 * requests.length);
    expect(stages[0]).toBe('upload:0/1');
    expect(stages).toContain(`transcribe:${requests.length}/${requests.length}`);
    expect(stages.at(-1)).toBe('name:1/1');
  });

  it('falls back to the louder voice as 나 when AI naming fails', async () => {
    callGeminiGuarded.mockRejectedValue(new Error('down'));
    const res = await runDiarization({ id: 'm1', startTime: 1_000_000, preset: 'conversation' });
    expect(res.meId).toBe('S1'); // S1 speaks during the loud first 3 s of the fake decode
    expect(res.speakers.find(s => s.id === 'S1').name).toBe('Me');
  });

  it('a clearly louder voice (≥ 6 dB) wins over the AI guess for 나', async () => {
    // fake decode: first 3 s at 0.5 (≈ -6 dBFS, S1), rest at 0.05 (≈ -26 dBFS, S2); AI says S2
    const res = await runDiarization({ id: 'm1', startTime: 1_000_000, preset: 'conversation' });
    expect(res.meId).toBe('S1');
  });

  it('labels >2 speakers 화자 N unless a name is inferred', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({
      segments: [
        { speaker: 'A', start: 0, end: 3, text: 'a' }, { speaker: 'B', start: 4, end: 7, text: 'b' },
        { speaker: 'C', start: 8, end: 12, text: 'c' }, { speaker: 'A', start: 13, end: 16, text: 'a2' },
        { speaker: 'B', start: 16.5, end: 19, text: 'b2' }, { speaker: 'C', start: 19.5, end: 20, text: 'c2' },
      ], duration: 20,
    }), { status: 200 }));
    getRecordingParts.mockResolvedValue([{ blob: new Blob([webm(2, 500)]), mimeType: 'audio/webm', startedAt: 1_000_000, endedAt: 1_020_000, size: 1100 }]);
    callGeminiGuarded.mockResolvedValue({ candidates: [{ content: { parts: [{ text: '{"me":"S1","names":{"S1":null,"S2":"민수","S3":"null"}}' }] } }] });
    const res = await runDiarization({ id: 'm1', startTime: 1_000_000, preset: 'minutes' });
    expect(res.speakers).toEqual([{ id: 'S1', name: 'Speaker 1' }, { id: 'S2', name: '민수' }, { id: 'S3', name: 'Speaker 3' }]);
  });

  it('fails with a coded error when there is no recording', async () => {
    getRecordingParts.mockResolvedValue([]);
    await expect(runDiarization({ id: 'm1' })).rejects.toMatchObject({ code: 'no_audio' });
  });

  it('surfaces server failures (caller falls back to the live transcript)', async () => {
    globalThis.fetch = vi.fn(async () => new Response(JSON.stringify({ error: 'boom' }), { status: 500 }));
    await expect(runDiarization({ id: 'm1', startTime: 1_000_000 })).rejects.toMatchObject({ code: 'server' });
  });
});
