import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../i18n.js', () => ({ t: (k, p) => (p ? `${k}:${JSON.stringify(p)}` : k) }));

import { createAndroidServiceEngine, isAndroidServiceAvailable, getBackgroundRecorder, maybeAskBatteryExemption, base64ToBytes } from '../stt-android.js';
import { resolveEngine } from '../stt.js';
import { getMicLevel, hasLiveLevel, clearExternalLevel } from '../mic-level.js';

const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };

/** A stand-in for the native BackgroundRecorder plugin (same method/event names). */
function fakePlugin() {
  const listeners = {};
  const log = []; // the service's FinalsLog
  const runs = new Map(); // runId → { bytes, startedAt, endedAt, complete }
  const p = {
    running: false,
    sessionId: null,
    ignoringBattery: false,
    permissions: { microphone: true, notifications: true },
    listeners,
    log,
    runs,
    addListener: vi.fn((name, fn) => {
      (listeners[name] ||= []).push(fn);
      return { remove: () => { listeners[name] = listeners[name].filter(f => f !== fn); } };
    }),
    emit(name, data) { (listeners[name] || []).forEach(fn => fn(data)); },
    /** The service heard a line: log it, and (if the page is listening) send the event. */
    hear(text, startedAt, { silent = false } = {}) {
      const e = { sessionId: p.sessionId, seq: log.length + 1, text, startedAt };
      log.push(e);
      if (!silent) p.emit('final', e);
      return e;
    },
    ensurePermissions: vi.fn(async () => p.permissions),
    isIgnoringBatteryOptimizations: vi.fn(async () => ({ value: p.ignoringBattery })),
    requestIgnoreBatteryOptimizations: vi.fn(async () => ({ value: false })),
    start: vi.fn(async (opts) => {
      p.running = true;
      p.sessionId = opts.sessionId;
      return { ok: true };
    }),
    stop: vi.fn(async () => {
      const was = p.running;
      p.running = false;
      if (was) p.emit('state', { sessionId: p.sessionId, state: 'stopped', detail: '', code: '' });
    }),
    getStatus: vi.fn(async () => ({ running: p.running, sessionId: p.running ? p.sessionId : null })),
    getFinals: vi.fn(async ({ after }) => ({ finals: log.filter(e => e.seq > after), lastSeq: log.length })),
    listRuns: vi.fn(async () => ({
      runs: [...runs.entries()].map(([runId, r]) => ({ runId, startedAt: r.startedAt, endedAt: r.endedAt, size: r.bytes.length, mimeType: 'audio/mp4', complete: r.complete })),
    })),
    readRun: vi.fn(async ({ runId, offset, length }) => {
      const r = runs.get(runId);
      const part = r.bytes.subarray(offset, offset + length);
      return { data: Buffer.from(part).toString('base64'), size: r.bytes.length, eof: offset + part.length >= r.bytes.length };
    }),
    deleteRuns: vi.fn(async ({ runIds }) => { runIds.forEach(id => runs.delete(id)); return { deleted: runIds.length }; }),
  };
  return p;
}

function callbacks() {
  return { onInterim: vi.fn(), onFinal: vi.fn(), onError: vi.fn(), onReplace: vi.fn(), onFatalError: vi.fn(), onAudioStart: vi.fn() };
}

async function startEngine(plugin, session = {}, extra = {}) {
  const cb = callbacks();
  const engine = createAndroidServiceEngine({ plugin, tokenUrl: 'https://example.test/api/realtime-token', session: { id: 'm1', recordAudio: true, ...session }, ...extra });
  const res = await engine.start(cb.onInterim, cb.onFinal, cb.onError, cb.onReplace, cb.onFatalError, cb.onAudioStart);
  await flush();
  return { engine, cb, res };
}

beforeEach(() => {
  try { localStorage.clear(); } catch { /* ignore */ }
  clearExternalLevel();
});

afterEach(() => {
  delete window.Capacitor;
});

describe('availability / engine choice', () => {
  it('is only available inside the Android app with the plugin', () => {
    expect(isAndroidServiceAvailable()).toBe(false);
    window.Capacitor = { getPlatform: () => 'web', Plugins: { BackgroundRecorder: {} } };
    expect(isAndroidServiceAvailable()).toBe(false);
    window.Capacitor = { getPlatform: () => 'android', Plugins: {} };
    expect(isAndroidServiceAvailable()).toBe(false);
    const plugin = {};
    window.Capacitor = { getPlatform: () => 'android', Plugins: { BackgroundRecorder: plugin } };
    expect(getBackgroundRecorder()).toBe(plugin);
    expect(isAndroidServiceAvailable()).toBe(true);
  });

  it('resolveEngine picks the service in the app and leaves browsers alone', () => {
    expect(resolveEngine({}, { hasAndroidService: true, hasCloud: true })).toBe('android-service');
    expect(resolveEngine({ sttEngine: 'keyboard' }, { hasAndroidService: true, hasCloud: false })).toBe('android-service');
    expect(resolveEngine({}, { hasAndroidService: false, hasCloud: true })).toBe('cloud');
    expect(resolveEngine({}, { hasCloud: true })).toBe('cloud'); // no window.Capacitor here
  });
});

describe('start', () => {
  it('starts the service with the session, token URL and seq floor', async () => {
    const plugin = fakePlugin();
    const { res } = await startEngine(plugin, { seqFloor: 7, getElapsedMs: () => 65_000, recordAudio: false }, { language: 'en', getPersonalKey: () => ' ' });
    expect(res).toEqual({ started: true });
    expect(plugin.start).toHaveBeenCalledWith(expect.objectContaining({
      sessionId: 'm1', language: 'en', tokenUrl: 'https://example.test/api/realtime-token',
      record: false, elapsedBaseMs: 65_000, seqFloor: 7, personalKey: '',
    }));
  });

  it('no microphone permission is a permanent failure and never starts the service', async () => {
    const plugin = fakePlugin();
    plugin.permissions = { microphone: false };
    const { res, cb } = await startEngine(plugin);
    expect(res).toEqual({ started: false });
    expect(plugin.start).not.toHaveBeenCalled();
    expect(cb.onError).toHaveBeenCalledWith('stt.mic_permission_denied_detail');
    expect(cb.onFatalError).toHaveBeenCalledWith('android-service', 'permanent');
  });

  it('a refused start (app in background) reports and does not claim success', async () => {
    const plugin = fakePlugin();
    plugin.start.mockRejectedValueOnce(Object.assign(new Error('nope'), { code: 'background_start' }));
    const { res, cb } = await startEngine(plugin);
    expect(res).toEqual({ started: false });
    expect(cb.onError).toHaveBeenCalledWith('android.service_denied');
    expect(cb.onFatalError).toHaveBeenCalledWith('android-service', 'start');
  });

  it('first connected state fires onAudioStart once', async () => {
    const plugin = fakePlugin();
    const { cb } = await startEngine(plugin);
    plugin.emit('state', { sessionId: 'm1', state: 'connected' });
    plugin.emit('state', { sessionId: 'm1', state: 'reconnecting' });
    plugin.emit('state', { sessionId: 'm1', state: 'connected' });
    plugin.emit('state', { sessionId: 'other', state: 'connected' });
    expect(cb.onAudioStart).toHaveBeenCalledTimes(1);
  });
});

describe('battery exemption prompt', () => {
  it('asks once, with an explanation, then opens the system dialog', async () => {
    const plugin = fakePlugin();
    const confirm = vi.fn(async () => true);
    await maybeAskBatteryExemption(plugin, confirm);
    expect(confirm).toHaveBeenCalledWith(expect.objectContaining({ message: 'android.battery_prompt' }));
    expect(plugin.requestIgnoreBatteryOptimizations).toHaveBeenCalledTimes(1);
    await maybeAskBatteryExemption(plugin, confirm);
    expect(confirm).toHaveBeenCalledTimes(1);
  });

  it('the engine starts the service before asking (the battery page backgrounds the app)', async () => {
    const plugin = fakePlugin();
    const order = [];
    plugin.start.mockImplementationOnce(async (opts) => { order.push('start'); plugin.running = true; plugin.sessionId = opts.sessionId; return { ok: true }; });
    const confirm = vi.fn(async () => { order.push('confirm'); return true; });
    const { res } = await startEngine(plugin, {}, { confirm });
    expect(res).toEqual({ started: true });
    expect(order).toEqual(['start', 'confirm']);
    expect(plugin.requestIgnoreBatteryOptimizations).toHaveBeenCalledTimes(1);
  });

  it('a pending battery question never holds up start()', async () => {
    const plugin = fakePlugin();
    const confirm = vi.fn(() => new Promise(() => {})); // the owner never answers
    const { res } = await startEngine(plugin, {}, { confirm });
    expect(res).toEqual({ started: true });
    expect(plugin.start).toHaveBeenCalledTimes(1);
  });

  it('does not ask when already exempt, nor open settings when declined', async () => {
    const plugin = fakePlugin();
    plugin.ignoringBattery = true;
    const confirm = vi.fn(async () => false);
    await maybeAskBatteryExemption(plugin, confirm);
    expect(confirm).not.toHaveBeenCalled();
    plugin.ignoringBattery = false;
    await maybeAskBatteryExemption(plugin, confirm);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(plugin.requestIgnoreBatteryOptimizations).not.toHaveBeenCalled();
  });
});

describe('finals', () => {
  it('delivers in order with the time the utterance started and its seq; duplicates are dropped', async () => {
    const plugin = fakePlugin();
    const { cb } = await startEngine(plugin);
    const e1 = plugin.hear('첫 줄', 1_000);
    plugin.hear('둘째 줄', 5_000);
    plugin.emit('final', e1); // replayed event
    expect(cb.onFinal.mock.calls).toEqual([['첫 줄', 1_000, 1], ['둘째 줄', 5_000, 2]]);
  });

  it('lines heard while the page was hidden are pulled, in order, when it comes back', async () => {
    const plugin = fakePlugin();
    const { engine, cb } = await startEngine(plugin);
    plugin.hear('a', 1, { silent: true });
    plugin.hear('b', 2, { silent: true });
    plugin.hear('c', 3, { silent: true });
    expect(cb.onFinal).not.toHaveBeenCalled();
    engine.ensureAlive();
    await flush();
    expect(cb.onFinal.mock.calls.map(c => c[0])).toEqual(['a', 'b', 'c']);
    engine.ensureAlive();
    await flush();
    expect(cb.onFinal).toHaveBeenCalledTimes(3);
  });

  it('a gap in the event stream triggers a pull so nothing is skipped or reordered', async () => {
    const plugin = fakePlugin();
    const { cb } = await startEngine(plugin);
    plugin.hear('one', 1, { silent: true });
    plugin.hear('two', 2); // event for seq 2 while seq 1 was never sent
    await flush();
    expect(cb.onFinal.mock.calls.map(c => c[0])).toEqual(['one', 'two']);
  });

  it('after a page reload it catches up from the seq floor (lines the page already has are skipped)', async () => {
    const plugin = fakePlugin();
    plugin.sessionId = 'm1';
    plugin.hear('old 1', 1, { silent: true });
    plugin.hear('old 2', 2, { silent: true });
    plugin.hear('missed 3', 3, { silent: true });
    const { cb } = await startEngine(plugin, { seqFloor: 2 });
    expect(cb.onFinal.mock.calls).toEqual([['missed 3', 3, 3]]);
  });

  it('lines of a meeting that is no longer current are not delivered', async () => {
    const plugin = fakePlugin();
    let current = true;
    const { cb } = await startEngine(plugin, { isCurrent: () => current });
    current = false;
    plugin.hear('late', 1);
    expect(cb.onFinal).not.toHaveBeenCalled();
  });
});

describe('failures', () => {
  it('no server key is permanent', async () => {
    const plugin = fakePlugin();
    const { cb } = await startEngine(plugin);
    plugin.emit('state', { sessionId: 'm1', state: 'fatal', code: 'no_key', detail: 'x' });
    await flush();
    expect(cb.onError).toHaveBeenCalledWith('stt.cloud_no_key');
    expect(cb.onFatalError).toHaveBeenCalledWith('android-service', 'permanent');
  });

  it('a service that died on its own is handed to the session for a restart', async () => {
    const plugin = fakePlugin();
    const { cb } = await startEngine(plugin);
    plugin.running = false; // killed by the OS
    plugin.emit('state', { sessionId: 'm1', state: 'stopped' });
    await flush();
    expect(cb.onError).toHaveBeenCalledWith('android.service_gap'); // the owner learns of the gap
    expect(cb.onFatalError).toHaveBeenCalledWith('android-service', 'service');
  });

  it('"Stop" in the notification asks the session to pause, not to restart', async () => {
    const plugin = fakePlugin();
    const { cb } = await startEngine(plugin);
    plugin.running = false;
    plugin.emit('state', { sessionId: 'm1', state: 'stopped', code: 'user' });
    await flush();
    expect(cb.onFatalError).toHaveBeenCalledWith('android-service', 'user-stopped');
  });

  it('its own pause/stop is not mistaken for a crash', async () => {
    const plugin = fakePlugin();
    const { engine, cb } = await startEngine(plugin);
    await engine.pause();
    await flush();
    await engine.stop();
    await flush();
    expect(cb.onFatalError).not.toHaveBeenCalled();
  });

  it('ensureAlive notices a dead service', async () => {
    const plugin = fakePlugin();
    const { engine, cb } = await startEngine(plugin);
    plugin.running = false;
    engine.ensureAlive();
    await flush();
    expect(cb.onFatalError).toHaveBeenCalledWith('android-service', 'service');
  });
});

describe('pause / resume / stop', () => {
  it('pause stops the service, delivers the last lines, and imports finished runs', async () => {
    const plugin = fakePlugin();
    const storeRun = vi.fn(async () => {});
    const onRecordingImported = vi.fn();
    const { engine, cb } = await startEngine(plugin, { storeRun, onRecordingImported });
    const bytes = new Uint8Array(600_000).map((_, i) => i % 251);
    plugin.runs.set(1000, { bytes, startedAt: 1000, endedAt: 61_000, complete: true });
    plugin.runs.set(2000, { bytes: new Uint8Array(10), startedAt: 2000, endedAt: 0, complete: false }); // still recording
    plugin.stop.mockImplementationOnce(async () => { plugin.running = false; plugin.hear('last words', 900, { silent: true }); });

    await engine.pause();
    expect(plugin.stop).toHaveBeenCalled();
    expect(cb.onFinal).toHaveBeenCalledWith('last words', 900, 1);
    expect(storeRun).toHaveBeenCalledTimes(1);
    const part = storeRun.mock.calls[0][0];
    expect(part).toMatchObject({ mimeType: 'audio/mp4', startedAt: 1000, endedAt: 61_000, size: bytes.length });
    expect(new Uint8Array(await part.blob.arrayBuffer())).toEqual(bytes); // read in 512 KB chunks, reassembled
    expect(plugin.readRun.mock.calls.length).toBe(2);
    expect(plugin.deleteRuns).toHaveBeenCalledWith({ sessionId: 'm1', runIds: [1000] });
    expect(plugin.runs.has(2000)).toBe(true);
    expect(onRecordingImported).toHaveBeenCalledWith(1);
  });

  it('resume starts a new run on the same session', async () => {
    const plugin = fakePlugin();
    const { engine } = await startEngine(plugin);
    await engine.pause();
    engine.resume();
    await flush();
    expect(plugin.start).toHaveBeenCalledTimes(2);
    expect(plugin.start.mock.calls[1][0].sessionId).toBe('m1');
  });

  it('recording off: nothing is imported', async () => {
    const plugin = fakePlugin();
    const storeRun = vi.fn();
    const { engine } = await startEngine(plugin, { recordAudio: false, storeRun });
    plugin.runs.set(1, { bytes: new Uint8Array(5), startedAt: 1, endedAt: 2, complete: true });
    await engine.stop();
    expect(storeRun).not.toHaveBeenCalled();
  });

  it('a stopped engine never delivers again once it has settled', async () => {
    const plugin = fakePlugin();
    const { engine, cb } = await startEngine(plugin);
    plugin.stop.mockImplementationOnce(async () => { plugin.running = false; plugin.hear('flushed', 1, { silent: true }); });
    await engine.stop();
    expect(cb.onFinal).toHaveBeenCalledWith('flushed', 1, 1); // its last lines still arrive
    plugin.hear('later', 2, { silent: true });
    engine.ensureAlive();
    await flush();
    expect(cb.onFinal).toHaveBeenCalledTimes(1);
  });

  it('stop removes its listeners', async () => {
    const plugin = fakePlugin();
    const { engine } = await startEngine(plugin);
    expect(plugin.listeners.final).toHaveLength(1);
    await engine.stop();
    expect(plugin.listeners.final).toHaveLength(0);
  });
});

describe('level', () => {
  it('native RMS feeds the pocket-mode meter while fresh', async () => {
    const plugin = fakePlugin();
    await startEngine(plugin);
    expect(hasLiveLevel()).toBe(false);
    plugin.emit('level', { sessionId: 'm1', level: 0.1 }); // -20 dBFS
    expect(hasLiveLevel()).toBe(true);
    expect(getMicLevel()).toBeCloseTo(0.8, 2);
    expect(getMicLevel(Date.now() + 5000)).toBe(0);
  });
});

describe('base64ToBytes', () => {
  it('round-trips', () => {
    const b = new Uint8Array([0, 1, 254, 255, 128]);
    expect(base64ToBytes(Buffer.from(b).toString('base64'))).toEqual(b);
  });
});
