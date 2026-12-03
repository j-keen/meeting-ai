// api/anthropic.js - Vercel Serverless proxy for the Claude API (official SDK, with rate limiting)
//
// GET  → { configured } capability probe (never reveals the key). The page uses it to decide
//        whether AI requests go to Claude.
// POST → a Messages request built by anthropic-adapter.js. The upstream call always streams (long
//        minutes/documents would otherwise run into HTTP timeouts); the client gets either the
//        final Message as JSON, or — with `stream: true` — our own small SSE stream:
//          data: {"type":"text","text":"…"}        one per text delta
//          data: {"type":"final","message":{…}}    the complete Message (tool calls, stop_reason, usage)
//          data: {"type":"error","error":{…}}      if the call fails after the stream has started

import Anthropic from '@anthropic-ai/sdk';

import { getKv, reportKvFailure } from './_kv.js';
import { ANTHROPIC, ANTHROPIC_ALLOWED_MODELS, isProModel, tierOf } from '../models.js';

const ALLOWED_ORIGINS = ['https://meeting-ai-seven.vercel.app', 'http://localhost:3000', 'http://localhost:5173'];

// Same budget (and the same counters) as the OpenAI proxy.
const RATE_LIMITS = {
  default: { max: 100, windowMs: 60 * 60 * 1000 }, // 100 requests/hour
  pro: { max: 10, windowMs: 60 * 60 * 1000 },       // 10 requests/hour
};

// Fallback budget, counted in this instance's memory when the KV store is missing or down.
// Weaker than KV (per instance, forgotten on a cold start) and deliberately looser, but a paid
// key must never sit behind no limit at all. Requests/hour per IP, by model tier.
const MEMORY_LIMITS = {
  light: { max: 300, windowMs: 60 * 60 * 1000 },
  standard: { max: 60, windowMs: 60 * 60 * 1000 },
  heavy: { max: 20, windowMs: 60 * 60 * 1000 },
};
const memoryCounts = new Map(); // `${ip}:${tier}` → { count, resetAt }

function memoryRateLimit(ip, model, now = Date.now()) {
  const tier = tierOf(model);
  const config = MEMORY_LIMITS[tier] || MEMORY_LIMITS.standard;
  if (memoryCounts.size > 5000) {
    for (const [k, v] of memoryCounts) if (v.resetAt <= now) memoryCounts.delete(k);
  }
  const key = `${ip}:${tier}`;
  let entry = memoryCounts.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + config.windowMs };
    memoryCounts.set(key, entry);
  }
  entry.count++;
  return { allowed: entry.count <= config.max, limit: config.max, remaining: Math.max(0, config.max - entry.count) };
}

export function resetMemoryLimitsForTests() { memoryCounts.clear(); }

// Output ceiling per tier (thinking included). The adapter asks for exactly these; the proxy
// enforces them so a hand-made request cannot ask a small-tier model for a huge answer.
const MAX_TOKENS_BY_TIER = { light: 16000, standard: 32000, heavy: 64000 };
const EFFORTS = ['low', 'medium', 'high']; // 'xhigh' / 'max' are not offered through the proxy (cost)
const TOOL_CHOICES = ['auto', 'none'];

// Sonnet 5.5 / Opus 5.5 can decline a request (stop_reason "refusal"). With this beta the API
// re-runs a declined request on a fallback model inside the same call. Haiku 5.5 has no
// server-side fallback, so its requests go out plain.
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

let client = null;
let clientKey = '';
function getClient(apiKey) {
  if (!client || clientKey !== apiKey) {
    client = new Anthropic({ apiKey });
    clientKey = apiKey;
  }
  return client;
}

function getCorsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function getClientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim()
    || req.headers['x-real-ip']
    || req.socket?.remoteAddress
    || 'unknown';
}

async function checkRateLimit(ip, model) {
  const config = isProModel(model) ? RATE_LIMITS.pro : RATE_LIMITS.default;
  // No KV configured (local dev), or the store was just unreachable (api/_kv.js): count in memory.
  const kv = getKv();
  if (!kv) return memoryRateLimit(ip, model);

  const key = `rl:${ip}:${isProModel(model) ? 'pro' : 'std'}`;
  try {
    const count = await kv.incr(key);
    if (count === 1) await kv.pexpire(key, config.windowMs);
    return { allowed: count <= config.max, limit: config.max, remaining: Math.max(0, config.max - count) };
  } catch (err) {
    reportKvFailure();
    console.warn('[rate-limit] KV error, counting in memory instead:', err.message);
    return memoryRateLimit(ip, model);
  }
}

/** Only the fields the app sends are forwarded; everything else in the body is dropped. */
export function buildParams(body, model) {
  const cap = MAX_TOKENS_BY_TIER[tierOf(model)] || MAX_TOKENS_BY_TIER.light;
  const wanted = Number(body?.max_tokens);
  /** @type {any} */
  const params = {
    model,
    max_tokens: Number.isFinite(wanted) && wanted >= 1 ? Math.min(Math.floor(wanted), cap) : cap,
    messages: body.messages,
    output_config: { effort: EFFORTS.includes(body?.output_config?.effort) ? body.output_config.effort : 'low' },
  };
  if (typeof body?.system === 'string' && body.system) params.system = body.system;
  if (Array.isArray(body?.tools) && body.tools.length) {
    params.tools = body.tools;
    if (TOOL_CHOICES.includes(body?.tool_choice?.type)) params.tool_choice = { type: body.tool_choice.type };
  }
  return params;
}

/** Most specific first: which kind of failure it was decides what the page can do about it. */
function describeError(err) {
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return { status: 502, type: 'authentication_error', message: 'ANTHROPIC_API_KEY was rejected by the Claude API' };
  }
  if (err instanceof Anthropic.RateLimitError) {
    return { status: 429, type: 'rate_limit_error', message: err.message };
  }
  if (err instanceof Anthropic.BadRequestError) {
    return { status: 400, type: 'invalid_request_error', message: err.message };
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return { status: 502, type: 'connection_error', message: 'Could not reach the Claude API' };
  }
  if (err instanceof Anthropic.APIError) {
    return { status: err.status || 502, type: 'api_error', message: err.message };
  }
  return { status: 500, type: 'proxy_error', message: err?.message || 'Unknown error' };
}

export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  const cors = getCorsHeaders(origin);
  Object.entries(cors).forEach(([k, v]) => res.setHeader(k, v));

  if (req.method === 'OPTIONS') return res.status(204).end();

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (req.method === 'GET') return res.status(200).json({ configured: !!apiKey });
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const model = req.body?.model;
  if (!ANTHROPIC_ALLOWED_MODELS.includes(model)) {
    return res.status(400).json({ error: `Model not allowed: ${model}` });
  }
  if (!Array.isArray(req.body?.messages) || req.body.messages.length === 0) {
    return res.status(400).json({ error: 'messages must be a non-empty array' });
  }
  if (!apiKey) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY not configured' });
  }

  const rateLimit = await checkRateLimit(getClientIp(req), model);
  res.setHeader('X-RateLimit-Limit', rateLimit.limit);
  res.setHeader('X-RateLimit-Remaining', rateLimit.remaining);
  if (!rateLimit.allowed) {
    res.setHeader('Retry-After', '3600');
    return res.status(429).json({ error: 'Rate limit exceeded', limit: rateLimit.limit, retryAfter: 3600 });
  }

  const wantsStream = req.body?.stream === true;
  const params = buildParams(req.body, model);
  const anthropic = getClient(apiKey);

  // SSE headers go out with the first frame, so a failure before any output is still a plain
  // JSON error with its real status code.
  let sseStarted = false;
  const send = (frame) => {
    if (!sseStarted) {
      sseStarted = true;
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
    }
    res.write(`data: ${JSON.stringify(frame)}\n\n`);
  };

  try {
    const stream = model === ANTHROPIC.light
      ? anthropic.messages.stream(params)
      : anthropic.beta.messages.stream({ ...params, betas: [FALLBACK_BETA], fallbacks: 'default' });

    // The page went away (closed tab, cancelled chat): stop generating, stop paying.
    res.on('close', () => { if (!res.writableEnded) stream.abort(); });

    if (wantsStream) stream.on('text', (delta) => { if (delta) send({ type: 'text', text: delta }); });

    const message = await stream.finalMessage();
    if (!wantsStream) return res.status(200).json(message);
    send({ type: 'final', message });
    return res.end();
  } catch (err) {
    if (err instanceof Anthropic.APIUserAbortError) return res.end();
    const info = describeError(err);
    console.error('Claude proxy error:', info.status, info.type, info.message);
    if (sseStarted) {
      send({ type: 'error', error: info });
      return res.end();
    }
    return res.status(info.status).json({ error: info });
  }
}
