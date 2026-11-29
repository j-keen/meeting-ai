// launcher.js - Start screen (#launcherModal) with 3 modes:
//   1. Auto (default) — start right away; AI detects lecture / meeting / 1:1 automatically
//   2. Situation — pick a preset chip (강의 / 회의 / 1:1 대화 / custom / +)
//   3. Deep Help — pick base situation + what AI should help with (goal chips + custom note)
//                  with one-click "Save as preset" and link to full 5-step Deep Setup.

import { state, emit } from './event-bus.js';
import { t, getDateLocale, getAiLanguage } from './i18n.js';
import { listMeetings, addCustomType } from './storage.js';
import { showTranscriptIdle, showAiIdle, showChatIdle, showToast, registerModalCloseHook } from './ui.js';
import { promptDialog } from './ui/dialogs.js';
import { openPromptBuilder } from './prompt-builder.js';
import { openDeepSetup } from './deep-setup.js';
import { HELP_GOALS, buildQuickPresetConfig } from './quick-presets.js';
import {
  renderPresetChips, findPreset, getStartPresetId, setStartPresetId,
  getStartMode, setStartMode, startWithPreset,
  presetLabelFor, openPresetEditor, deleteCustomPreset,
} from './quick-start.js';
import { runMicQuickCheck } from './stt-cloud.js';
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

  let mode = getStartMode(); // 'auto' | 'preset' | 'deep' (B1)
  let selectedPreset = getStartPresetId();
  let deepBaseId = 'auto';
  const selectedGoals = new Set();

  const actions = $('#startChipActions');
  const hideActions = () => { if (actions) { actions.hidden = true; actions.innerHTML = ''; } };

  const quickGoalInput = $('#startQuickGoalInput');
  if (quickGoalInput) quickGoalInput.value = '';
  const deepCustomInput = $('#startDeepCustomGoal');
  if (deepCustomInput) deepCustomInput.value = '';
  const micStatusEl = $('#startMicStatus');
  if (micStatusEl) { micStatusEl.hidden = true; micStatusEl.textContent = ''; }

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
        if (selectedPreset === preset.id) selectedPreset = getStartPresetId();
        if (deepBaseId === preset.id) deepBaseId = 'auto';
        render();
      }
    };
    actions.querySelector('[data-act="close"]').onclick = hideActions;
  };

  const selectPreset = (id, e) => {
    selectedPreset = id;
    setStartPresetId(id);
    hideActions();
    render();
    if (e && e.detail === 0) $('#btnLauncherRecord')?.focus();
  };

  function renderDeepBaseChips() {
    const container = $('#startDeepBaseChips');
    if (!container) return;
    renderPresetChips(container, {
      selectedId: deepBaseId,
      onSelect: (id) => {
        deepBaseId = id;
        renderDeepBaseChips();
      },
    });
    // Prepend Auto option for Deep Help base
    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = 'start-chip' + (deepBaseId === 'auto' ? ' is-selected' : '');
    autoBtn.setAttribute('role', 'radio');
    autoBtn.setAttribute('aria-checked', String(deepBaseId === 'auto'));
    autoBtn.dataset.presetId = 'auto';
    autoBtn.textContent = t('start.mode_auto_short');
    autoBtn.addEventListener('click', () => {
      deepBaseId = 'auto';
      renderDeepBaseChips();
    });
    container.prepend(autoBtn);
  }

  function renderHelpGoalChips() {
    const container = $('#startHelpGoalChips');
    if (!container) return;
    const lang = getAiLanguage() === 'ko' ? 'ko' : 'en';
    container.innerHTML = '';
    HELP_GOALS.forEach((g) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const active = selectedGoals.has(g.id);
      btn.className = 'start-help-chip' + (active ? ' is-selected' : '');
      btn.setAttribute('aria-pressed', String(active));
      btn.textContent = g[lang].label;
      btn.addEventListener('click', () => {
        if (selectedGoals.has(g.id)) selectedGoals.delete(g.id);
        else selectedGoals.add(g.id);
        renderHelpGoalChips();
      });
      container.appendChild(btn);
    });
  }

  function render() {
    // 1. Mode tabs
    modal.querySelectorAll('#startModeTabs .start-mode-tab').forEach((tab) => {
      const isActive = tab.dataset.mode === mode;
      tab.classList.toggle('is-active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });

    const presetSec = $('#startPresetSection');
    const deepSec = $('#startDeepSection');
    const quickRow = $('#startQuickGoalRow');
    const desc = $('#startPresetDesc');

    if (presetSec) presetSec.hidden = mode !== 'preset';
    if (deepSec) deepSec.hidden = mode !== 'deep';
    if (quickRow) quickRow.hidden = mode === 'deep';

    if (mode === 'auto') {
      const autoP = findPreset('auto');
      if (desc) desc.textContent = autoP?.description || t('start.mode_auto_desc');
    } else if (mode === 'preset') {
      renderPresetChips($('#startPresetChips'), {
        selectedId: selectedPreset,
        onSelect: selectPreset,
        onAdd: () => { closeLauncher(); openPromptBuilder(); },
        onLongPress: showActions,
      });
      const preset = findPreset(selectedPreset);
      if (desc) desc.textContent = preset ? (preset.description || t('start.my_preset')) : '';
    } else {
      if (desc) desc.textContent = t('start.mode_deep_desc');
      renderDeepBaseChips();
      renderHelpGoalChips();
    }
  }

  // Bind mode tab clicks
  modal.querySelectorAll('#startModeTabs .start-mode-tab').forEach((tab) => {
    tab.onclick = () => {
      const nextMode = tab.dataset.mode;
      if (!nextMode || nextMode === mode) return;
      mode = nextMode;
      setStartMode(mode);
      hideActions();
      render();
    };
  });

  // Save deep-help combination as a custom preset (B4)
  const saveDeepBtn = $('#btnStartSaveDeepPreset');
  if (saveDeepBtn) {
    saveDeepBtn.onclick = async () => {
      const customGoal = deepCustomInput?.value?.trim() || '';
      if (selectedGoals.size === 0 && !customGoal) {
        showToast(t('start.deep_select_first'), 'warning');
        return;
      }
      const lang = getAiLanguage() === 'ko' ? 'ko' : 'en';
      const basePreset = findPreset(deepBaseId) || findPreset('auto');
      const suggested = customGoal
        ? customGoal.slice(0, 20)
        : `${basePreset.name} · ${HELP_GOALS.filter(g => selectedGoals.has(g.id)).map(g => g[lang].label).slice(0, 2).join('/')}`;
      const name = await promptDialog({
        title: t('start.deep_save_preset'),
        message: t('start.deep_save_prompt'),
        defaultValue: suggested,
      });
      if (!name || !name.trim()) return;
      const cfg = buildQuickPresetConfig(basePreset, lang, {
        helpGoals: [...selectedGoals],
        customGoal,
      });
      const saved = addCustomType({
        name: name.trim(),
        description: customGoal || HELP_GOALS.filter(g => selectedGoals.has(g.id)).map(g => g[lang].label).join(' · '),
        prompt: cfg.analysisPrompt,
        chatSystemPrompt: cfg.chatSystemPrompt,
        chatPresets: cfg.chatPresets,
        memoHint: cfg.memoHint,
        context: cfg.context,
      });
      emit('customTypes:change');
      selectedPreset = saved.id;
      setStartPresetId(saved.id);
      showToast(t('start.saved'), 'success');
      render();
    };
  }

  // Link to full 5-step Deep Setup (Q3 A)
  const openDeepSetupBtn = $('#btnStartOpenDeepSetup');
  if (openDeepSetupBtn) {
    openDeepSetupBtn.onclick = () => {
      closeLauncher();
      openDeepSetup();
    };
  }

  // Mini mic & 24kHz cloud STT check (B5)
  const micCheckBtn = $('#btnStartMicCheck');
  if (micCheckBtn) {
    micCheckBtn.onclick = async () => {
      micCheckBtn.disabled = true;
      if (micStatusEl) {
        micStatusEl.hidden = false;
        micStatusEl.className = 'start-mic-status';
        micStatusEl.textContent = t('start.mic_checking');
      }
      const res = await runMicQuickCheck();
      micCheckBtn.disabled = false;
      if (!micStatusEl) return;
      if (!res.ok) {
        micStatusEl.className = 'start-mic-status is-error';
        micStatusEl.textContent = t('start.mic_check_fail', { reason: res.error || 'denied' });
      } else {
        const khz = (res.sampleRate / 1000).toFixed(1).replace(/\.0$/, '');
        const levelTxt = res.peakLevel > 0.01 ? t('start.mic_signal_ok') : t('start.mic_signal_quiet');
        const cloudTxt = res.cloudOk ? t('start.mic_cloud_ok') : t('start.mic_cloud_fallback');
        micStatusEl.className = 'start-mic-status is-ok';
        micStatusEl.textContent = t('start.mic_check_ok', { khz, level: levelTxt, cloud: cloudTxt });
      }
    };
  }

  hideActions();
  render();
  renderRecent();

  $('#btnLauncherRecord').onclick = () => {
    setStartMode(mode);
    const quickGoal = quickGoalInput?.value?.trim() || '';
    const deepGoal = deepCustomInput?.value?.trim() || '';
    closeLauncher();
    if (mode === 'auto') {
      startWithPreset('auto', quickGoal ? { customGoal: quickGoal } : {});
    } else if (mode === 'preset') {
      startWithPreset(selectedPreset, quickGoal ? { customGoal: quickGoal } : {});
    } else {
      startWithPreset(deepBaseId, {
        helpGoals: [...selectedGoals],
        customGoal: deepGoal,
      });
    }
  };
  $('#btnStartHistory').onclick = () => {
    closeLauncher();
    $('#btnHistory')?.click();
    const history = $('#historyModal');
    if (history) history.dataset.origin = 'launcher';
  };
  $('#btnStartSettings').onclick = () => { closeLauncher(); $('#btnSettings')?.click(); };

  // Keyboard: 1-9 select a chip (in preset mode), Enter records, Esc closes (one handler at a time).
  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  keyHandler = (e) => {
    if (modal.hidden) return;
    const otherOpen = Array.from(document.querySelectorAll('.modal-overlay:not([hidden])'))
      .some(m => m !== modal);
    if (otherOpen) return;
    if (e.target.matches?.('input, textarea, select, [contenteditable]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-9]$/.test(e.key) && mode === 'preset') {
      const chip = $('#startPresetChips')?.querySelectorAll('.start-chip[data-preset-id]')[Number(e.key) - 1];
      if (chip) { e.preventDefault(); selectPreset(chip.dataset.presetId); }
    } else if (e.key === 'Enter') {
      if (e.target.closest?.('button, a[href], summary, [role="button"]')) return;
      e.preventDefault();
      $('#btnLauncherRecord').click();
    } else if (e.key === 'Escape') {
      closeLauncher({ showIdle: true });
    }
  };
  document.addEventListener('keydown', keyHandler);

  if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
    requestAnimationFrame(() => $('#btnLauncherRecord')?.focus({ preventScroll: true }));
  }
}
