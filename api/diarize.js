// api/diarize.js - Speaker-labelled transcription of ONE audio chunk (post-session diarization).
//
// POST multipart/form-data (≤ ~4.4 MB total; the client splits long recordings, diarize.js):
//   file                          audio chunk (webm/opus, mp4, wav …)
//   language                      'ko' | 'en' | 'ja' | 'zh' (default ko)
//   known_speaker_names[]         up to 4 stable labels from earlier chunks ('S1', 'S2', …)
//   known_speaker_references[]    matching 2–10 s reference clips as data:audio/… URLs
// → { segments: [{ speaker, start, end, text }], duration, usage }
//
// Upstream: OpenAI /v1/audio/transcriptions, model gpt-4o-transcribe-diarize,
// response_format=diarized_json, chunking_strategy=auto (verified 2026-09-27: known speakers
// come back under the given names, unknown ones as 'A', 'B', …).

import { createClient } from '@vercel/kv';

export const config = {
  api: { bodyParser: false },
};

export const DIARIZE_MODEL = 'gpt-4o-transcribe-diarize';
const ALLOWED_ORIGINS = ['https://meeting-ai-seven.vercel.app', 'http://localhost:3000', 'http://localhost:5173'];
const MAX_BODY = 4.4 * 1024 * 1024;       // Vercel's request body limit is ~4.5 MB
const MAX_REFERENCE_CHARS = 600 * 1024;   // one data URL (≈ 10 s of 16 kHz WAV is ~430 KB)
const MAX_KNOWN = 4;
const LANGS = ['ko', 'en', 'ja', 'zh'];
// The client sends ~60 s pieces: a 1-hour meeting is ~60 requests. Allow a few runs per hour.
const RATE_LIMIT = { max: 240, windowMs: 60 * 60 * 1000 };

function getCorsHeaders(origin) {
  const allowed = ALLOWED_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': allowed ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
}

function getClientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim()
    || req.headers['x-real-ip']
    || req.socket?.remoteAddress
    || 'unknown';
}

async function checkRateLimit(ip) {
  // No KV configured (local dev): no limit.
  if (!process.env.KV_REST_API_URL || !process.env.KV_REST_API_TOKEN) {
    return { allowed: true, limit: RATE_LIMIT.max, remaining: RATE_LIMIT.max };
  }
  const kv = createClient({ url: process.env.KV_REST_API_URL, token: process.env.KV_REST_API_TOKEN });
  const key = `rl:${ip}:diarize`;
  try {
    const count = await kv.incr(key);
    if (count === 1) await kv.pexpire(key, RATE_LIMIT.windowMs);
    return { allowed: count <= RATE_LIMIT.max, limit: RATE_LIMIT.max, remaining: Math.max(0, RATE_LIMIT.max - count) };
  } catch (err) {
    console.warn('[diarize] KV error, failing open:', err.message);
    return { allowed: true, limit: RATE_LIMIT.max, remaining: RATE_LIMIT.max };
  }
}

function collectBody(req) {
  // dev-server / other hosts may have buffered the body already.
  if (Buffer.isBuffer(req.body)) {
    return req.body.length > MAX_BODY ? Promise.reject(new Error('too_large')) : Promise.resolve(req.body);
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(new Error('too_large')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

/**
 * Validate the client's form and build the upstream one. Pure (exported for tests).
 * @param {FormData} form
 * @returns {{ ok: true, upstream: FormData } | { ok: false, error: string }}
 */
export function buildUpstreamForm(form) {
  const file = form.get('file');
  if (!file || typeof file === 'string' || !file.size) return { ok: false, error: 'file is required' };
  const lang = String(form.get('language') || 'ko');
  const names = form.getAll('known_speaker_names[]').map(String);
  const refs = form.getAll('known_speaker_references[]').map(String);
  if (names.length !== refs.length) return { ok: false, error: 'known speaker names/references mismatch' };
  if (names.length > MAX_KNOWN) return { ok: false, error: `at most ${MAX_KNOWN} known speakers` };
  for (const n of names) if (!/^[\w\- ]{1,32}$/.test(n)) return { ok: false, error: 'bad speaker name' };
  for (const r of refs) {
    if (!/^data:audio\/[\w.+-]+;base64,/.test(r) || r.length > MAX_REFERENCE_CHARS) return { ok: false, error: 'bad speaker reference' };
  }
  const upstream = new FormData();
  upstream.append('file', file, /** @type {any} */ (file).name || 'audio.webm');
  upstream.append('model', DIARIZE_MODEL);
  upstream.append('response_format', 'diarized_json');
  upstream.append('chunking_strategy', 'auto');
  upstream.append('language', LANGS.includes(lang) ? lang : 'ko');
  names.forEach((n, i) => {
    upstream.append('known_speaker_names[]', n);
    upstream.append('known_speaker_references[]', refs[i]);
  });
  return { ok: true, upstream };
}

/** Keep only what the client needs from diarized_json. Pure (exported for tests). */
export function slimSegments(json) {
  const segs = Array.isArray(json?.segments) ? json.segments : [];
  return segs
    .filter(s => s && typeof s.text === 'string' && s.text.trim())
    .map(s => ({
      speaker: String(s.speaker ?? '?'),
      start: Number(s.start) || 0,
      end: Number(s.end) || Number(s.start) || 0,
      text: s.text.trim(),
    }));
}

export default async function handler(req, res) {
  const origin = req.headers.origin || '';
  Object.entries(getCorsHeaders(origin)).forEach(([k, v]) => res.setHeader(k, v));
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'OPENAI_API_KEY not configured' });

  const rateLimit = await checkRateLimit(getClientIp(req));
  res.setHeader('X-RateLimit-Limit', rateLimit.limit);
  res.setHeader('X-RateLimit-Remaining', rateLimit.remaining);
  if (!rateLimit.allowed) {
    res.setHeader('Retry-After', '3600');
    return res.status(429).json({ error: 'Rate limit exceeded', retryAfter: 3600 });
  }

  let form;
  try {
    const body = await collectBody(req);
    const contentType = req.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) return res.status(400).json({ error: 'multipart/form-data required' });
    form = await new Request('http://local/diarize', { method: 'POST', headers: { 'content-type': contentType }, body }).formData();
  } catch (err) {
    if (err.message === 'too_large') return res.status(413).json({ error: 'Chunk too large' });
    return res.status(400).json({ error: 'Bad form data' });
  }

  const built = buildUpstreamForm(form);
  if (!built.ok) return res.status(400).json({ error: built.error });

  try {
    const r = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: built.upstream,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.error('[diarize] upstream error:', r.status, JSON.stringify(data).slice(0, 300));
      return res.status(r.status).json({ error: data?.error?.message || `OpenAI error ${r.status}` });
    }
    return res.status(200).json({ segments: slimSegments(data), duration: Number(data.duration) || null, usage: data.usage || null });
  } catch (err) {
    console.error('[diarize] proxy error:', err.message);
    return res.status(502).json({ error: err.message });
  }
}
