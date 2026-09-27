// ui/speakers.js - Speaker labels on transcript lines, the "화자: 나 ↔ 상대 [바꾸기]" bar, and the
// original live-transcript overlay. Pure DOM helpers; persistence is the caller's (diarize-flow.js).

import { t } from '../i18n.js';

const ME = '나';

/** Display name of a speaker id ('S1' → '나'), falling back to the id itself. */
export function speakerName(speakers, id) {
  if (!id) return '';
  const s = (speakers || []).find(x => x && x.id === id);
  return (s && s.name) || id;
}

/** 0-based color slot for a speaker; "나" always gets the accent slot. */
export function speakerSlot(speakers, id) {
  const list = speakers || [];
  const s = list.find(x => x && x.id === id);
  if (s && s.name === ME) return 'me';
  const others = list.filter(x => x && x.name !== ME);
  const i = others.findIndex(x => x.id === id);
  return String(i < 0 ? 0 : i % 4);
}

export function hasSpeakers(meetingOrState) {
  return Array.isArray(meetingOrState?.speakers) && meetingOrState.speakers.length > 0;
}

/** <span class="transcript-speaker"> for a line, or null when the line has no speaker. */
export function makeSpeakerLabel(line, speakers) {
  if (!line || !line.speaker) return null;
  const el = document.createElement('span');
  el.className = 'transcript-speaker';
  el.dataset.speaker = line.speaker;
  el.dataset.slot = speakerSlot(speakers, line.speaker);
  el.textContent = speakerName(speakers, line.speaker);
  return el;
}

/** Refresh every speaker label under `root` after a swap / rename. */
export function refreshSpeakerLabels(root, speakers) {
  if (!root) return;
  root.querySelectorAll('.transcript-speaker[data-speaker]').forEach(el => {
    const id = el.dataset.speaker;
    el.textContent = speakerName(speakers, id);
    el.dataset.slot = speakerSlot(speakers, id);
  });
}

/**
 * The one-line speaker bar.
 *   2 speakers:  화자: [나] ↔ [상대]  [바꾸기]
 *   >2 speakers: 화자: [화자 1] [화자 2] [화자 3]  (tap a chip to rename it)
 * Plus an optional "원래 받아쓰기" link and extra action buttons (e.g. 노트 다시 만들기).
 * @param {HTMLElement} bar
 * @param {{ speakers: any[], onSwap?: () => void, onRename?: (id: string, name: string) => void,
 *   onShowLive?: (() => void) | null, extra?: HTMLElement[] }} opts
 */
export function renderSpeakerBar(bar, { speakers, onSwap, onRename, onShowLive, extra = [] }) {
  if (!bar) return;
  bar.innerHTML = '';
  const list = (speakers || []).filter(Boolean);
  if (list.length === 0) { bar.hidden = true; return; }
  bar.hidden = false;
  bar.classList.add('speaker-bar');

  const label = document.createElement('span');
  label.className = 'speaker-bar-label';
  label.textContent = t('speakers.label');
  bar.appendChild(label);

  const chips = document.createElement('span');
  chips.className = 'speaker-bar-chips';
  bar.appendChild(chips);

  const two = list.length === 2;
  list.forEach((s, i) => {
    if (two && i === 1) {
      const arrow = document.createElement('span');
      arrow.className = 'speaker-bar-arrow';
      arrow.textContent = '↔';
      arrow.setAttribute('aria-hidden', 'true');
      chips.appendChild(arrow);
    }
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'speaker-chip';
    chip.dataset.speaker = s.id;
    chip.dataset.slot = speakerSlot(list, s.id);
    chip.textContent = s.name || s.id;
    chip.title = t('speakers.rename_hint');
    chip.onclick = () => startRename(chip, s, onRename);
    chips.appendChild(chip);
  });

  const actions = document.createElement('span');
  actions.className = 'speaker-bar-actions';
  if (two && onSwap) {
    const swap = document.createElement('button');
    swap.type = 'button';
    swap.className = 'btn btn-xs speaker-bar-swap';
    swap.textContent = t('speakers.swap');
    swap.title = t('speakers.swap_hint');
    swap.onclick = () => onSwap();
    actions.appendChild(swap);
  }
  if (onShowLive) {
    const live = document.createElement('button');
    live.type = 'button';
    live.className = 'btn btn-xs btn-ghost speaker-bar-live';
    live.textContent = t('speakers.show_live');
    live.onclick = () => onShowLive();
    actions.appendChild(live);
  }
  extra.forEach(el => el && actions.appendChild(el));
  bar.appendChild(actions);
}

function startRename(chip, speaker, onRename) {
  if (!onRename || chip.dataset.editing) return;
  chip.dataset.editing = '1';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'speaker-chip-input';
  input.value = speaker.name || '';
  input.maxLength = 30;
  input.setAttribute('aria-label', t('speakers.rename_hint'));
  input.size = Math.max(4, Math.min(14, (speaker.name || '').length + 2));
  chip.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    const name = input.value.trim();
    delete chip.dataset.editing;
    input.replaceWith(chip);
    if (save && name && name !== speaker.name) onRename(speaker.id, name);
  };
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    // Keep the key here: the global Escape handler would close the viewer / sheet underneath.
    e.preventDefault();
    e.stopPropagation();
    finish(e.key === 'Enter');
  });
  input.addEventListener('blur', () => finish(true));
}

/** Read-only overlay with the original live transcript (kept as meeting.liveTranscript). */
export function showLiveTranscriptOverlay(lines, startTime) {
  document.querySelector('.live-transcript-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.className = 'modal-overlay live-transcript-overlay';
  const modal = document.createElement('div');
  modal.className = 'modal live-transcript-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');

  const header = document.createElement('div');
  header.className = 'modal-header';
  const h = document.createElement('h3');
  h.textContent = t('speakers.live_title');
  const close = document.createElement('button');
  close.className = 'btn btn-icon modal-close';
  close.type = 'button';
  close.innerHTML = '&times;';
  close.setAttribute('aria-label', t('speakers.close'));
  header.append(h, close);

  const body = document.createElement('div');
  body.className = 'modal-body live-transcript-body';
  const hint = document.createElement('p');
  hint.className = 'live-transcript-hint';
  hint.textContent = t('speakers.live_hint');
  body.appendChild(hint);
  const start = Number(startTime) || 0;
  (lines || []).forEach(l => {
    const row = document.createElement('div');
    row.className = 'transcript-line';
    const time = document.createElement('span');
    time.className = 'transcript-time';
    const ms = Math.max(0, (Number(l.timestamp) || start) - start);
    const s = Math.floor(ms / 1000);
    time.textContent = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
    const text = document.createElement('span');
    text.className = 'transcript-text';
    text.textContent = l.text || '';
    row.append(time, text);
    body.appendChild(row);
  });
  if (!(lines || []).length) {
    const empty = document.createElement('p');
    empty.className = 'text-muted';
    empty.textContent = t('speakers.live_empty');
    body.appendChild(empty);
  }

  modal.append(header, body);
  overlay.appendChild(modal);
  document.body.appendChild(overlay);
  // Capture phase: Escape closes only this overlay, not the viewer / sheet underneath.
  function onKey(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopImmediatePropagation();
    remove();
  }
  function remove() { overlay.remove(); document.removeEventListener('keydown', onKey, true); }
  document.addEventListener('keydown', onKey, true);
  close.onclick = remove;
  overlay.addEventListener('click', (e) => { if (e.target === overlay) remove(); });
  close.focus();
}
