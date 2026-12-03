// tests/api-anthropic.test.js - The /api/anthropic proxy, with the SDK replaced by a fake.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const sdk = vi.hoisted(() => {
  class APIError extends Error {
    constructor(status, message) { super(message); this.status = status; }
  }
  class BadRequestError extends APIError {}
  class AuthenticationError extends APIError {}
  class PermissionDeniedError extends APIError {}
  class RateLimitError extends APIError {}
  class APIConnectionError extends APIError {}
  class APIUserAbortError extends APIError {}

  const state = { calls: [], next: null, streams: [], keys: [] };

  class FakeStream {
    constructor(behavior) { this.behavior = behavior; this.handlers = {}; this.aborted = false; }
    on(event, fn) { this.handlers[event] = fn; return this; }
    abort() { this.aborted = true; this.release?.(); }
    async finalMessage() {
      const b = this.behavior;
      for (const delta of b.deltas || []) this.handlers.text?.(delta);
      // hold: keep generating until someone aborts, like a real in-flight call
      if (b.hold) {
        await new Promise((resolve) => { this.release = resolve; });
        throw new APIUserAbortError(undefined, 'Request was aborted.');
      }
      if (b.error) throw b.error;
      return b.message;
    }
  }
  const open = (api) => (params) => {
    state.calls.push({ api, params });
    const stream = new FakeStream(state.next || { message: { content: [] } });
    state.streams.push(stream);
    return stream;
  };
  class Anthropic {
    constructor(opts) {
      state.keys.push(opts?.apiKey);
      this.messages = { stream: open('messages') };
      this.beta = { messages: { stream: open('beta') } };
    }
  }
  Object.assign(Anthropic, { APIError, BadRequestError, AuthenticationError, PermissionDeniedError, RateLimitError, APIConnectionError, APIUserAbortError });
  return { Anthropic, state };
});

vi.mock('@anthropic-ai/sdk', () => ({ default: sdk.Anthropic }));

import handler, { buildParams, resetMemoryLimitsForTests } from '../api/anthropic.js';

function fakeRes() {
  const res = {
    statusCode: 200, headers: {}, body: undefined, chunks: [], writableEnded: false, listeners: {},
    setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
    getHeader(k) { return this.headers[k.toLowerCase()]; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; this.writableEnded = true; return this; },
    write(chunk) { this.chunks.push(chunk); return true; },
    end() { this.writableEnded = true; return this; },
    on(event, fn) { this.listeners[event] = fn; return this; },
  };
  return res;
}
const post = (body) => ({ method: 'POST', headers: { origin: 'http://localhost:3000' }, body });
const frames = (res) => res.chunks.join('').split('\n\n').filter(Boolean).map(f => JSON.parse(f.replace(/^data: /, '')));
const messages = [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }];

describe('api/anthropic proxy', () => {
  const saved = { key: process.env.ANTHROPIC_API_KEY, url: process.env.KV_REST_API_URL, token: process.env.KV_REST_API_TOKEN };
  beforeEach(() => {
    process.env.ANTHROPIC_API_KEY = 'test-key';
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    sdk.state.calls.length = 0;
    sdk.state.streams.length = 0;
    sdk.state.next = null;
    resetMemoryLimitsForTests();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    for (const [k, v] of [['ANTHROPIC_API_KEY', saved.key], ['KV_REST_API_URL', saved.url], ['KV_REST_API_TOKEN', saved.token]]) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
    vi.restoreAllMocks();
  });

  it('GET says whether the server has a Claude key, without revealing it', async () => {
    const yes = fakeRes();
    await handler({ method: 'GET', headers: {} }, yes);
    expect(yes.body).toEqual({ configured: true });
    delete process.env.ANTHROPIC_API_KEY;
    const no = fakeRes();
    await handler({ method: 'GET', headers: {} }, no);
    expect(no.body).toEqual({ configured: false });
    expect(sdk.state.calls).toHaveLength(0);
  });

  it('rejects models off the allowlist, empty conversations, and a missing key before calling Claude', async () => {
    const badModel = fakeRes();
    await handler(post({ model: 'claude-fable-5-2', messages }), badModel);
    expect(badModel.statusCode).toBe(400);

    const empty = fakeRes();
    await handler(post({ model: 'claude-haiku-5-5', messages: [] }), empty);
    expect(empty.statusCode).toBe(400);

    delete process.env.ANTHROPIC_API_KEY;
    const noKey = fakeRes();
    await handler(post({ model: 'claude-haiku-5-5', messages }), noKey);
    expect(noKey.statusCode).toBe(500);
    expect(noKey.body.error).toMatch(/ANTHROPIC_API_KEY not configured/);
    expect(sdk.state.calls).toHaveLength(0);
  });

  it('forwards only known fields, clamps the output limit, and returns the final message as JSON', async () => {
    const message = { id: 'msg_1', content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' };
    sdk.state.next = { deltas: ['o', 'k'], message };
    const res = fakeRes();
    await handler(post({
      model: 'claude-haiku-5-5', messages, system: 'be brief', max_tokens: 999999,
      output_config: { effort: 'max' }, temperature: 0.3, thinking: { type: 'disabled' }, metadata: { user_id: 'x' },
    }), res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toBe(message);
    expect(res.chunks).toHaveLength(0);
    expect(sdk.state.calls).toEqual([{ api: 'messages', params: {
      model: 'claude-haiku-5-5', max_tokens: 16000, messages, system: 'be brief', output_config: { effort: 'low' },
    } }]);
    expect(sdk.state.keys.at(-1)).toBe('test-key');
  });

  it('adds the refusal fallback for Sonnet and Opus only', async () => {
    for (const model of ['claude-sonnet-5-5', 'claude-opus-5-5']) {
      sdk.state.calls.length = 0;
      await handler(post({ model, messages, output_config: { effort: 'medium' } }), fakeRes());
      expect(sdk.state.calls[0].api).toBe('beta');
      expect(sdk.state.calls[0].params).toMatchObject({ model, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium' } });
    }
  });

  it('passes tools through with a non-forcing tool_choice', () => {
    const tools = [{ name: 'add_memo', description: '', input_schema: { type: 'object', properties: {} } }];
    expect(buildParams({ messages, tools, tool_choice: { type: 'none' } }, 'claude-haiku-5-5')).toMatchObject({ tools, tool_choice: { type: 'none' } });
    expect(buildParams({ messages, tools, tool_choice: { type: 'any' } }, 'claude-haiku-5-5')).not.toHaveProperty('tool_choice');
    expect(buildParams({ messages, tool_choice: { type: 'none' } }, 'claude-haiku-5-5')).not.toHaveProperty('tools');
    expect(buildParams({ messages }, 'claude-haiku-5-5').max_tokens).toBe(16000);
    expect(buildParams({ messages, max_tokens: 999999 }, 'claude-sonnet-5-5').max_tokens).toBe(32000);
    expect(buildParams({ messages, max_tokens: 999999 }, 'claude-opus-5-5').max_tokens).toBe(64000);
    expect(buildParams({ messages, max_tokens: 500 }, 'claude-opus-5-5').max_tokens).toBe(500);
  });

  it('still limits requests per IP when the KV store is missing (memory fallback)', async () => {
    const from = (ip) => ({ ...post({ model: 'claude-opus-5-5', messages }), headers: { 'x-forwarded-for': ip } });
    for (let i = 0; i < 20; i++) {
      const ok = fakeRes();
      await handler(from('203.0.113.7'), ok);
      expect(ok.statusCode).toBe(200);
    }
    const blocked = fakeRes();
    await handler(from('203.0.113.7'), blocked);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['retry-after']).toBe('3600');
    expect(sdk.state.calls).toHaveLength(20);

    // another visitor, and the cheap tier for the same visitor, are counted separately
    const other = fakeRes();
    await handler(from('203.0.113.8'), other);
    expect(other.statusCode).toBe(200);
    const light = fakeRes();
    await handler({ ...post({ model: 'claude-haiku-5-5', messages }), headers: { 'x-forwarded-for': '203.0.113.7' } }, light);
    expect(light.statusCode).toBe(200);
  });

  it('streams text deltas, then the complete message', async () => {
    const message = { content: [{ type: 'text', text: 'Hello' }, { type: 'tool_use', id: 'toolu_1', name: 'add_memo', input: {} }], stop_reason: 'tool_use' };
    sdk.state.next = { deltas: ['Hel', 'lo'], message };
    const res = fakeRes();
    await handler(post({ model: 'claude-haiku-5-5', messages, stream: true }), res);
    expect(res.headers['content-type']).toBe('text/event-stream');
    expect(frames(res)).toEqual([{ type: 'text', text: 'Hel' }, { type: 'text', text: 'lo' }, { type: 'final', message }]);
    expect(res.writableEnded).toBe(true);
    expect(sdk.state.calls[0].params).not.toHaveProperty('stream');
  });

  it('maps a rejected key to a clear error, and keeps the real status before any output', async () => {
    sdk.state.next = { error: new sdk.Anthropic.AuthenticationError(401, 'invalid x-api-key') };
    const res = fakeRes();
    await handler(post({ model: 'claude-haiku-5-5', messages, stream: true }), res);
    expect(res.statusCode).toBe(502);
    expect(res.body.error.message).toMatch(/ANTHROPIC_API_KEY/);
    expect(res.headers['content-type']).toBeUndefined();

    sdk.state.next = { error: new sdk.Anthropic.BadRequestError(400, 'Your credit balance is too low') };
    const bad = fakeRes();
    await handler(post({ model: 'claude-haiku-5-5', messages }), bad);
    expect(bad.statusCode).toBe(400);
    expect(bad.body.error).toMatchObject({ type: 'invalid_request_error', message: 'Your credit balance is too low' });
  });

  it('reports a failure after output has started as an error frame', async () => {
    sdk.state.next = { deltas: ['partial'], error: new sdk.Anthropic.RateLimitError(429, 'slow down') };
    const res = fakeRes();
    await handler(post({ model: 'claude-haiku-5-5', messages, stream: true }), res);
    expect(frames(res)).toEqual([{ type: 'text', text: 'partial' }, { type: 'error', error: { status: 429, type: 'rate_limit_error', message: 'slow down' } }]);
    expect(res.writableEnded).toBe(true);
  });

  it('stops the upstream call when the page disconnects', async () => {
    const res = fakeRes();
    await handler(post({ model: 'claude-haiku-5-5', messages }), res);
    const stream = sdk.state.streams.at(-1);
    res.listeners.close();
    expect(stream.aborted).toBe(false); // already finished: nothing to stop

    sdk.state.next = { hold: true };
    const gone = fakeRes();
    const pending = handler(post({ model: 'claude-haiku-5-5', messages, stream: true }), gone);
    await vi.waitFor(() => expect(gone.listeners.close).toBeTypeOf('function'));
    gone.listeners.close();
    await pending;
    expect(sdk.state.streams.at(-1).aborted).toBe(true);
    expect(gone.chunks).toHaveLength(0);
    expect(gone.writableEnded).toBe(true);
  });
});
