// launcher.js - Start screen (#launcherModal).
//
// Phone-first: 기록 · 설정 on top, preset chips ([강의] [회의] [1:1 대화] [custom…] [+]),
// a one-line description of the selected preset, one big "녹음 시작" button, and the
// three most recent sessions. Tapping a chip only selects it (remembered for next
// time); the button records immediately with it. Laptop: the same pieces in two
// columns; 1-9 select a chip, Enter starts.

import { state, emit } from './event-bus.js';
import { t, getDateLocale } from './i18n.js';
import { listMeetings } from './storage.js';
import { showTranscriptIdle, showAiIdle, showChatIdle, registerModalCloseHook } from './ui.js';
import { openPromptBuilder } from './prompt-builder.js';
import {
  renderPresetChips, findPreset, getStartPresetId, setStartPresetId, startWithPreset,
  presetLabelFor, openPresetEditor, deleteCustomPreset,
} from './quick-start.js';
import { escapeHtml } from './utils.js';

const $ = (sel) => document.querySelector(sel);
const RECENT_COUNT = 3;

let keyHandler = null;

function closeLauncher({ showIdle = false } = {}) {
  const modal = $('#launcherModal');
  if (modal) modal.hidden = true;
  if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
  if (showIdle && !state.isRecording) {
    showTranscriptIdle();
    showAiIdle();
    showChatIdle();
  }
}

function shortDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return getDateLocale() === 'ko-KR' ? `${d.getMonth() + 1}/${d.getDate()}` : d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric' });
}

function renderRecent() {
  const list = $('#startRecentList');
  if (!list) return;
  let meetings = [];
  try { meetings = listMeetings().slice(0, RECENT_COUNT); } catch { meetings = []; }
  list.innerHTML = '';
  if (!meetings.length) {
    list.innerHTML = `<li class="start-recent-empty">${escapeHtml(t('start.recent_empty'))}</li>`;
    return;
  }
  meetings.forEach(m => {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'start-recent-item';
    const meta = [shortDate(m.startTime || m.createdAt), presetLabelFor(m.preset)].filter(Boolean).join(' ');
    btn.innerHTML = `
      <span class="start-recent-meta">${escapeHtml(meta)}</span>
      <span class="start-recent-title">${escapeHtml(m.title || t('history.untitled'))}</span>
      <svg class="icon-16 start-recent-chevron" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`;
    btn.addEventListener('click', () => {
      closeLauncher();
      emit('meeting:view', { id: m.id, from: 'launcher' });
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
}

export function showLauncherModal() {
  const modal = $('#launcherModal');
  if (!modal) return;
  registerModalCloseHook?.('launcherModal', () => closeLauncher({ showIdle: true }));
  modal.hidden = false;

  let selected = getStartPresetId();
  const actions = $('#startChipActions');
  const hideActions = () => { if (actions) { actions.hidden = true; actions.innerHTML = ''; } };

  // Long-press a custom chip → inline 수정 / 삭제 row under the chips
  const showActions = (preset) => {
    if (!actions) return;
    actions.innerHTML = `
      <span class="start-chip-actions-name">${escapeHtml(preset.name)}</span>
      <button type="button" class="start-chip-action" data-act="edit">${escapeHtml(t('start.edit'))}</button>
      <button type="button" class="start-chip-action start-chip-action-danger" data-act="delete">${escapeHtml(t('start.delete'))}</button>
      <button type="button" class="start-chip-action-close" data-act="close" aria-label="${escapeHtml(t('a11y.close'))}">&times;</button>`;
    actions.hidden = false;
    actions.querySelector('[data-act="edit"]').onclick = () => {
      hideActions();
      openPresetEditor(preset.id, { onSaved: render });
    };
    actions.querySelector('[data-act="delete"]').onclick = async () => {
      hideActions();
      if (await deleteCustomPreset(preset)) {
        if (selected === preset.id) selected = getStartPresetId();
        render();
      }
    };
    actions.querySelector('[data-act="close"]').onclick = hideActions;
  };

  const select = (id, e) => {
    selected = id;
    setStartPresetId(id);
    hideActions();
    render();
    // Keyboard activation: move on to the record button so the next Enter starts
    if (e && e.detail === 0) $('#btnLauncherRecord')?.focus();
  };

  function render() {
    renderPresetChips($('#startPresetChips'), {
      selectedId: selected,
      onSelect: select,
      onAdd: () => { closeLauncher(); openPromptBuilder(); },
      onLongPress: showActions,
    });
    const preset = findPreset(selected);
    const desc = $('#startPresetDesc');
    if (desc) desc.textContent = preset ? (preset.description || t('start.my_preset')) : '';
  }

  hideActions();
  render();
  renderRecent();

  $('#btnLauncherRecord').onclick = () => {
    closeLauncher();
    startWithPreset(selected);
  };
  $('#btnStartHistory').onclick = () => {
    closeLauncher();
    $('#btnHistory')?.click();
    // Closing 기록 comes back here (see closeModal in ui.js)
    const history = $('#historyModal');
    if (history) history.dataset.origin = 'launcher';
  };
  $('#btnStartSettings').onclick = () => { closeLauncher(); $('#btnSettings')?.click(); };

  // Keyboard: 1-9 select a chip, Enter records, Esc closes (one handler at a time).
  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  keyHandler = (e) => {
    if (modal.hidden) return;
    // Ignore when another modal is open above the launcher (e.g. preset editor)
    const otherOpen = Array.from(document.querySelectorAll('.modal-overlay:not([hidden])'))
      .some(m => m !== modal);
    if (otherOpen) return;
    if (e.target.matches?.('input, textarea, select, [contenteditable]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-9]$/.test(e.key)) {
      const chip = $('#startPresetChips')?.querySelectorAll('.start-chip[data-preset-id]')[Number(e.key) - 1];
      if (chip) { e.preventDefault(); select(chip.dataset.presetId); }
    } else if (e.key === 'Enter') {
      // A focused control (chip, recent item, top buttons) handles its own Enter.
      if (e.target.closest?.('button, a[href], summary, [role="button"]')) return;
      e.preventDefault();
      $('#btnLauncherRecord').click();
    } else if (e.key === 'Escape') {
      closeLauncher({ showIdle: true });
    }
  };
  document.addEventListener('keydown', keyHandler);

  // Laptop: Enter starts right away; phones don't need focus (no keyboard to pop).
  if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
    requestAnimationFrame(() => $('#btnLauncherRecord')?.focus({ preventScroll: true }));
  }
}
