// @ts-check
// audio-split.js - Cut a recorded audio file into standalone pieces under a byte limit,
// without re-encoding. Used by diarize.js to upload long recordings in ≤ ~3 MB requests
// (the Vercel function body limit is ~4.5 MB).
//
// WebM (Chrome/Android/Firefox MediaRecorder): header (EBML + Segment + Info + Tracks) is
//   copied in front of each run of whole Clusters; the Segment is rewritten with unknown
//   size and SeekHead/Cues are dropped (their byte offsets no longer hold).
// MP4 (Safari MediaRecorder, fragmented): ftyp + moov copied in front of each run of whole
//   moof+mdat fragments.
// Each piece carries startSec (its first cluster/fragment time) so segment times from the
// transcription can be shifted back onto the recording's timeline.
// Returns null when the container can't be parsed; the caller then falls back to
// decode + WAV (see diarize.js).

const EBML_ID = 0x1A45DFA3;
const SEGMENT_ID = 0x18538067;
const CLUSTER_ID = 0x1F43B675;
const INFO_ID = 0x1549A966;
const SEEKHEAD_ID = 0x114D9B74;
const CUES_ID = 0x1C53BB6B;
const TIMECODE_SCALE_ID = 0x2AD7B1;
const CLUSTER_TIMECODE_ID = 0xE7;

/** Read an EBML element id (marker bits kept). */
function readId(b, pos) {
  const first = b[pos];
  if (first === undefined) return null;
  let len = 1;
  if (first & 0x80) len = 1; else if (first & 0x40) len = 2; else if (first & 0x20) len = 3; else if (first & 0x10) len = 4; else return null;
  if (pos + len > b.length) return null;
  let id = 0;
  for (let i = 0; i < len; i++) id = id * 256 + b[pos + i];
  return { id, len };
}

/** Read an EBML size vint. size = -1 for "unknown". */
function readSize(b, pos) {
  const first = b[pos];
  if (first === undefined) return null;
  let len = 1;
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
  if (len > 8 || pos + len > b.length) return null;
  let value = first & (0xFF >> len);
  let allOnes = value === (0xFF >> len);
  for (let i = 1; i < len; i++) {
    const byte = b[pos + i];
    value = value * 256 + byte;
    if (byte !== 0xFF) allOnes = false;
  }
  return { size: allOnes ? -1 : value, len };
}

function readUint(b, pos, len) {
  let v = 0;
  for (let i = 0; i < len; i++) v = v * 256 + b[pos + i];
  return v;
}

function concat(parts) {
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/**
 * Parse a MediaRecorder WebM into { header, clusters: [{ start, end, timeSec }] }.
 * @param {Uint8Array} b
 */
export function parseWebm(b) {
  let pos = 0;
  const ebml = readId(b, pos);
  if (!ebml || ebml.id !== EBML_ID) return null;
  const ebmlSize = readSize(b, pos + ebml.len);
  if (!ebmlSize || ebmlSize.size < 0) return null;
  const ebmlEnd = pos + ebml.len + ebmlSize.len + ebmlSize.size;
  const ebmlHeader = b.subarray(0, ebmlEnd);
  pos = ebmlEnd;

  const seg = readId(b, pos);
  if (!seg || seg.id !== SEGMENT_ID) return null;
  const segSize = readSize(b, pos + seg.len);
  if (!segSize) return null;
  pos += seg.len + segSize.len;
  const segEnd = segSize.size < 0 ? b.length : Math.min(b.length, pos + segSize.size);

  const pre = [];            // Info, Tracks, ... (raw)
  const clusters = [];
  let timecodeScale = 1000000; // ns per tick (default 1 ms)
  let cur = null;
  while (pos < segEnd) {
    const el = readId(b, pos);
    if (!el) break;
    const sz = readSize(b, pos + el.len);
    if (!sz) break;
    const dataStart = pos + el.len + sz.len;
    if (el.id === CLUSTER_ID) {
      if (cur) { cur.end = pos; clusters.push(cur); }
      cur = { start: pos, end: -1, timeSec: 0 };
      if (sz.size >= 0) {
        // Known-size cluster: read its timecode, then jump past it.
        cur.timeSec = clusterTime(b, dataStart, Math.min(segEnd, dataStart + sz.size), timecodeScale);
        pos = Math.min(segEnd, dataStart + sz.size);
        cur.end = pos; clusters.push(cur); cur = null;
        continue;
      }
      // Unknown-size cluster (live MediaRecorder output): descend into its children.
      cur.timeSec = clusterTime(b, dataStart, segEnd, timecodeScale);
      pos = dataStart;
      continue;
    }
    if (sz.size < 0) break; // only clusters may have unknown size
    const end = dataStart + sz.size;
    if (end > b.length) { break; } // truncated tail (recording cut off): drop it
    if (cur) {
      // Child of the current unknown-size cluster (SimpleBlock, BlockGroup, Timecode...)
      // unless it is a top-level element that ends the cluster.
      if (el.id === CUES_ID || el.id === SEEKHEAD_ID || el.id === INFO_ID) { cur.end = pos; clusters.push(cur); cur = null; }
      else { pos = end; continue; }
    }
    if (el.id === INFO_ID) {
      const ts = findChild(b, dataStart, end, TIMECODE_SCALE_ID);
      if (ts) timecodeScale = readUint(b, ts.dataStart, ts.size) || timecodeScale;
    }
    if (!clusters.length && el.id !== SEEKHEAD_ID && el.id !== CUES_ID) pre.push(b.subarray(pos, end));
    pos = end;
  }
  if (cur) { cur.end = Math.min(pos, b.length); clusters.push(cur); }
  if (!clusters.length) return null;
  const segHeader = new Uint8Array([0x18, 0x53, 0x80, 0x67, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF]);
  return { header: concat([ebmlHeader, segHeader, ...pre]), clusters };
}

function findChild(b, start, end, id) {
  let pos = start;
  while (pos < end) {
    const el = readId(b, pos);
    if (!el) return null;
    const sz = readSize(b, pos + el.len);
    if (!sz || sz.size < 0) return null;
    const dataStart = pos + el.len + sz.len;
    if (el.id === id) return { dataStart, size: sz.size };
    pos = dataStart + sz.size;
  }
  return null;
}

function clusterTime(b, start, end, timecodeScale) {
  const tc = findChild(b, start, Math.min(end, start + 64), CLUSTER_TIMECODE_ID);
  if (!tc) return 0;
  return readUint(b, tc.dataStart, tc.size) * timecodeScale / 1e9;
}

/**
 * Group consecutive units (clusters/fragments) into pieces of at most maxBytes (header
 * included) and, when given, about maxSec of audio. With overlapSec each piece repeats the
 * previous piece's last units (≥ overlapSec of audio) so an utterance cut at a boundary is
 * heard whole once; keepFromSec/keepUntilSec split each overlap down the middle for dedupe.
 */
function group(b, header, units, maxBytes, { maxSec = Infinity, overlapSec = 0 } = {}) {
  if (!units.length) return [];
  const step = units.length > 1 ? Math.max(0.001, (units[units.length - 1].timeSec - units[0].timeSec) / (units.length - 1)) : 10;
  const endOf = (i) => (units[i + 1] ? units[i + 1].timeSec : units[i].timeSec + step);
  const bytesOf = (i) => units[i].end - units[i].start;
  const ranges = [];
  let from = 0;
  while (from < units.length) {
    let to = from;
    let size = header.length + bytesOf(from);
    while (to + 1 < units.length && size + bytesOf(to + 1) <= maxBytes && endOf(to + 1) - units[from].timeSec <= maxSec) {
      to++; size += bytesOf(to);
    }
    ranges.push([from, to]);
    if (to + 1 >= units.length) break;
    // The next piece starts ≥ overlapSec back, but always moves forward.
    let next = to + 1;
    if (overlapSec > 0) {
      while (next - 1 > from && endOf(to) - units[next - 1].timeSec <= overlapSec + 0.001) next--;
      if (next === to + 1 && to > from) next = to; // at least one unit of overlap
    }
    from = next;
  }
  return ranges.map(([f, l], k) => {
    const prev = ranges[k - 1];
    const next = ranges[k + 1];
    const keepFromSec = prev ? (units[f].timeSec + endOf(prev[1])) / 2 : -Infinity;
    const keepUntilSec = next ? (units[next[0]].timeSec + endOf(l)) / 2 : Infinity;
    const run = units.slice(f, l + 1);
    return { bytes: concat([header, ...run.map(u => b.subarray(u.start, u.end))]), startSec: units[f].timeSec, keepFromSec, keepUntilSec };
  });
}

// ===== MP4 (fragmented) =====

function box(b, pos) {
  if (pos + 8 > b.length) return null;
  let size = readUint(b, pos, 4);
  const type = String.fromCharCode(b[pos + 4], b[pos + 5], b[pos + 6], b[pos + 7]);
  let hdr = 8;
  if (size === 1) { if (pos + 16 > b.length) return null; size = readUint(b, pos + 8, 8); hdr = 16; }
  else if (size === 0) size = b.length - pos;
  if (size < hdr) return null;
  return { type, size, hdr, start: pos, end: Math.min(b.length, pos + size) };
}

/** Parse a fragmented MP4 into { header, fragments } (null for a non-fragmented file). */
export function parseFragmentedMp4(b) {
  let pos = 0;
  const top = [];
  while (pos < b.length) {
    const bx = box(b, pos);
    if (!bx) break;
    top.push(bx);
    pos = bx.end;
  }
  const moov = top.find(x => x.type === 'moov');
  if (!moov || !top.some(x => x.type === 'moof')) return null;
  const timescale = mdhdTimescale(b, moov) || 1000;
  const header = concat(top.filter(x => x.type === 'ftyp' || x.type === 'moov').map(x => b.subarray(x.start, x.end)));
  const fragments = [];
  for (let i = 0; i < top.length; i++) {
    if (top[i].type !== 'moof') continue;
    const moof = top[i];
    let end = moof.end;
    if (top[i + 1]?.type === 'mdat') end = top[i + 1].end;
    fragments.push({ start: moof.start, end, timeSec: tfdtTime(b, moof) / timescale });
  }
  return { header, fragments };
}

function childBoxes(b, parent) {
  const out = [];
  let pos = parent.start + parent.hdr;
  while (pos < parent.end) {
    const bx = box(b, pos);
    if (!bx) break;
    out.push(bx);
    pos = bx.end;
  }
  return out;
}

function mdhdTimescale(b, moov) {
  for (const trak of childBoxes(b, moov).filter(x => x.type === 'trak')) {
    const mdia = childBoxes(b, trak).find(x => x.type === 'mdia');
    const mdhd = mdia && childBoxes(b, mdia).find(x => x.type === 'mdhd');
    if (!mdhd) continue;
    const v = b[mdhd.start + mdhd.hdr];
    return readUint(b, mdhd.start + mdhd.hdr + (v === 1 ? 20 : 12), 4);
  }
  return 0;
}

function tfdtTime(b, moof) {
  const traf = childBoxes(b, moof).find(x => x.type === 'traf');
  const tfdt = traf && childBoxes(b, traf).find(x => x.type === 'tfdt');
  if (!tfdt) return 0;
  const v = b[tfdt.start + tfdt.hdr];
  return readUint(b, tfdt.start + tfdt.hdr + 4, v === 1 ? 8 : 4);
}

/**
 * Split an encoded recording into standalone pieces of at most maxBytes (and ~maxSec).
 * Times are relative to the recording start; a segment at time t (piece start + its own
 * time) belongs to the piece whose [keepFromSec, keepUntilSec) holds its midpoint.
 * @param {Uint8Array} bytes
 * @param {number} maxBytes
 * @param {{ maxSec?: number, overlapSec?: number }} [opts]
 * @returns {{ bytes: Uint8Array, startSec: number, keepFromSec: number, keepUntilSec: number }[] | null}
 *   null = the container can't be cut here (unknown format, or one unit over the limit)
 */
export function splitEncodedAudio(bytes, maxBytes, opts = {}) {
  const whole = [{ bytes, startSec: 0, keepFromSec: -Infinity, keepUntilSec: Infinity }];
  const parsed = parseWebm(bytes) || parseFragmentedMp4(bytes);
  if (!parsed) return bytes.length <= maxBytes ? whole : null;
  const units = 'clusters' in parsed ? parsed.clusters : parsed.fragments;
  const pieces = group(bytes, parsed.header, units, maxBytes, opts);
  if (pieces.length <= 1 && bytes.length <= maxBytes) return whole;
  return pieces.every(p => p.bytes.length <= maxBytes) ? normalizeStarts(pieces) : null;
}

/** Piece times are relative to the first piece (MediaRecorder timecodes may not start at 0). */
function normalizeStarts(pieces) {
  const t0 = pieces[0]?.startSec || 0;
  return pieces.map(p => ({ ...p, startSec: Math.max(0, p.startSec - t0), keepFromSec: p.keepFromSec - t0, keepUntilSec: p.keepUntilSec - t0 }));
}

// ===== WAV =====

/**
 * 16-bit mono PCM WAV from float samples.
 * @param {Float32Array} samples
 * @param {number} sampleRate
 */
export function encodeWav(samples, sampleRate) {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }
  return new Uint8Array(buf);
}

/**
 * Cut points for splitting PCM into pieces of at most maxSamples, preferring the quietest
 * 100 ms window in the last 20 % of each piece (so words aren't cut in half).
 * @param {Float32Array} samples
 * @param {number} sampleRate
 * @param {number} maxSamples
 * @returns {number[]} sample offsets of each piece start (first is 0)
 */
export function silenceCutPoints(samples, sampleRate, maxSamples) {
  const starts = [0];
  const win = Math.max(1, Math.round(sampleRate / 10));
  let start = 0;
  while (samples.length - start > maxSamples) {
    const hardEnd = start + maxSamples;
    const searchFrom = start + Math.floor(maxSamples * 0.8);
    let best = hardEnd, bestE = Infinity;
    for (let w = searchFrom; w + win <= hardEnd; w += win) {
      let e = 0;
      for (let i = w; i < w + win; i++) e += samples[i] * samples[i];
      if (e < bestE) { bestE = e; best = w + Math.floor(win / 2); }
    }
    starts.push(best);
    start = best;
  }
  return starts;
}
