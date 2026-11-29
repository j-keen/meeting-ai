// launcher.js - Minimal start screen (#launcherModal):
//   1. Single chip row: [자동] [강의] [회의] [1:1 대화] [custom…] [+]
//   2. One-line description + big Record button
//   3. Collapsible "뭘 도와줄까요? (선택) ▾" drawer for deep help goals, custom request,
//      saving as a preset, or opening full Deep Setup (attendees & files).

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

  // Remembered choice: 'auto' by default, or the last chosen situation/custom preset
  let selected = getStartMode() === 'auto' ? 'auto' : getStartPresetId();
  const selectedGoals = new Set();

  const actions = $('#startChipActions');
  const hideActions = () => { if (actions) { actions.hidden = true; actions.innerHTML = ''; } };

  const drawer = $('#startHelpDrawer');
  if (drawer) drawer.open = false;
  const customInput = $('#startDeepCustomGoal');
  if (customInput) customInput.value = '';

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
        if (selected === preset.id) selected = 'auto';
        render();
      }
    };
    actions.querySelector('[data-act="close"]').onclick = hideActions;
  };

  const select = (id, e) => {
    selected = id;
    if (id === 'auto') {
      setStartMode('auto');
    } else {
      setStartMode('preset');
      setStartPresetId(id);
    }
    hideActions();
    render();
    if (e && e.detail === 0) $('#btnLauncherRecord')?.focus();
  };

  function updateHelpSummary() {
    const el = $('#startHelpSummaryText');
    if (!el) return;
    const lang = getAiLanguage() === 'ko' ? 'ko' : 'en';
    const labels = HELP_GOALS.filter(g => selectedGoals.has(g.id)).map(g => g[lang].label);
    const custom = customInput?.value?.trim();
    if (custom) labels.push(custom.length > 16 ? custom.slice(0, 16) + '…' : custom);
    if (!labels.length) {
      el.textContent = t('start.help_drawer_label');
    } else if (labels.length === 1) {
      el.textContent = `${t('start.help_drawer_selected')}: ${labels[0]}`;
    } else {
      el.textContent = `${t('start.help_drawer_selected')}: ${labels[0]} +${labels.length - 1}`;
    }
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
        updateHelpSummary();
      });
      container.appendChild(btn);
    });
  }

  function render() {
    const chipsEl = $('#startPresetChips');
    renderPresetChips(chipsEl, {
      selectedId: selected,
      onSelect: select,
      onAdd: () => { closeLauncher(); openPromptBuilder(); },
      onLongPress: showActions,
    });
    // Single chip row: prepend [자동] right in front of [강의] [회의] [1:1] [custom…] [+]
    if (chipsEl) {
      const autoBtn = document.createElement('button');
      autoBtn.type = 'button';
      const isAuto = selected === 'auto';
      autoBtn.className = 'start-chip' + (isAuto ? ' is-selected' : '');
      autoBtn.setAttribute('role', 'radio');
      autoBtn.setAttribute('aria-checked', String(isAuto));
      autoBtn.dataset.presetId = 'auto';
      autoBtn.textContent = t('start.mode_auto_short');
      autoBtn.title = '1';
      autoBtn.addEventListener('click', (e) => select('auto', e));
      chipsEl.prepend(autoBtn);
    }
    const preset = findPreset(selected);
    const desc = $('#startPresetDesc');
    if (desc) desc.textContent = preset ? (preset.description || t('start.my_preset')) : '';
    renderHelpGoalChips();
    updateHelpSummary();
  }

  if (customInput) {
    customInput.oninput = updateHelpSummary;
    customInput.onkeydown = (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        $('#btnLauncherRecord')?.click();
      }
    };
  }

  // Save current combination as a custom preset
  const saveDeepBtn = $('#btnStartSaveDeepPreset');
  if (saveDeepBtn) {
    saveDeepBtn.onclick = async () => {
      const customGoal = customInput?.value?.trim() || '';
      if (selectedGoals.size === 0 && !customGoal) {
        showToast(t('start.deep_select_first'), 'warning');
        return;
      }
      const lang = getAiLanguage() === 'ko' ? 'ko' : 'en';
      const basePreset = findPreset(selected) || findPreset('auto');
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
      selected = saved.id;
      setStartMode('preset');
      setStartPresetId(saved.id);
      showToast(t('start.saved'), 'success');
      render();
    };
  }

  // Link to full 5-step Deep Setup (attendees & reference files)
  const openDeepSetupBtn = $('#btnStartOpenDeepSetup');
  if (openDeepSetupBtn) {
    openDeepSetupBtn.onclick = () => {
      closeLauncher();
      openDeepSetup();
    };
  }

  hideActions();
  render();
  renderRecent();

  $('#btnLauncherRecord').onclick = () => {
    const customGoal = customInput?.value?.trim() || '';
    const helpGoals = [...selectedGoals];
    closeLauncher();
    startWithPreset(selected, { helpGoals, customGoal });
  };
  $('#btnStartHistory').onclick = () => {
    closeLauncher();
    $('#btnHistory')?.click();
    const history = $('#historyModal');
    if (history) history.dataset.origin = 'launcher';
  };
  $('#btnStartSettings').onclick = () => { closeLauncher(); $('#btnSettings')?.click(); };

  // Keyboard: 1-9 select a chip, Enter records, Esc closes (one handler at a time).
  if (keyHandler) document.removeEventListener('keydown', keyHandler);
  keyHandler = (e) => {
    if (modal.hidden) return;
    const otherOpen = Array.from(document.querySelectorAll('.modal-overlay:not([hidden])'))
      .some(m => m !== modal);
    if (otherOpen) return;
    if (e.target.matches?.('input, textarea, select, [contenteditable]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-9]$/.test(e.key)) {
      const chip = $('#startPresetChips')?.querySelectorAll('.start-chip[data-preset-id]')[Number(e.key) - 1];
      if (chip) { e.preventDefault(); select(chip.dataset.presetId); }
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
