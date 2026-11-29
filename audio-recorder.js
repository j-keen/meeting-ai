// audio-recorder.js - Audio recording with IndexedDB storage (P-5)
//
// Audio stays on this device (IndexedDB) and is cleaned up after settings.audioRetentionDays.
// It only leaves the device when the user asks for speaker separation (diarize.js).
//
// A session can have several recording RUNS (pause → resume, an STT engine restart after the
// mic was taken away, continuing a saved session). Each run is one continuous, standalone
// file; the stored record keeps them in `parts` (in order, with wall-clock start/end) so
// nothing recorded before a pause is overwritten. Recorded as compressed Opus (~32 kbps,
// ≈ 14 MB per hour) where supported.

const DB_NAME = 'meeting-ai-audio';
const DB_VERSION = 1;
const CHUNK_STORE = 'chunks';
const RECORDING_STORE = 'recordings';
const AUDIO_BITS_PER_SECOND = 32000;

let db = null;
let mediaRecorder = null;
let currentSessionId = null;
let chunkIndex = 0;
let recordingStream = null;
let currentSessionSize = 0;
let runId = 0;
let runStartedAt = 0;
/** @type {Promise<void> | null} resolves when the current run has been merged and saved */
let finalizing = null;

// ===== IndexedDB Setup =====
export async function initAudioDB() {
  if (db) return db;
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const d = e.target.result;
      if (!d.objectStoreNames.contains(CHUNK_STORE)) {
        const store = d.createObjectStore(CHUNK_STORE, { autoIncrement: true });
        store.createIndex('sessionId', 'sessionId', { unique: false });
      }
      if (!d.objectStoreNames.contains(RECORDING_STORE)) {
        d.createObjectStore(RECORDING_STORE, { keyPath: 'sessionId' });
      }
    };
    req.onsuccess = () => { db = req.result; resolve(db); };
    req.onerror = () => reject(req.error);
  });
}

function getDB() {
  if (!db) throw new Error('Audio DB not initialized');
  return db;
}

// ===== Preferred MIME type =====
function getPreferredMimeType() {
  const types = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];
  for (const t of types) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return '';
}

// ===== Recording =====

/** True while a MediaRecorder run is capturing (false after the mic track ended on its own). */
export function isAudioRecording() {
  return !!(mediaRecorder && mediaRecorder.state !== 'inactive');
}

/**
 * Start a recording run on `stream`. The recorder owns the stream and stops its tracks when
 * the run ends — callers that keep using the mic (cloud STT) pass a clone.
 */
export function startAudioRecording(sessionId, stream) {
  if (isAudioRecording()) {
    console.warn('[AudioRecorder] Already recording');
    return;
  }

  currentSessionId = sessionId;
  chunkIndex = 0;
  currentSessionSize = 0;
  recordingStream = stream;
  runStartedAt = Date.now();
  runId = runStartedAt;

  const mimeType = getPreferredMimeType();
  const options = mimeType ? { mimeType, audioBitsPerSecond: AUDIO_BITS_PER_SECOND } : { audioBitsPerSecond: AUDIO_BITS_PER_SECOND };
  const recorder = new MediaRecorder(stream, options);
  mediaRecorder = recorder;
  const run = { sessionId, runId, startedAt: runStartedAt, stream };

  recorder.ondataavailable = (e) => {
    if (e.data.size > 0 && run.sessionId) {
      if (mediaRecorder === recorder) currentSessionSize += e.data.size;
      try {
        const d = getDB();
        const tx = d.transaction(CHUNK_STORE, 'readwrite');
        tx.objectStore(CHUNK_STORE).add({
          sessionId: run.sessionId,
          runId: run.runId,
          runStartedAt: run.startedAt,
          chunkIndex: chunkIndex++,
          blob: e.data,
          mimeType: recorder.mimeType || mimeType || 'audio/webm',
          timestamp: Date.now(),
        });
      } catch (err) {
        console.error('[AudioRecorder] Failed to save chunk:', err);
      }
    }
  };

  recorder.onerror = (e) => {
    console.error('[AudioRecorder] Error:', e.error);
  };

  // Fires for stopAudioRecording() and also when every track ended on its own (the OS took
  // the mic): either way the run is merged and saved, and a later stream may start a new run.
  let resolveFinal;
  finalizing = new Promise((r) => { resolveFinal = r; });
  recorder.onstop = async () => {
    run.stream?.getTracks().forEach(tr => tr.stop());
    if (recordingStream === run.stream) recordingStream = null;
    if (mediaRecorder === recorder) { mediaRecorder = null; currentSessionSize = 0; }
    try {
      await finalizeSession(run.sessionId);
    } catch (err) {
      console.error('[AudioRecorder] Failed to merge chunks:', err);
    }
    resolveFinal();
  };

  // Record in 10-second chunks (each chunk is also one WebM cluster: diarize.js cuts there)
  recorder.start(10000);
  console.log(`[AudioRecorder] Started recording session: ${sessionId}, mimeType: ${recorder.mimeType}`);
}

export async function stopAudioRecording() {
  const pending = finalizing;
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    try { mediaRecorder.stop(); } catch { /* already stopping */ }
  }
  if (pending) await pending;
  if (finalizing === pending) finalizing = null;
}

/** Group a session's stored chunks into runs, oldest first. */
export function groupChunksIntoRuns(chunks) {
  const runs = new Map();
  for (const c of chunks) {
    const key = c.runId ?? 0;
    if (!runs.has(key)) runs.set(key, []);
    runs.get(key).push(c);
  }
  return [...runs.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([key, list]) => {
      list.sort((a, b) => a.chunkIndex - b.chunkIndex);
      const mimeType = list[0].mimeType || 'audio/webm';
      const blob = new Blob(list.map(c => c.blob), { type: mimeType });
      const startedAt = list[0].runStartedAt || key || list[0].timestamp - 10000;
      const endedAt = list[list.length - 1].timestamp || startedAt;
      return { blob, mimeType, startedAt, endedAt, size: blob.size };
    });
}

/** Stored chunks of a session with their primary keys. */
async function readChunks(sessionId) {
  const d = getDB();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(CHUNK_STORE, 'readonly');
    const out = [];
    const req = tx.objectStore(CHUNK_STORE).index('sessionId').openCursor(sessionId);
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (!cursor) { resolve(out); return; }
      out.push({ key: cursor.primaryKey, value: cursor.value });
      cursor.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

async function deleteChunkKeys(keys) {
  if (!keys.length) return;
  const d = getDB();
  return new Promise((resolve) => {
    const tx = d.transaction(CHUNK_STORE, 'readwrite');
    const store = tx.objectStore(CHUNK_STORE);
    keys.forEach(k => store.delete(k));
    tx.oncomplete = resolve;
    tx.onerror = () => resolve();
  });
}

let finalizeQueue = Promise.resolve();

/**
 * Merge a session's finished runs into its stored record (appending). Serialized, and it
 * leaves the chunks of a run that is still recording alone.
 */
function finalizeSession(sessionId) {
  const job = finalizeQueue.then(async () => {
    const activeRun = isAudioRecording() && currentSessionId === sessionId ? runId : null;
    const rows = (await readChunks(sessionId)).filter(r => (r.value.runId ?? 0) !== activeRun);
    if (!rows.length) return;
    const runs = groupChunksIntoRuns(rows.map(r => r.value));
    const existing = await readRecord(sessionId);
    const parts = [...recordParts(existing), ...runs];
    await saveRecord(sessionId, parts, existing?.createdAt);
    await deleteChunkKeys(rows.map(r => r.key));
    console.log(`[AudioRecorder] Saved recording: ${sessionId}, runs: ${parts.length}, size: ${parts.reduce((n, p) => n + p.size, 0)}`);
  });
  finalizeQueue = job.catch(() => {});
  return job;
}

async function readRecord(sessionId) {
  const d = getDB();
  return new Promise((resolve) => {
    const tx = d.transaction(RECORDING_STORE, 'readonly');
    const req = tx.objectStore(RECORDING_STORE).get(sessionId);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => resolve(null);
  });
}

/** Runs of a stored record; records saved before runs existed hold a single blob. */
function recordParts(rec) {
  if (!rec) return [];
  if (Array.isArray(rec.parts) && rec.parts.length) return rec.parts;
  if (!rec.blob) return [];
  return [{ blob: rec.blob, mimeType: rec.mimeType || 'audio/webm', startedAt: rec.startedAt || 0, endedAt: 0, size: rec.size || rec.blob.size }];
}

async function saveRecord(sessionId, parts, createdAt) {
  const d = getDB();
  const mimeType = parts[0]?.mimeType || 'audio/webm';
  // `blob` is only kept for a single run (older readers); with several runs getRecording()
  // joins them on read so the audio isn't stored twice.
  const blob = parts.length === 1 ? parts[0].blob : null;
  return new Promise((resolve, reject) => {
    const tx = d.transaction(RECORDING_STORE, 'readwrite');
    tx.objectStore(RECORDING_STORE).put({
      sessionId,
      blob,
      parts,
      mimeType,
      size: parts.reduce((n, p) => n + (p.size || 0), 0),
      createdAt: createdAt || Date.now(),
    });
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteChunks(sessionId) {
  const d = getDB();
  return new Promise((resolve) => {
    const tx = d.transaction(CHUNK_STORE, 'readwrite');
    const store = tx.objectStore(CHUNK_STORE);
    const index = store.index('sessionId');
    const req = index.openCursor(sessionId);
    req.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };
    tx.oncomplete = resolve;
  });
}

/**
 * Add a run recorded outside MediaRecorder (the Android app's background service) to a
 * session's stored recording. Parts stay in time order; the same run imported twice is kept once.
 * @param {string} sessionId
 * @param {{ blob: Blob, mimeType: string, startedAt: number, endedAt: number, size: number }} part
 */
export async function importRecordingPart(sessionId, part) {
  await initAudioDB();
  const job = finalizeQueue.then(async () => {
    const existing = await readRecord(sessionId);
    const parts = recordParts(existing);
    if (parts.some(p => p.startedAt === part.startedAt && p.size === part.size)) return;
    const merged = [...parts, part].sort((a, b) => (a.startedAt || 0) - (b.startedAt || 0));
    await saveRecord(sessionId, merged, existing?.createdAt);
  });
  finalizeQueue = job.catch(() => {});
  return job;
}

// ===== Retrieval =====
export async function getRecording(sessionId) {
  try {
    getDB();
    const parts = recordParts(await readRecord(sessionId));
    if (!parts.length) return null;
    return parts.length === 1 ? parts[0].blob : new Blob(parts.map(p => p.blob), { type: parts[0].mimeType });
  } catch {
    return null;
  }
}

/**
 * The recording's runs, each a standalone file with wall-clock times (ms).
 * @returns {Promise<{ blob: Blob, mimeType: string, startedAt: number, endedAt: number, size: number }[]>}
 */
export async function getRecordingParts(sessionId) {
  try {
    getDB();
    return recordParts(await readRecord(sessionId));
  } catch {
    return [];
  }
}

/**
 * Summary without loading blobs into callers: null when there is no recording.
 * durationSec is the recorded time (runs added up; 0 when unknown for old records).
 */
export async function getRecordingInfo(sessionId) {
  const parts = await getRecordingParts(sessionId);
  if (!parts.length) return null;
  const durationSec = parts.reduce((n, p) => n + (p.endedAt && p.startedAt ? Math.max(0, p.endedAt - p.startedAt) / 1000 : 0), 0);
  return { parts: parts.length, size: parts.reduce((n, p) => n + (p.size || 0), 0), durationSec, mimeType: parts[0].mimeType };
}

export async function hasRecording(sessionId) {
  try {
    const d = getDB();
    return new Promise((resolve) => {
      const tx = d.transaction(RECORDING_STORE, 'readonly');
      const req = tx.objectStore(RECORDING_STORE).count(sessionId);
      req.onsuccess = () => resolve(req.result > 0);
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export function deleteRecording(sessionId) {
  const job = finalizeQueue.then(async () => {
    try {
      await initAudioDB();
      const d = getDB();
      // Delete from recordings store
      await new Promise((resolve) => {
        const tx = d.transaction(RECORDING_STORE, 'readwrite');
        tx.objectStore(RECORDING_STORE).delete(sessionId);
        tx.oncomplete = resolve;
        tx.onerror = () => resolve();
      });
      // Also clean up any orphan chunks
      await deleteChunks(sessionId);
    } catch (err) {
      console.error('[AudioRecorder] Delete failed:', err);
    }
  });
  finalizeQueue = job.catch(() => {});
  return job;
}

// ===== Current Session Size =====
export function getCurrentRecordingSize() {
  return currentSessionSize;
}

// ===== Storage Info =====
export async function getAudioStorageInfo() {
  try {
    const d = getDB();
    return new Promise((resolve) => {
      const tx = d.transaction(RECORDING_STORE, 'readonly');
      const store = tx.objectStore(RECORDING_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const recordings = req.result;
        const totalSize = recordings.reduce((sum, r) => sum + (r.size || 0), 0);
        resolve({ totalSize, count: recordings.length });
      };
      req.onerror = () => resolve({ totalSize: 0, count: 0 });
    });
  } catch {
    return { totalSize: 0, count: 0 };
  }
}

// ===== Cleanup =====
export async function cleanupOldAudio(retentionDays) {
  if (!retentionDays || retentionDays <= 0) return 0;
  try {
    const d = getDB();
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    return new Promise((resolve) => {
      const tx = d.transaction(RECORDING_STORE, 'readwrite');
      const store = tx.objectStore(RECORDING_STORE);
      const req = store.openCursor();
      let deleted = 0;
      req.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          if (cursor.value.createdAt < cutoff) {
            cursor.delete();
            deleted++;
          }
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve(deleted);
    });
  } catch {
    return 0;
  }
}

// ===== Crash Recovery =====
export async function recoverChunks(sessionId) {
  try {
    const d = getDB();
    return new Promise((resolve) => {
      const tx = d.transaction(CHUNK_STORE, 'readonly');
      const index = tx.objectStore(CHUNK_STORE).index('sessionId');
      const req = index.getAll(sessionId);
      req.onsuccess = () => {
        const chunks = req.result;
        if (chunks.length === 0) { resolve(null); return; }
        const runs = groupChunksIntoRuns(chunks);
        if (!runs.length) { resolve(null); return; }
        const mimeType = runs[0].mimeType || 'audio/webm';
        resolve(runs.length === 1 ? runs[0].blob : new Blob(runs.map(r => r.blob), { type: mimeType }));
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

function recordingExt(mime) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('mp4') || m.includes('aac')) return 'm4a';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  return 'webm';
}

/**
 * Save a session's recording to the device. Each run (the audio between pauses) is its own
 * valid file — joining WebM runs byte-wise gives a file players only half understand — so a
 * session with pauses downloads as name-1.webm, name-2.webm, …
 * @returns {Promise<number>} files downloaded (0 = no recording)
 */
export async function downloadRecordingFiles(sessionId, baseName = 'recording') {
  const parts = await getRecordingParts(sessionId);
  const many = parts.length > 1;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const url = URL.createObjectURL(p.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}${many ? `-${i + 1}` : ''}.${recordingExt(p.mimeType || p.blob.type)}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    if (many && i < parts.length - 1) await new Promise(r => setTimeout(r, 400));
  }
  return parts.length;
}
