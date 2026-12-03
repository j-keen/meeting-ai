// api/_kv.js - One fail-fast KV (Upstash REST) client for rate limits and analytics.
// (The leading underscore keeps Vercel from turning this file into a route.)
//
// The stock client retries a failed request 5 times with exponential backoff (~4.3 s in
// total). With the store unreachable, every rate-limited endpoint — including the
// realtime-token mint the Record button waits on — hung for over four seconds before
// "failing open". Here a request gets one quick retry and a 1.5 s cap, and after a failure
// the store is skipped for a minute (per warm instance), so a dead store costs nothing.

import { createClient } from '@vercel/kv';

const TIMEOUT_MS = 1500;
const COOLDOWN_MS = 60 * 1000;

let client = null;
let downUntil = 0;

export function isKvConfigured() {
  return !!(process.env.KV_REST_API_URL && process.env.KV_REST_API_TOKEN);
}

/** The shared client, or null when KV is not configured or was just found unreachable. */
export function getKv(now = Date.now()) {
  if (!isKvConfigured() || now < downUntil) return null;
  if (!client) {
    client = createClient({
      url: process.env.KV_REST_API_URL,
      token: process.env.KV_REST_API_TOKEN,
      retry: { retries: 1, backoff: () => 100 },
      signal: () => AbortSignal.timeout(TIMEOUT_MS),
    });
  }
  return client;
}

/** A request failed: callers fail open, and the store is left alone for a minute. */
export function reportKvFailure(now = Date.now()) {
  downUntil = now + COOLDOWN_MS;
}

/** Test hook: forget the cached client and the cooldown. */
export function resetKvForTests() {
  client = null;
  downUntil = 0;
}
