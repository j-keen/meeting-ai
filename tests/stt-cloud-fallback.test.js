import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../i18n.js', () => ({ t: (k) => k }));

// The OpenAI account behind the server key ran out of credit (2026-12): the token endpoint
// still said "configured", tokens were minted, the socket opened and VAD fired — but every
// utterance came back as `…input_audio_transcription.failed`, which nothing handled. The
// screen said "listening…" forever. These tests pin the way out: the cloud engine is switched
// off for the page load and the next start lands on the device's own recognizer.

class FakeSocket {
  static instances = [];
  constructor(url, protocols) {
    this.url = url; this.protocols = protocols; this.readyState = 0; this.sent = [];
    FakeSocket.instances.push(this);
  }
  send(data) { this.sent.push(JSON.parse(data)); }
  close() { this.readyState = 3; this.onclose?.({}); }
  open() { this.readyState = 1; this.onopen?.(); }
  message(obj) { this.onmessage?.({ data: JSON.stringify(obj) }); }
}
FakeSocket.OPEN = 1;

class FakeAudioContext {
  constructor(opts) { this.sampleRate = opts?.sampleRate; this.destination = {}; }
  createMediaStreamSource() { return { connect() {} }; }
  createScriptProcessor() { return { connect() {}, disconnect() {} }; }
  close() { return Promise.resolve(); }
}

const NO_CREDIT = { type: 'insufficient_quota', code: 'credit_balance_exhausted', message: 'You have no credits remaining.' };
const ENV = { hasAndroidService: false, hasNative: false, hasSpeech: true };

describe('cloud STT switched off after it cannot transcribe', () => {
  let track;
  beforeEach(() => {
    vi.resetModules();
    FakeSocket.instances = [];
    track = { stop: vi.fn() };
    global.WebSocket = FakeSocket;
    window.AudioContext = FakeAudioContext;
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [track], getAudioTracks: () => [track] })) }, configurable: true,
    });
    global.fetch = vi.fn(async (url, opts) => {
      if (String(url).includes('/api/realtime-token')) {
        return opts?.method === 'GET'
          ? { ok: true, status: 200, json: async () => ({ configured: true }) }
          : { ok: true, status: 200, json: async () => ({ value: 'ek_test' }) };
      }
      return { ok: true, status: 204, json: async () => ({}) };
    });
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('a no-credit failure blocks the cloud engine, so the restart uses the device recognizer', async () => {
    const api = await import('../gemini-api.js');
    const { resolveEngine, createSTT } = await import('../stt.js');
    await api.checkProxyAvailable();
    expect(api.isCloudSttAvailable()).toBe(true);
    expect(resolveEngine({}, ENV)).toBe('cloud');

    const stt = createSTT();
    const onError = vi.fn(); const onFatalError = vi.fn(); const onFinal = vi.fn();
    const p = stt.start({ language: 'ko', settings: {}, onInterim: vi.fn(), onFinal, onError, onFatalError });
    await vi.waitFor(() => expect(FakeSocket.instances.length).toBe(1));
    const ws = FakeSocket.instances[0];
    ws.open();
    expect(await p).toBe(true);
    expect(stt.engineName).toBe('cloud');

    // the server heard speech, but the account cannot pay for the transcription
    ws.message({ type: 'conversation.item.input_audio_transcription.failed', item_id: 'i1', error: NO_CREDIT });

    expect(onFinal).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith('stt.cloud_quota');
    expect(onFatalError).toHaveBeenCalledWith('cloud', 'cloud-unavailable', undefined);
    expect(track.stop).toHaveBeenCalled();   // the mic is free for the next engine
    expect(stt.isRunning).toBe(false);
    expect(api.isCloudSttBlocked()).toBe(true);
    expect(api.isCloudSttAvailable()).toBe(false);
    expect(resolveEngine({}, ENV)).toBe('webspeech');
    expect(resolveEngine({}, { ...ENV, hasSpeech: false })).toBe('keyboard');
  });

  it('an ordinary engine failure (dropped connection) does not block the cloud engine', async () => {
    const api = await import('../gemini-api.js');
    const { resolveEngine, createSTT } = await import('../stt.js');
    await api.checkProxyAvailable();
    const stt = createSTT();
    const onFatalError = vi.fn();
    const p = stt.start({ language: 'ko', settings: {}, onInterim: vi.fn(), onFinal: vi.fn(), onError: vi.fn(), onFatalError });
    await vi.waitFor(() => expect(FakeSocket.instances.length).toBe(1));
    FakeSocket.instances[0].open();
    await p;
    track.onended?.(); // the OS took the mic away
    expect(onFatalError).toHaveBeenCalledWith('cloud', 'mic ended', undefined);
    expect(api.isCloudSttBlocked()).toBe(false);
    expect(resolveEngine({}, ENV)).toBe('cloud');
  });
});
