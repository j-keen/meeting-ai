// @ts-check
// anthropic-adapter.js - Translate the app's Gemini-shaped requests/responses to and from the
// Claude Messages API, so every caller keeps speaking "Gemini" regardless of provider.
//
// The browser never talks to Anthropic: requests go to our own /api/anthropic proxy, which calls
// Claude through the official SDK and answers with either the final Message JSON or a small SSE
// stream of our own ({type:'text'} deltas, then {type:'final', message}).
//
// Function calling: Gemini `tools[].function_declarations` become Claude `tools`, a model turn's
// `functionCall` parts become `tool_use` blocks, a user turn's `functionResponse` parts become
// `tool_result` blocks, and `tool_use` blocks come back as `functionCall` parts.

/**
 * How hard each tier thinks. Claude 5.5 models think adaptively (it cannot be switched off on
 * Opus 5.5 / Sonnet 5.5), and effort is the cost/latency knob: 'low' for the frequent tiers,
 * the model default 'medium' for the once-per-meeting outputs (final minutes, documents).
 */
export const EFFORT = Object.freeze({ light: 'low', standard: 'low', heavy: 'medium' });

/**
 * Output ceilings per tier. Thinking counts toward max_tokens even though its text is not
 * returned, so these leave room for it; they are caps, not targets.
 */
export const MAX_TOKENS = Object.freeze({ light: 16000, standard: 32000, heavy: 64000 });

const THINKING_HEADROOM = 2000;
const JSON_ONLY = 'Respond with a single valid JSON object only: no markdown code fences, no text before or after it.';
const TOOL_CHOICE = { NONE: 'none', AUTO: 'auto', ANY: 'auto' }; // forced calls are rejected by Sonnet/Opus 5.5

function partsToText(parts) {
  return (parts || []).map(p => (typeof p === 'string' ? p : p?.text || '')).filter(Boolean).join('\n');
}

/** Claude tool ids must match ^[a-zA-Z0-9_-]+$ (ids minted by another provider may not). */
function safeId(id) {
  return String(id || '').replace(/[^a-zA-Z0-9_-]/g, '_');
}

/** Gemini tools ([{ function_declarations | functionDeclarations }]) → Claude tools. */
export function toAnthropicTools(tools) {
  const out = [];
  for (const t of tools || []) {
    for (const fd of t?.function_declarations || t?.functionDeclarations || []) {
      if (!fd?.name) continue;
      const schema = fd.parameters && typeof fd.parameters === 'object'
        ? { ...fd.parameters, properties: fd.parameters.properties || {} }
        : { type: 'object', properties: {} };
      schema.type = 'object';
      out.push({ name: fd.name, description: fd.description || '', input_schema: schema });
    }
  }
  return out;
}

function mediaBlock(inlineData) {
  const mime = inlineData.mimeType || 'image/jpeg';
  const source = { type: 'base64', media_type: mime, data: inlineData.data };
  return mime === 'application/pdf' ? { type: 'document', source } : { type: 'image', source };
}

/**
 * @param {string} model                 Claude model id
 * @param {any} body                     Gemini request body ({ systemInstruction, contents, generationConfig, tools?, toolConfig? })
 * @param {{ stream?: boolean, tier?: 'light'|'standard'|'heavy' }} [opts]
 */
export function toAnthropicRequest(model, body, opts = {}) {
  const tier = opts.tier || 'standard';
  const gc = body?.generationConfig || {};

  const sys = body?.systemInstruction;
  let system = typeof sys === 'string' ? sys : partsToText(sys?.parts);
  // Claude has no schema-less JSON mode (and no prefill): ask for it in the system prompt.
  if (gc.responseMimeType === 'application/json') system = system ? `${system}\n\n${JSON_ONLY}` : JSON_ONLY;

  // Gemini function calls carry no id; Claude needs one to pair each tool result with its call.
  let callSeq = 0;
  const pendingIds = []; // [{ name, id }] of calls not yet answered, in order
  const messages = [];

  for (const c of body?.contents || []) {
    const role = c.role === 'model' ? 'assistant' : 'user';
    const results = [];
    const blocks = [];
    for (const p of c.parts || []) {
      if (typeof p === 'string') {
        if (p) blocks.push({ type: 'text', text: p });
      } else if (p?.functionCall && role === 'assistant') {
        const id = safeId(p.functionCall.id) || `call_${++callSeq}`;
        pendingIds.push({ name: p.functionCall.name, id });
        blocks.push({ type: 'tool_use', id, name: p.functionCall.name, input: p.functionCall.args || {} });
      } else if (p?.functionResponse && role === 'user') {
        const fr = p.functionResponse;
        const wanted = safeId(fr.id);
        let idx = wanted ? pendingIds.findIndex(x => x.id === wanted) : -1;
        if (idx === -1) idx = pendingIds.findIndex(x => x.name === fr.name);
        if (idx === -1) continue; // a result with no matching call would be rejected
        const [{ id }] = pendingIds.splice(idx, 1);
        results.push({ type: 'tool_result', tool_use_id: id, content: JSON.stringify(fr.response ?? {}) });
      } else if (p?.inlineData?.data && role === 'user') {
        blocks.push(mediaBlock(p.inlineData));
      } else if (p?.text) {
        blocks.push({ type: 'text', text: p.text });
      }
    }
    // Tool results must lead the user turn that answers a tool call.
    const content = [...results, ...blocks];
    if (content.length) messages.push({ role, content });
  }

  // Claude requires the conversation to open on a user turn and rejects a trailing assistant
  // turn (that would be a prefill).
  if (messages[0]?.role === 'assistant') messages.unshift({ role: 'user', content: [{ type: 'text', text: '(The conversation opens with the assistant.)' }] });
  if (messages[messages.length - 1]?.role === 'assistant') messages.push({ role: 'user', content: [{ type: 'text', text: 'Continue.' }] });

  /** @type {any} */
  const req = {
    model,
    max_tokens: gc.maxOutputTokens ? Math.min(gc.maxOutputTokens + THINKING_HEADROOM, MAX_TOKENS.heavy) : (MAX_TOKENS[tier] || MAX_TOKENS.standard),
    messages,
    stream: !!opts.stream,
    // temperature / top_p / top_k are rejected by these models, and so is a thinking budget:
    // effort is the only dial (a Gemini thinkingBudget of 0 has no equivalent — 'low' is closest).
    output_config: { effort: EFFORT[tier] || 'low' },
  };
  if (system) req.system = system;

  const tools = toAnthropicTools(body?.tools);
  if (tools.length) {
    req.tools = tools;
    const mode = body?.toolConfig?.functionCallingConfig?.mode;
    if (mode && TOOL_CHOICE[mode]) req.tool_choice = { type: TOOL_CHOICE[mode] };
  }
  return req;
}

function mapStop(reason) {
  if (reason === 'max_tokens') return 'MAX_TOKENS';
  if (reason === 'refusal') return 'SAFETY';
  return 'STOP';
}

/** Text + functionCall parts of a Claude Message (thinking and other block types are skipped). */
function toParts(message) {
  const content = Array.isArray(message?.content) ? message.content : [];
  const text = content.filter(b => b?.type === 'text').map(b => b.text || '').join('');
  const calls = content
    .filter(b => b?.type === 'tool_use' && b.name)
    .map(b => ({ functionCall: { name: b.name, args: b.input && typeof b.input === 'object' ? b.input : {}, ...(b.id ? { id: b.id } : {}) } }));
  return { text, parts: [{ text }, ...calls] };
}

/** Claude Message JSON → Gemini generateContent shape. */
export function fromAnthropicResponse(message) {
  const { parts } = toParts(message);
  const usage = message?.usage || {};
  const input = (usage.input_tokens || 0) + (usage.cache_read_input_tokens || 0) + (usage.cache_creation_input_tokens || 0);
  const output = usage.output_tokens || 0;
  return {
    candidates: [{
      content: { parts, role: 'model' },
      finishReason: mapStop(message?.stop_reason),
      index: 0,
    }],
    usageMetadata: { promptTokenCount: input, candidatesTokenCount: output, totalTokenCount: input + output },
    modelVersion: message?.model,
  };
}

/**
 * Consume the /api/anthropic SSE stream, calling onChunk(delta, fullText) per text delta.
 * Returns the same shape as the other SSE parsers ({ text, parts }) plus finishReason; the
 * final frame carries the whole Message, so tool calls come from the SDK's own accumulation.
 * @param {Response} res
 * @param {(chunk: string, full: string) => void} [onChunk]
 */
export async function parseAnthropicSSE(res, onChunk) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let final = null;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      const payload = line.slice(6).trim();
      if (!payload) continue;
      let frame;
      try { frame = JSON.parse(payload); } catch { continue; /* skip malformed frame */ }
      if (frame.type === 'text' && frame.text) {
        fullText += frame.text;
        onChunk?.(frame.text, fullText);
      } else if (frame.type === 'final') {
        final = frame.message;
      } else if (frame.type === 'error') {
        const err = /** @type {any} */ (new Error(`Proxy API error (${frame.error?.status || 500}): ${frame.error?.message || 'stream failed'}`));
        err.status = frame.error?.status || 500;
        throw err;
      }
    }
  }
  if (!final) return { text: fullText, parts: [{ text: fullText }], finishReason: 'STOP' };
  const { text, parts } = toParts(final);
  return { text: text || fullText, parts: text ? parts : [{ text: fullText }, ...parts.slice(1)], finishReason: mapStop(final.stop_reason) };
}
