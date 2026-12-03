// tests/anthropic-provider.test.js - gemini-api.js sends AI requests to Claude when the server has a Claude key.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../event-bus.js', () => ({ emit: vi.fn() }));
vi.mock('../usage-limiter.js', () => ({
  canUse: vi.fn(() => true),
  incrementUsage: vi.fn(),
  isModelAllowed: vi.fn(() => true),
  getUsage: vi.fn(() => ({ used: 0, limit: 10 })),
  getWarningLevel: vi.fn(() => 'ok'),
}));

const json = (status, body) => ({ ok: status >= 200 && status < 300, status, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) });
function sse(frames) {
  const encoder = new TextEncoder();
  let i = 0;
  return {
    ok: true, status: 200, headers: { get: () => null }, text: async () => '',
    body: { getReader: () => ({ read: async () => (i < frames.length ? { done: false, value: encoder.encode(`data: ${JSON.stringify(frames[i++])}\n\n`) } : { done: true, value: undefined }) }) },
  };
}

/** A server that answers the page-load probes; `claude` = whether it holds a Claude key. */
function server({ claude, reply }) {
  return vi.fn(async (url, opts = {}) => {
    const path = String(url);
    if (opts.method === 'OPTIONS') return json(204, {});
    if (opts.method === 'GET') return json(200, { configured: path.includes('/api/anthropic') ? claude : false });
    return reply(path, JSON.parse(opts.body));
  });
}
const body = { systemInstruction: { parts: [{ text: 'sys' }] }, contents: [{ role: 'user', parts: [{ text: 'hi' }] }], generationConfig: { temperature: 0.3 } };

describe('gemini-api.js — Claude provider', () => {
  let api;
  beforeEach(async () => {
    vi.resetModules();
    api = await import('../gemini-api.js');
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('switches to Claude when the server reports a Claude key, and maps the tier to a Claude model', async () => {
    global.fetch = server({ claude: true, reply: () => json(200, { model: 'claude-haiku-5-5', stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: 'hello' }], usage: { input_tokens: 5, output_tokens: 2 } }) });
    expect(api.getProvider()).toBe('openai');
    await api.checkProxyAvailable();
    expect(api.getProvider()).toBe('anthropic');
    expect(api.isAiAvailable()).toBe(true);
    expect(api.isProxyAvailableFor('anthropic')).toBe(true);
    expect(api.hasUserKey()).toBe(false);

    const out = await api.callGemini('gemini-3.5-flash-lite', body);
    expect(out.candidates[0].content.parts[0].text).toBe('hello');
    const [url, opts] = global.fetch.mock.calls.at(-1);
    expect(url).toBe('/api/anthropic');
    expect(opts.headers).not.toHaveProperty('Authorization');
    const sent = JSON.parse(opts.body);
    expect(sent).toMatchObject({ model: 'claude-haiku-5-5', system: 'sys', stream: false, output_config: { effort: 'low' } });
    expect(sent).not.toHaveProperty('temperature');

    await api.callGemini('gemini-3.1-pro-preview', body);
    expect(JSON.parse(global.fetch.mock.calls.at(-1)[1].body)).toMatchObject({ model: 'claude-opus-5-5', output_config: { effort: 'medium' } });
  });

  it('stays on OpenAI when the server has no Claude key', async () => {
    global.fetch = server({ claude: false, reply: () => json(200, { choices: [{ message: { content: 'from gpt' }, finish_reason: 'stop' }] }) });
    await api.checkProxyAvailable();
    expect(api.getProvider()).toBe('openai');
    expect(api.isProxyAvailableFor('anthropic')).toBe(false);
    const out = await api.callGemini('gemini-3.5-flash-lite', body);
    expect(out.candidates[0].content.parts[0].text).toBe('from gpt');
    expect(global.fetch.mock.calls.at(-1)[0]).toBe('/api/openai');
  });

  it('leaves a pinned provider alone', async () => {
    global.fetch = server({ claude: true, reply: () => json(200, {}) });
    api.setProvider('openai');
    await api.checkProxyAvailable();
    expect(api.getProvider()).toBe('openai');
    api.setProvider('anthropic');
    expect(api.getProvider()).toBe('anthropic');
  });

  it('streams text and returns tool calls from the final message', async () => {
    const final = { stop_reason: 'tool_use', content: [{ type: 'text', text: 'On it.' }, { type: 'tool_use', id: 'toolu_1', name: 'add_memo', input: { text: 'budget' } }] };
    global.fetch = server({ claude: true, reply: () => sse([{ type: 'text', text: 'On ' }, { type: 'text', text: 'it.' }, { type: 'final', message: final }]) });
    await api.checkProxyAvailable();
    const chunks = [];
    const out = await api.callGeminiStream('gemini-3.5-flash-lite', body, (chunk, full) => chunks.push(full));
    expect(chunks).toEqual(['On ', 'On it.']);
    expect(out.text).toBe('On it.');
    expect(out.parts[1]).toEqual({ functionCall: { name: 'add_memo', args: { text: 'budget' }, id: 'toolu_1' } });
    expect(JSON.parse(global.fetch.mock.calls.at(-1)[1].body).stream).toBe(true);
  });

  it('turns an empty refusal into a clear error instead of an empty answer', async () => {
    const refusal = { stop_reason: 'refusal', content: [] };
    global.fetch = server({ claude: true, reply: (path, sent) => (sent.stream ? sse([{ type: 'final', message: refusal }]) : json(200, refusal)) });
    await api.checkProxyAvailable();
    await expect(api.callGemini('gemini-3.5-flash-lite', body)).rejects.toMatchObject({ name: 'AiRefusalError', refusal: true });
    await expect(api.callGeminiStream('gemini-3.5-flash-lite', body, () => {})).rejects.toMatchObject({ name: 'AiRefusalError' });
  });

  it('surfaces a missing server key as the "no AI key" hint', async () => {
    global.fetch = server({ claude: true, reply: () => json(500, { error: 'ANTHROPIC_API_KEY not configured' }) });
    await api.checkProxyAvailable();
    await expect(api.callGemini('gemini-3.5-flash-lite', body)).rejects.toMatchObject({ status: 500, detail: expect.stringContaining('ANTHROPIC_API_KEY') });
  });
});
