import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getKv, reportKvFailure, resetKvForTests, isKvConfigured } from '../api/_kv.js';

// With the KV store unreachable the stock client retried for ~4.3 s on every request, so
// POST /api/realtime-token (the Record button) took almost 5 s. The helper fails fast and
// then leaves a dead store alone for a minute.
describe('api/_kv fail-fast client', () => {
  const saved = { url: process.env.KV_REST_API_URL, token: process.env.KV_REST_API_TOKEN };
  beforeEach(() => { resetKvForTests(); });
  afterEach(() => {
    for (const [k, v] of [['KV_REST_API_URL', saved.url], ['KV_REST_API_TOKEN', saved.token]]) {
      if (v === undefined) delete process.env[k]; else process.env[k] = v;
    }
    resetKvForTests();
  });

  it('is off without configuration (local dev)', () => {
    delete process.env.KV_REST_API_URL;
    delete process.env.KV_REST_API_TOKEN;
    expect(isKvConfigured()).toBe(false);
    expect(getKv()).toBeNull();
  });

  it('hands out one shared client, skips the store for a minute after a failure, then tries again', () => {
    process.env.KV_REST_API_URL = 'https://kv.example.invalid';
    process.env.KV_REST_API_TOKEN = 'token';
    const now = 1_000_000;
    const kv = getKv(now);
    expect(kv).toBeTruthy();
    expect(getKv(now + 5)).toBe(kv);
    reportKvFailure(now + 10);
    expect(getKv(now + 11)).toBeNull();
    expect(getKv(now + 59_000)).toBeNull();
    expect(getKv(now + 10 + 60_000)).toBe(kv);
  });
});
