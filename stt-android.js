// @ts-check
// stt-android.js - STT engine for the Android app (native/): recording + live transcription run
// in a native foreground service (the BackgroundRecorder Capacitor plugin), so they keep going
// with the screen off or another app in front. Chosen automatically by stt.js resolveEngine()
// when the page runs inside the app; browsers never load the plugin.
//
// How lines survive the background: the service writes every final to a per-session log with
// a sequence number before telling the page. The page keeps the highest seq it has shown
// (transcript lines carry it as `nseq`) and, on every return to the foreground, pulls whatever
// came after it — so an hour with a frozen WebView, a lost event or a reloaded page loses
// nothing. Each final carries the wall-clock time its speech started, not the time it arrived.
//
// Recording: the service writes one fragmented-MP4 (AAC) file per run; after pause/stop they
// are copied into audio-recorder.js storage (as `parts`), so diarize.js works as for the web.
//
// No npm dependency: the plugin is reached through window.Capacitor.Plugins.

import { t } from './i18n.js';
import { setExternalLevel, clearExternalLevel, levelFromRms } from './mic-level.js';

const BATTERY_ASKED_KEY = 'meeting-ai-android-battery-asked';
const READ_CHUNK = 512 * 1024;

/** The native plugin when running inside the Android app, else null. */
export function getBackgroundRecorder() {
  const cap = /** @type {any} */ (typeof window !== 'undefined' ? window : {}).Capacitor;
  if (!cap) return null;
  try {
    if (typeof cap.getPlatform === 'function' && cap.getPlatform() !== 'android') return null;
  } catch { return null; }
  return cap.Plugins?.BackgroundRecorder || null;
}

export function isAndroidServiceAvailable() {
  return !!getBackgroundRecorder();
}

/** base64 → bytes without atob's intermediate array of strings. */
export function base64ToBytes(b64) {
  const bin = atob(b64 || '');
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Ask once (per install) to exempt the app from battery optimisation; some phones (Samsung)
 * kill foreground services otherwise.
 * @param {any} plugin
 * @param {(opts: any) => Promise<boolean>} [confirm]
 */
export async function maybeAskBatteryExemption(plugin, confirm) {
  try { if (localStorage.getItem(BATTERY_ASKED_KEY)) return; } catch { /* storage blocked: ask anyway */ }
  const res = await plugin.isIgnoringBatteryOptimizations().catch(() => ({ value: true }));
  if (res?.value) return;
  try { localStorage.setItem(BATTERY_ASKED_KEY, '1'); } catch { /* ignore */ }
  let ok = true;
  if (confirm) ok = await confirm({ message: t('android.battery_prompt'), confirmText: t('android.battery_allow') });
  if (ok) await plugin.requestIgnoreBatteryOptimizations().catch(() => {});
}

/**
 * @param {{
 *   language?: string, model?: string, getPersonalKey?: () => string,
 *   plugin?: any, confirm?: (opts: any) => Promise<boolean>, tokenUrl?: string,
 *   session?: {
 *     id?: string, recordAudio?: boolean, seqFloor?: number,
 *     getElapsedMs?: () => number,
 *     isCurrent?: () => boolean,
 *     storeRun?: (part: { blob: Blob, mimeType: string, startedAt: number, endedAt: number, size: number }) => Promise<any>,
 *     onRecordingImported?: (count: number) => void,
 *   },
 * }} opts
 */
export function createAndroidServiceEngine({
  language = 'ko', model = 'gpt-4o-mini-transcribe', getPersonalKey = () => '',
  plugin = getBackgroundRecorder(), confirm, tokenUrl, session = {},
} = {}) {
  const sid = session.id || '';
  let cb = /** @type {any} */ ({});
  let active = false;
  let paused = false;
  let dead = false;
  let stopping = 0;           // stop/pause calls in flight: their 'stopped' event is expected
  let connectedOnce = false;
  let lastSeq = Math.max(0, Number(session.seqFloor) || 0);
  /** @type {{ remove: () => any }[]} */
  let handles = [];
  let drainChain = Promise.resolve();
  let importChain = Promise.resolve(0);

  const current = () => (session.isCurrent ? session.isCurrent() : true);

  function deliver(f) {
    const seq = Number(f?.seq) || 0;
    if (seq <= lastSeq) return;
    lastSeq = seq;
    const text = String(f.text || '').trim();
    if (!text || !current()) return;
    const at = Number(f.startedAt) || 0;
    cb.onFinal?.(text, at > 0 ? at : undefined, seq);
  }

  async function drainOnce() {
    if (!plugin || !sid) return;
    for (let page = 0; page < 100; page++) {
      const res = await plugin.getFinals({ sessionId: sid, after: lastSeq });
      const list = Array.isArray(res?.finals) ? [...res.finals] : [];
      list.sort((a, b) => a.seq - b.seq).forEach(deliver);
      if (list.length < 500) return;
    }
  }

  /** Pull every final after lastSeq, in order (serialized). */
  function drain() {
    drainChain = drainChain.then(drainOnce, drainOnce).catch((err) => {
      console.warn('[android-stt] pulling transcripts failed:', err?.message || err);
    });
    return drainChain;
  }

  function onFinalEvent(ev) {
    if (ev?.sessionId !== sid) return;
    if (ev.seq === lastSeq + 1) deliver(ev);
    else if (ev.seq > lastSeq + 1) drain(); // a gap: something was missed while hidden
  }

  function onStateEvent(ev) {
    if (ev?.sessionId !== sid || !active) return;
    switch (ev.state) {
      case 'connected':
        if (!connectedOnce) { connectedOnce = true; cb.onConnected?.(); }
        break;
      case 'warning':
        if (ev.code === 'mic') cb.onError?.(t('android.mic_busy'));
        else if (ev.detail === 'rate_limited') cb.onError?.(t('stt.cloud_rate_limited'));
        else if (ev.detail) cb.onError?.(t('stt.cloud_error', { message: ev.detail }));
        break;
      case 'fatal': {
        if (paused || dead) break;
        const permanent = ev.code === 'no_key' || ev.code === 'unauthorized';
        const msg = ev.code === 'no_key' ? t('stt.cloud_no_key')
          : ev.code === 'fgs_denied' ? t('android.service_denied')
            : t('stt.cloud_error', { message: ev.detail || ev.code || 'error' });
        giveUp(msg, permanent ? 'permanent' : 'service');
        break;
      }
      case 'stopped':
        if (paused || stopping || dead) break;
        // "Stop" in the notification: the session pauses (it can be resumed in the app).
        if (ev.code === 'user') giveUp('', 'user-stopped');
        else verifyRunning();
        break;
      default:
        break;
    }
  }

  function giveUp(message, reason) {
    if (dead) return;
    dead = true;
    drain(); // whatever the service already heard still belongs to the meeting
    if (message) cb.onError?.(message);
    cb.onFatalError?.('android-service', reason);
  }

  /** The service may have died (killed by the OS): check, and hand over to the session. */
  async function verifyRunning() {
    const st = await plugin.getStatus().catch(() => null);
    if (!active || paused || stopping || dead) return;
    // Tell the owner: the session restarts the service, but what was said meanwhile is gone.
    if (!(st?.running && st.sessionId === sid)) giveUp(t('android.service_gap'), 'service');
  }

  let subscribed = false;

  function subscribe() {
    if (subscribed) return;
    subscribed = true;
    const add = (name, fn) => {
      try {
        const h = plugin.addListener(name, fn);
        if (h && typeof h.remove === 'function') handles.push(h);
        else if (h && typeof h.then === 'function') {
          h.then((x) => {
            if (!x) return;
            if (!subscribed) { try { x.remove(); } catch { /* ignore */ } }
            else handles.push(x);
          }).catch(() => {});
        }
      } catch { /* listener API missing: pulls still work */ }
    };
    add('final', onFinalEvent);
    add('state', onStateEvent);
    add('interim', (ev) => { if (ev?.sessionId === sid && active && !paused && current()) cb.onInterim?.(ev.text || ''); });
    add('level', (ev) => { if (ev?.sessionId === sid && active && !paused) setExternalLevel(levelFromRms(Number(ev.level) || 0)); });
  }

  function unsubscribe() {
    subscribed = false;
    const hs = handles;
    handles = [];
    hs.forEach((h) => { try { h.remove(); } catch { /* ignore */ } });
  }

  function startService() {
    let url = tokenUrl;
    if (!url) {
      try { url = new URL('/api/realtime-token', location.href).href; } catch { url = ''; }
    }
    return plugin.start({
      sessionId: sid,
      language,
      model,
      tokenUrl: url,
      personalKey: (getPersonalKey() || '').trim(),
      record: !!session.recordAudio,
      elapsedBaseMs: Math.max(0, Math.round(session.getElapsedMs?.() || 0)),
      seqFloor: lastSeq,
    });
  }

  async function readRunBytes(run) {
    const chunks = [];
    let offset = 0;
    for (let guard = 0; guard < 10000; guard++) {
      const res = await plugin.readRun({ sessionId: sid, runId: run.runId, offset, length: READ_CHUNK });
      const bytes = base64ToBytes(res?.data || '');
      chunks.push(bytes);
      offset += bytes.length;
      if (res?.eof || !bytes.length) break;
    }
    const out = new Uint8Array(offset);
    let o = 0;
    for (const c of chunks) { out.set(c, o); o += c.length; }
    return out;
  }

  /** Copy finished native runs into audio-recorder storage, then delete them natively. */
  function importRuns() {
    if (!plugin || !sid || !session.recordAudio || typeof session.storeRun !== 'function') return Promise.resolve(0);
    importChain = importChain.then(async () => {
      const res = await plugin.listRuns({ sessionId: sid });
      const runs = Array.isArray(res?.runs) ? res.runs : [];
      let n = 0;
      for (const run of runs) {
        if (!run.complete) continue; // still being written
        if (run.size > 0) {
          const bytes = await readRunBytes(run);
          if (bytes.length) {
            const mimeType = run.mimeType || 'audio/mp4';
            await session.storeRun?.({
              blob: new Blob([bytes], { type: mimeType }),
              mimeType,
              startedAt: Number(run.startedAt) || 0,
              endedAt: Number(run.endedAt) || Number(run.startedAt) || 0,
              size: bytes.length,
            });
            n++;
          }
        }
        await plugin.deleteRuns({ sessionId: sid, runIds: [run.runId] });
      }
      if (n) session.onRecordingImported?.(n);
      return n;
    }).catch((err) => {
      console.warn('[android-stt] importing the recording failed:', err?.message || err);
      return 0;
    });
    return importChain;
  }

  let pendingSettle = null;

  /** Stop the service, then deliver its last lines and store its recording. */
  function settle() {
    const p = (async () => {
      stopping++;
      try {
        await plugin.stop().catch(() => {});
        await drain();
        await importRuns();
      } finally {
        stopping--;
      }
    })();
    pendingSettle = p;
    p.finally(() => { if (pendingSettle === p) pendingSettle = null; });
    return p;
  }

  return {
    name: 'android-service',
    supportsPause: true,

    async start(onInterim, onFinal, onError, onReplace, onFatalError, onAudioStart) {
      cb = { onInterim, onFinal, onError, onFatalError, onConnected: onAudioStart };
      if (!plugin || !sid) {
        onError?.(t('android.service_denied'));
        return { started: false };
      }
      active = true;
      paused = false;
      dead = false;
      connectedOnce = false;
      let perms = null;
      try { perms = await plugin.ensurePermissions(); } catch { perms = null; }
      if (!active) return { started: false };
      if (!perms?.microphone) {
        active = false;
        onError?.(t('stt.mic_permission_denied_detail'));
        onFatalError?.('android-service', 'permanent');
        return { started: false };
      }
      subscribe();
      try {
        await startService();
      } catch (err) {
        active = false;
        unsubscribe();
        const code = /** @type {any} */ (err)?.code;
        onError?.(code === 'background_start' ? t('android.service_denied') : t('stt.cloud_error', { message: err?.message || String(err) }));
        onFatalError?.('android-service', code === 'mic_permission' ? 'permanent' : 'start');
        return { started: false };
      }
      if (!active) { settle(); return { started: false }; }
      drain(); // re-attached to a running session (page reload): catch up at once
      // Only now: the battery page takes the app out of the foreground, and Android 12+ does
      // not let a background app start a foreground service. Once started it keeps running.
      maybeAskBatteryExemption(plugin, confirm).catch(() => {});
      return { started: true };
    },

    pause() {
      if (!active || paused) return Promise.resolve();
      paused = true;
      clearExternalLevel();
      return settle();
    },

    resume() {
      if (!active || !paused) return;
      paused = false;
      dead = false;
      connectedOnce = false;
      const runResume = () => {
        if (!active || paused) return;
        startService().then(() => drain()).catch((err) => {
          const code = /** @type {any} */ (err)?.code;
          giveUp(code === 'background_start' ? t('android.service_denied') : t('stt.cloud_error', { message: err?.message || String(err) }),
            code === 'mic_permission' ? 'permanent' : 'start');
        });
      };
      if (pendingSettle) pendingSettle.then(runResume);
      else runResume();
    },

    /** Page visible again: deliver what arrived while hidden, and check the service is alive. */
    ensureAlive() {
      if (!active || paused) return;
      drain();
      verifyRunning();
    },

    stop() {
      const wasActive = active;
      active = false;
      clearExternalLevel();
      if (!plugin || !wasActive) { unsubscribe(); return Promise.resolve(); }
      const wasPaused = paused;
      paused = false;
      // A paused engine already stopped the service and imported its runs.
      const done = wasPaused ? importRuns() : settle();
      // After the last lines are handed over, a stopped engine never delivers again (its
      // replacement owns the session now).
      return Promise.resolve(done).finally(() => { unsubscribe(); cb = {}; });
    },
  };
}
