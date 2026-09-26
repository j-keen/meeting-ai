// pocket-mode.js - 1:1 대화 "pocket mode": record now, read later.
//
// While a 1:1 session records, a near-black full-screen overlay replaces the workspace:
// a big timer, a live mic level bar (reassurance that it hears), tap anywhere = 중요 표시
// (short vibrate + a timestamped marker memo the final 대화 노트 highlights), and 종료 needs
// a ~1 s long-press before the normal end flow. "화면 보기" peeks at the normal UI; a small
// floating button brings the overlay back. The session's wake lock keeps the screen on.

import { state, on, emit } from './event-bus.js';
import { t } from './i18n.js';
import { getElapsedMs, generateId } from './meeting-session.js';
import { addMemoLine } from './ui.js';
import { endMeetingNow } from './recording.js';
import { isOneOnOneSession } from './session-type.js';
import { getMicLevel, hasLiveLevel } from './mic-level.js';

const HOLD_MS = 1000;
const LOUD = 0.12;           // meter value that counts as "hearing sound"
const QUIET_AFTER_MS = 4000; // this long below LOUD → "quiet" label

let root = null;
let returnBtn = null;
let peeked = false;   // user chose "화면 보기" for this recording run
let raf = 0;
let clockTimer = null;
let lastLoudAt = 0;
let hold = null;      // { start, raf }
let flashTimer = null;

/** "12:34" or "1:02:03". Pure; exported for tests. */
export function formatPocketClock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? h + ':' : ''}${mm}:${String(s).padStart(2, '0')}`;
}

/** Marker memos (중요 표시) of the current session. */
export function markerMemos(memos = state.memos) {
  return (memos || []).filter(m => m && m.important);
}

/** Create a 중요 표시 memo at `now` (state + transcript list). Returns the memo. */
export function addImportantMarker(now = Date.now()) {
  const memo = { id: generateId(), text: t('pocket.marker_text'), timestamp: now, important: true };
  state.memos.push(memo);
  addMemoLine(memo);
  emit('memo:add', memo);
  return memo;
}

function vibrate(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

// ===== DOM =====
const $in = (sel) => root?.querySelector(sel);

function build() {
  root = document.createElement('div');
  root.id = 'pocketMode';
  root.className = 'pocket-mode';
  root.hidden = true;
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.innerHTML = `
    <div class="pocket-top">
      <span class="pocket-rec"><span class="pocket-rec-dot" aria-hidden="true"></span><span class="pocket-type"></span></span>
      <button type="button" class="pocket-peek" data-pocket="peek"></button>
    </div>
    <div class="pocket-center">
      <div class="pocket-timer" role="timer" aria-live="off">0:00</div>
      <div class="pocket-level" aria-hidden="true"><div class="pocket-level-fill"></div></div>
      <div class="pocket-level-label" aria-live="polite"></div>
      <p class="pocket-hint"></p>
      <div class="pocket-marks" aria-live="polite"></div>
    </div>
    <div class="pocket-bottom">
      <button type="button" class="pocket-end" data-pocket="end">
        <span class="pocket-end-ring" aria-hidden="true"></span>
        <span class="pocket-end-square" aria-hidden="true"></span>
      </button>
      <span class="pocket-end-label"></span>
    </div>
    <div class="pocket-flash" aria-hidden="true"></div>`;
  document.body.appendChild(root);

  // "Back to pocket mode" lives in the bottom bar (a floating button covered the send buttons).
  returnBtn = document.createElement('button');
  returnBtn.type = 'button';
  returnBtn.id = 'pocketReturn';
  returnBtn.className = 'btn pocket-return';
  returnBtn.hidden = true;
  // The pocket overlay's own REC dot + a visible label, so it never reads as a theme toggle.
  returnBtn.innerHTML = '<span class="pocket-rec-dot" aria-hidden="true"></span><span class="pocket-return-label"></span>';
  returnBtn.addEventListener('click', () => { peeked = false; sync(); });
  const bar = document.getElementById('bottomCenter');
  (bar || document.body).appendChild(returnBtn);

  // Tap anywhere (not on a control) = 중요 표시
  root.addEventListener('click', (e) => {
    if (/** @type {HTMLElement} */ (e.target).closest('button')) return;
    markNow();
  });
  $in('[data-pocket="peek"]').addEventListener('click', () => { peeked = true; sync(); });

  const endBtn = $in('[data-pocket="end"]');
  endBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); startHold(); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => endBtn.addEventListener(ev, cancelHold));
  endBtn.addEventListener('contextmenu', (e) => e.preventDefault());
  endBtn.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); startHold(); }
  });
  endBtn.addEventListener('keyup', (e) => { if (e.key === 'Enter' || e.key === ' ') cancelHold(); });
  // A plain click (no hold) must not count as a 중요 표시 tap.
  endBtn.addEventListener('click', (e) => { e.stopPropagation(); });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && root && !root.hidden) { peeked = true; sync(); }
  });
}

function fillTexts() {
  const name = state.settings?.activeQuickPreset?.name || t('pocket.default_name');
  $in('.pocket-type').textContent = `${name} · ${t('pocket.recording')}`;
  $in('[data-pocket="peek"]').textContent = t('pocket.peek');
  $in('.pocket-hint').textContent = t('pocket.tap_hint');
  $in('.pocket-end-label').textContent = t('pocket.hold_to_end');
  $in('[data-pocket="end"]').setAttribute('aria-label', t('pocket.hold_to_end'));
  root.setAttribute('aria-label', t('pocket.aria'));
  returnBtn.querySelector('.pocket-return-label').textContent = t('pocket.return');
  returnBtn.title = t('pocket.return');
  returnBtn.setAttribute('aria-label', t('pocket.return'));
  renderMarks();
}

function renderMarks(justAdded) {
  const el = $in('.pocket-marks');
  if (!el) return;
  const n = markerMemos().length;
  el.textContent = n ? t('pocket.marks', { n }) : '';
  el.classList.toggle('pocket-marks-bump', !!justAdded);
}

function markNow() {
  if (state.phase !== 'recording') return;
  addImportantMarker();
  vibrate(40);
  renderMarks(true);
  const flash = $in('.pocket-flash');
  if (flash) {
    tickClock();
    flash.textContent = t('pocket.marked', { time: $in('.pocket-timer')?.textContent || formatPocketClock(getElapsedMs()) });
    flash.classList.remove('show');
    void flash.offsetWidth; // restart the fade
    flash.classList.add('show');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => flash.classList.remove('show'), 1600);
  }
}

// ===== Long-press to end =====
function startHold() {
  if (hold) return;
  const btn = $in('[data-pocket="end"]');
  btn.classList.add('holding');
  hold = { start: performance.now(), raf: 0 };
  const step = (now) => {
    if (!hold) return;
    const p = Math.min(1, (now - hold.start) / HOLD_MS);
    btn.style.setProperty('--hold', String(p));
    if (p >= 1) { finishHold(); return; }
    hold.raf = requestAnimationFrame(step);
  };
  hold.raf = requestAnimationFrame(step);
}

function cancelHold() {
  if (!hold) return;
  const early = performance.now() - hold.start < HOLD_MS;
  cancelAnimationFrame(hold.raf);
  hold = null;
  const btn = $in('[data-pocket="end"]');
  btn?.classList.remove('holding');
  btn?.style.setProperty('--hold', '0');
  if (early) {
    const label = $in('.pocket-end-label');
    if (label) {
      label.classList.remove('nudge');
      void label.offsetWidth;
      label.classList.add('nudge');
    }
  }
}

function finishHold() {
  const btn = $in('[data-pocket="end"]');
  hold = null;
  btn?.classList.remove('holding');
  btn?.style.setProperty('--hold', '0');
  vibrate([30, 40, 30]);
  peeked = true; // the end flow's modals need the normal UI
  sync();
  if (!endMeetingNow()) { peeked = false; sync(); }
}

// ===== Live bits =====
function tickClock() {
  const el = $in('.pocket-timer');
  const text = formatPocketClock(getElapsedMs());
  if (el && el.textContent !== text) el.textContent = text;
}

function meterLoop() {
  raf = 0;
  if (!root || root.hidden) return;
  const now = Date.now();
  tickClock();
  const level = getMicLevel(now);
  if (level >= LOUD) lastLoudAt = now;
  const fill = $in('.pocket-level-fill');
  if (fill) fill.style.transform = `scaleX(${Math.max(0.02, level).toFixed(3)})`;
  const label = $in('.pocket-level-label');
  if (label) {
    const hearing = now - lastLoudAt < QUIET_AFTER_MS;
    const key = hearing ? 'pocket.hearing' : (hasLiveLevel() ? 'pocket.quiet' : 'pocket.listening');
    if (label.dataset.key !== key) { label.dataset.key = key; label.textContent = t(key); }
  }
  raf = requestAnimationFrame(meterLoop);
}

function startLive() {
  tickClock();
  if (!clockTimer) clockTimer = setInterval(tickClock, 1000);
  if (!raf) raf = requestAnimationFrame(meterLoop);
}

function stopLive() {
  if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
  cancelHold();
}

// ===== Show / hide =====
/** Whether the overlay should be up right now (pure over its inputs; exported for tests). */
export function shouldShowPocket({ phase, oneOnOne, peeked: p }) {
  return phase === 'recording' && !!oneOnOne && !p;
}

export function sync() {
  if (!root) return;
  // 1:1 has no live analysis: styles.css hides 지금 분석 / 분석 스타일 변경 under this class.
  document.documentElement.classList.toggle('session-one-on-one', state.phase !== 'idle' && isOneOnOneSession());
  const oneOnOne = state.phase === 'recording' && isOneOnOneSession();
  const show = shouldShowPocket({ phase: state.phase, oneOnOne, peeked });
  if (show && root.hidden) {
    fillTexts();
    root.hidden = false;
    document.documentElement.classList.add('pocket-active');
    startLive();
    requestAnimationFrame(() => root?.focus?.());
  } else if (!show && !root.hidden) {
    root.hidden = true;
    document.documentElement.classList.remove('pocket-active');
    stopLive();
  }
  if (returnBtn) {
    if (oneOnOne && peeked && returnBtn.hidden) fillTexts();
    returnBtn.hidden = !(oneOnOne && peeked);
  }
}

export function initPocketMode() {
  if (root) return;
  build();
  root.tabIndex = -1;
  on('session:transition', ({ from, to }) => {
    if (to === 'recording' && from === 'idle') peeked = false; // a new session starts in pocket mode
    if (to === 'idle') peeked = false;
    sync();
  });
  on('recording:started', () => sync());
  // The preset/type switcher (quick-presets / start screen) should emit this after changing type.
  on('preset:changed', () => sync());
  on('sessionType:change', () => sync()); // "강의 ▾" chip switched the type mid-recording
  on('quickPreset:start', () => setTimeout(sync, 0));
  on('memo:add', () => renderMarks());
}
