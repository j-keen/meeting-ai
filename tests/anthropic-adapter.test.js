import { describe, it, expect, vi } from 'vitest';
import { toAnthropicRequest, toAnthropicTools, fromAnthropicResponse, parseAnthropicSSE, EFFORT, MAX_TOKENS } from '../anthropic-adapter.js';
import { modelFor, toProviderModel, tierOf, providerOf, isProModel, ANTHROPIC, ANTHROPIC_ALLOWED_MODELS, GEMINI, OPENAI } from '../models.js';

function sse(frames) {
  const encoder = new TextEncoder();
  let i = 0;
  return {
    body: {
      getReader: () => ({
        read: async () => (i < frames.length ? { done: false, value: encoder.encode(frames[i++]) } : { done: true, value: undefined }),
      }),
    },
  };
}
const frame = (obj) => `data: ${JSON.stringify(obj)}\n\n`;

describe('toAnthropicRequest', () => {
  it('maps systemInstruction to top-level system and contents to user/assistant turns', () => {
    const req = toAnthropicRequest('claude-haiku-5-5', {
      systemInstruction: { parts: [{ text: 'You are helpful.' }] },
      contents: [
        { role: 'user', parts: [{ text: 'Hello' }, { text: 'World' }] },
        { role: 'model', parts: [{ text: 'Hi!' }] },
        { parts: [{ text: 'no role → user' }] },
      ],
      generationConfig: { temperature: 0.3 },
    }, { stream: true, tier: 'light' });
    expect(req.model).toBe('claude-haiku-5-5');
    expect(req.stream).toBe(true);
    expect(req.system).toBe('You are helpful.');
    expect(req.messages).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'Hello' }, { type: 'text', text: 'World' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'Hi!' }] },
      { role: 'user', content: [{ type: 'text', text: 'no role → user' }] },
    ]);
  });

  it('never sends sampling parameters or a thinking config (these models reject them)', () => {
    const req = toAnthropicRequest('claude-haiku-5-5', {
      contents: [{ role: 'user', parts: [{ text: 'fix this' }] }],
      generationConfig: { temperature: 0.2, topP: 0.9, thinkingConfig: { thinkingBudget: 0 } },
    }, { tier: 'light' });
    for (const key of ['temperature', 'top_p', 'top_k', 'thinking']) expect(req).not.toHaveProperty(key);
    expect(req.output_config).toEqual({ effort: 'low' });
  });

  it('sets effort and the output ceiling by tier', () => {
    const body = { contents: [{ role: 'user', parts: [{ text: 'x' }] }] };
    expect(toAnthropicRequest('claude-haiku-5-5', body, { tier: 'light' })).toMatchObject({ max_tokens: MAX_TOKENS.light, output_config: { effort: EFFORT.light } });
    expect(toAnthropicRequest('claude-sonnet-5-5', body, { tier: 'standard' })).toMatchObject({ max_tokens: MAX_TOKENS.standard, output_config: { effort: 'low' } });
    expect(toAnthropicRequest('claude-opus-5-5', body, { tier: 'heavy' })).toMatchObject({ max_tokens: 64000, output_config: { effort: 'medium' } });
  });

  it('leaves room for thinking on top of a caller-set output limit', () => {
    const req = toAnthropicRequest('claude-haiku-5-5', { contents: [{ role: 'user', parts: [{ text: 'x' }] }], generationConfig: { maxOutputTokens: 100 } }, { tier: 'light' });
    expect(req.max_tokens).toBeGreaterThan(1000);
    expect(req.max_tokens).toBeLessThanOrEqual(64000);
  });

  it('asks for JSON in the system prompt when the caller wants application/json', () => {
    const withSystem = toAnthropicRequest('claude-haiku-5-5', {
      systemInstruction: 'Extract action items.',
      contents: [{ role: 'user', parts: [{ text: 'notes' }] }],
      generationConfig: { responseMimeType: 'application/json' },
    });
    expect(withSystem.system).toMatch(/^Extract action items\./);
    expect(withSystem.system).toMatch(/single valid JSON object/);
    const bare = toAnthropicRequest('claude-haiku-5-5', { contents: [{ role: 'user', parts: [{ text: 'notes' }] }], generationConfig: { responseMimeType: 'application/json' } });
    expect(bare.system).toMatch(/single valid JSON object/);
  });

  it('turns inlineData into image blocks (and PDFs into document blocks)', () => {
    const req = toAnthropicRequest('claude-haiku-5-5', {
      contents: [{ role: 'user', parts: [
        { text: 'Read this card' },
        { inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } },
        { inlineData: { mimeType: 'application/pdf', data: 'BBBB' } },
      ] }],
    });
    expect(req.messages[0].content).toEqual([
      { type: 'text', text: 'Read this card' },
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } },
      { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: 'BBBB' } },
    ]);
  });

  it('drops empty turns and keeps the conversation user-first and user-last', () => {
    const req = toAnthropicRequest('claude-haiku-5-5', {
      contents: [
        { role: 'model', parts: [{ text: 'Welcome!' }] },
        { role: 'user', parts: [{ text: '' }] },
        { role: 'user', parts: [{ text: 'Question' }] },
        { role: 'model', parts: [{ text: 'Half an answer' }] },
      ],
    });
    expect(req.messages.map(m => m.role)).toEqual(['user', 'assistant', 'user', 'assistant', 'user']);
    expect(req.messages[1].content[0].text).toBe('Welcome!');
    expect(req.messages[2].content[0].text).toBe('Question');
    expect(req.messages.every(m => m.content.length > 0)).toBe(true);
  });
});

describe('function calling', () => {
  const tools = [{ function_declarations: [
    { name: 'add_memo', description: 'Add a memo', parameters: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
    { name: 'rerun_analysis', description: 'Re-run', parameters: { type: 'object', properties: {} } },
    { name: 'no_params' },
  ] }];

  it('maps Gemini function_declarations to Claude tools', () => {
    expect(toAnthropicTools(tools)).toEqual([
      { name: 'add_memo', description: 'Add a memo', input_schema: { type: 'object', properties: { text: { type: 'string' } }, required: ['text'] } },
      { name: 'rerun_analysis', description: 'Re-run', input_schema: { type: 'object', properties: {} } },
      { name: 'no_params', description: '', input_schema: { type: 'object', properties: {} } },
    ]);
  });

  it('maps tool modes: NONE disables calling, AUTO and ANY stay automatic (forced calls are rejected upstream)', () => {
    const body = (mode) => ({ contents: [{ role: 'user', parts: [{ text: 'x' }] }], tools, ...(mode ? { toolConfig: { functionCallingConfig: { mode } } } : {}) });
    expect(toAnthropicRequest('m', body('NONE')).tool_choice).toEqual({ type: 'none' });
    expect(toAnthropicRequest('m', body('AUTO')).tool_choice).toEqual({ type: 'auto' });
    expect(toAnthropicRequest('m', body('ANY')).tool_choice).toEqual({ type: 'auto' });
    expect(toAnthropicRequest('m', body())).not.toHaveProperty('tool_choice');
    expect(toAnthropicRequest('m', { contents: [{ role: 'user', parts: [{ text: 'x' }] }] })).not.toHaveProperty('tools');
  });

  it('maps functionCall / functionResponse turns to tool_use / tool_result, results first', () => {
    const req = toAnthropicRequest('claude-haiku-5-5', {
      contents: [
        { role: 'user', parts: [{ text: 'add a memo' }] },
        { role: 'model', parts: [{ functionCall: { name: 'add_memo', args: { text: 'budget' }, id: 'toolu_01' } }] },
        { role: 'user', parts: [{ text: 'now answer' }, { functionResponse: { name: 'add_memo', id: 'toolu_01', response: { result: 'saved' } } }] },
      ],
      tools,
    });
    expect(req.messages[1]).toEqual({ role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_01', name: 'add_memo', input: { text: 'budget' } }] });
    expect(req.messages[2].content).toEqual([
      { type: 'tool_result', tool_use_id: 'toolu_01', content: '{"result":"saved"}' },
      { type: 'text', text: 'now answer' },
    ]);
  });

  it('synthesizes ids for id-less calls, pairs results by name, and cleans foreign ids', () => {
    const req = toAnthropicRequest('claude-haiku-5-5', {
      contents: [
        { role: 'user', parts: [{ text: 'do both' }] },
        { role: 'model', parts: [{ functionCall: { name: 'add_memo', args: { text: 'a' } } }, { functionCall: { name: 'rerun_analysis', id: 'call:abc/1' } }] },
        { role: 'user', parts: [{ functionResponse: { name: 'rerun_analysis', response: {} } }, { functionResponse: { name: 'add_memo', response: { ok: true } } }, { functionResponse: { name: 'unknown_tool', response: {} } }] },
      ],
      tools,
    });
    const [memo, rerun] = req.messages[1].content;
    expect(memo.id).toMatch(/^[a-zA-Z0-9_-]+$/);
    expect(rerun.id).toBe('call_abc_1');
    expect(rerun.input).toEqual({});
    expect(req.messages[2].content).toEqual([
      { type: 'tool_result', tool_use_id: rerun.id, content: '{}' },
      { type: 'tool_result', tool_use_id: memo.id, content: '{"ok":true}' },
    ]);
  });
});

describe('fromAnthropicResponse', () => {
  it('produces the Gemini candidates shape, reading blocks by type (thinking comes first)', () => {
    const out = fromAnthropicResponse({
      model: 'claude-opus-5-5',
      stop_reason: 'end_turn',
      content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: 'Hello ' }, { type: 'text', text: 'there' }],
      usage: { input_tokens: 7, output_tokens: 3, cache_read_input_tokens: 2 },
    });
    expect(out.candidates[0].content.parts).toEqual([{ text: 'Hello there' }]);
    expect(out.candidates[0].finishReason).toBe('STOP');
    expect(out.usageMetadata).toEqual({ promptTokenCount: 9, candidatesTokenCount: 3, totalTokenCount: 12 });
    expect(out.modelVersion).toBe('claude-opus-5-5');
  });

  it('returns tool_use blocks as functionCall parts after the text part', () => {
    const out = fromAnthropicResponse({
      stop_reason: 'tool_use',
      content: [{ type: 'thinking', thinking: '' }, { type: 'tool_use', id: 'toolu_9', name: 'add_memo', input: { text: 'x' } }],
    });
    expect(out.candidates[0].content.parts).toEqual([{ text: '' }, { functionCall: { name: 'add_memo', args: { text: 'x' }, id: 'toolu_9' } }]);
  });

  it('maps max_tokens and refusal stop reasons', () => {
    expect(fromAnthropicResponse({ stop_reason: 'max_tokens', content: [{ type: 'text', text: 'cut' }] }).candidates[0].finishReason).toBe('MAX_TOKENS');
    expect(fromAnthropicResponse({ stop_reason: 'refusal', content: [] }).candidates[0].finishReason).toBe('SAFETY');
    expect(fromAnthropicResponse(undefined).candidates[0].content.parts).toEqual([{ text: '' }]);
  });
});

describe('parseAnthropicSSE', () => {
  it('streams text deltas and takes the result from the final message', async () => {
    const onChunk = vi.fn();
    const final = { stop_reason: 'tool_use', content: [{ type: 'text', text: 'Saving it.' }, { type: 'tool_use', id: 'toolu_1', name: 'add_memo', input: { text: 'x' } }] };
    // A frame split across two network chunks must still parse.
    const whole = frame({ type: 'text', text: 'Saving ' }) + frame({ type: 'text', text: 'it.' }) + frame({ type: 'final', message: final });
    const out = await parseAnthropicSSE(sse([whole.slice(0, 30), whole.slice(30)]), onChunk);
    expect(onChunk.mock.calls).toEqual([['Saving ', 'Saving '], ['it.', 'Saving it.']]);
    expect(out.text).toBe('Saving it.');
    expect(out.parts).toEqual([{ text: 'Saving it.' }, { functionCall: { name: 'add_memo', args: { text: 'x' }, id: 'toolu_1' } }]);
    expect(out.finishReason).toBe('STOP');
  });

  it('keeps what arrived when the stream ends without a final frame', async () => {
    const out = await parseAnthropicSSE(sse([frame({ type: 'text', text: 'partial' }), 'data: not-json\n\n']));
    expect(out).toEqual({ text: 'partial', parts: [{ text: 'partial' }], finishReason: 'STOP' });
  });

  it('reports a refusal and throws on an error frame', async () => {
    const refused = await parseAnthropicSSE(sse([frame({ type: 'final', message: { stop_reason: 'refusal', content: [] } })]));
    expect(refused.finishReason).toBe('SAFETY');
    await expect(parseAnthropicSSE(sse([frame({ type: 'text', text: 'a' }), frame({ type: 'error', error: { status: 429, message: 'slow down' } })])))
      .rejects.toMatchObject({ status: 429, message: expect.stringContaining('slow down') });
  });
});

describe('models: Claude tiers', () => {
  it('maps each tier to a Claude model and back', () => {
    expect(ANTHROPIC).toEqual({ light: 'claude-haiku-5-5', standard: 'claude-sonnet-5-5', heavy: 'claude-opus-5-5' });
    expect(ANTHROPIC_ALLOWED_MODELS).toEqual(['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5']);
    for (const tier of ['light', 'standard', 'heavy']) {
      expect(toProviderModel(GEMINI[tier], 'anthropic')).toBe(ANTHROPIC[tier]);
      expect(toProviderModel(OPENAI[tier], 'anthropic')).toBe(ANTHROPIC[tier]);
      expect(toProviderModel(ANTHROPIC[tier], 'openai')).toBe(OPENAI[tier]);
      expect(tierOf(ANTHROPIC[tier])).toBe(tier);
      expect(providerOf(ANTHROPIC[tier])).toBe('anthropic');
    }
    expect(toProviderModel('claude-opus-5-5', 'anthropic')).toBe('claude-opus-5-5');
  });

  it('routes tasks by tier on Claude too, and only the heavy model counts as pro', () => {
    expect(modelFor('analysis', { provider: 'anthropic' })).toBe('claude-haiku-5-5');
    expect(modelFor('chat', { provider: 'anthropic' })).toBe('claude-haiku-5-5');
    expect(modelFor('deep_setup', { provider: 'anthropic' })).toBe('claude-sonnet-5-5');
    expect(modelFor('minutes', { provider: 'anthropic' })).toBe('claude-opus-5-5');
    expect(isProModel('claude-opus-5-5')).toBe(true);
    expect(isProModel('claude-sonnet-5-5')).toBe(false);
    expect(isProModel('claude-haiku-5-5')).toBe(false);
  });
});
