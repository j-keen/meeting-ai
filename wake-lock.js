// @ts-check
// wake-lock.js - Screen Wake Lock helper. No document listeners here; the
// caller (meeting-session.js) re-acquires on visibilitychange.

let sentinel = null;
let wanted = false;
let pendingAcquire = null;

export function isSupported() {
  return 'wakeLock' in navigator;
}

export async function acquire() {
  wanted = true;
  if (sentinel) return true;
  if (!isSupported()) return false;
  if (pendingAcquire) return pendingAcquire;
  pendingAcquire = (async () => {
    try {
      const s = await navigator.wakeLock.request('screen');
      if (!wanted) {
        try { await s.release(); } catch { /* ignore */ }
        return false;
      }
      sentinel = s;
      s.addEventListener('release', () => {
        if (sentinel === s) sentinel = null;
      });
      return true;
    } catch {
      sentinel = null;
      return false;
    } finally {
      pendingAcquire = null;
    }
  })();
  return pendingAcquire;
}

export async function release() {
  wanted = false;
  const s = sentinel;
  sentinel = null;
  if (!s) return;
  try {
    await s.release();
  } catch {
    // ignore
  }
}

export function isHeld() {
  return !!sentinel;
}
