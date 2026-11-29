// quick-start.js - Preset UI shared by the start screen (launcher.js) and the recording
// screen: preset chips (built-in 강의/회의/1:1 대화 + custom), the remembered start preset,
// applying a preset to the session, the in-recording "강의 ▾" type switch, and the
// custom-preset editor (long-press a custom chip → 수정/삭제).

import { state, on, emit } from './event-bus.js';
import { t, getAiLanguage, refreshTermVariants } from './i18n.js';
import { loadCustomTypes, loadSettings, saveSettings, updateCustomType, deleteCustomType } from './storage.js';
import { escapeHtml } from './utils.js';
import { showToast, showChatWaiting } from './ui.js';
import { confirmDialog } from './ui/dialogs.js';
import {
  QUICK_PRESETS, AUTO_PRESET, DEFAULT_PRESET_ID, localizePreset, customTypeAsPreset, buildQuickPresetConfig,
  migratePresetId, presetIdForMeetingType, provisionalTitle, getActivePresetId, getActivePresetType,
} from './quick-presets.js';

const $ = (sel) => document.querySelector(sel);
const LONG_PRESS_MS = 550;

// ===== Preset list =====
/** Built-in presets (localized) followed by the user's saved custom presets. */
export function listQuickPresets() {
  const lang = getAiLanguage();
  const builtIns = QUICK_PRESETS.map(p => localizePreset(p, lang));
  let customs = [];
  try { customs = loadCustomTypes().map(customTypeAsPreset); } catch { customs = []; }
  return [...builtIns, ...customs];
}

/** A preset by id (old built-in ids are migrated; 'auto' resolves to AUTO_PRESET); null when missing. */
export function findPreset(id) {
  const mid = migratePresetId(id);
  if (!mid) return null;
  if (mid === 'auto') return localizePreset(AUTO_PRESET, getAiLanguage());
  return listQuickPresets().find(p => p.id === mid) || null;
}

/** Remembered start screen mode: 'auto' (default) | 'preset' | 'deep' (B1). */
export function getStartMode() {
  try {
    const saved = loadSettings() || {};
    if (['auto', 'preset', 'deep'].includes(saved.startMode)) return saved.startMode;
  } catch { /* ignore */ }
  return 'auto';
}

export function setStartMode(mode) {
  if (!['auto', 'preset', 'deep'].includes(mode)) return;
  try { saveSettings({ startMode: mode }); } catch { /* ignore */ }
}

/** Short type label for a saved meeting's style id ("강의", "회의", a custom preset name). */
export function presetLabelFor(meetingType) {
  const p = findPreset(presetIdForMeetingType(meetingType));
  return p ? p.name : '';
}

// ===== Remembered start preset (the chip selected on the start screen) =====
export function getStartPresetId() {
  let saved = {};
  try { saved = loadSettings() || {}; } catch { saved = {}; }
  const candidates = [saved.startPresetId, saved.activeQuickPreset?.id, presetIdForMeetingType(saved.meetingPreset)];
  for (const c of candidates) {
    const id = migratePresetId(c);
    if (id && findPreset(id)) return id;
  }
  return DEFAULT_PRESET_ID;
}

export function setStartPresetId(id) {
  try { saveSettings({ startPresetId: id }); } catch { /* storage unavailable */ }
}

// ===== Applying a preset =====
/** Session config for a preset id (including 'auto'), with provisional title and optional deep-help edits. */
export function presetConfig(id, date = new Date(), edits = {}) {
  const preset = findPreset(id);
  if (!preset) return null;
  const lang = getAiLanguage() === 'ko' ? 'ko' : 'en';
  const config = buildQuickPresetConfig(preset, lang, edits);
  if (!config.title) config.title = provisionalTitle(preset.name, date, lang);
  return config;
}

/**
 * Put a preset config into the live settings (analysis prompt, chat persona + chips,
 * context, memo hint) and remember it for next time. Every channel is written, so no
 * earlier style leaks into this session.
 */
export function applyPresetConfig(config, { remember = true } = {}) {
  const s = state.settings;
  s.meetingPreset = config.meetingType;
  s.customPrompt = config.analysisPrompt;
  s.chatSystemPrompt = config.chatSystemPrompt || '';
  s.chatPresets = config.chatPresets?.length ? config.chatPresets : null;
  s.meetingContext = config.context || '';
  s.activeQuickPreset = { id: config.presetId, name: config.name, prompt: config.analysisPrompt };
  try {
    saveSettings({
      meetingPreset: s.meetingPreset,
      customPrompt: s.customPrompt,
      chatSystemPrompt: s.chatSystemPrompt,
      chatPresets: s.chatPresets,
      meetingContext: config.baseContext || '',
      activeQuickPreset: s.activeQuickPreset,
      // A mid-session type switch is a one-off: it must not change the start screen's chip.
      ...(remember ? { startPresetId: config.presetId } : {}),
    });
  } catch { /* storage unavailable: applies to this session only */ }
  const ph = $('#memoPlaceholder');
  if (ph && config.memoHint) ph.textContent = config.memoHint;
  // The final document follows the session type again (drops a "remake as …" choice)
  if (state.minutesPromptConfig) state.minutesPromptConfig.docKind = '';
}

/** Start recording right away with a preset or 'auto' (plus optional deep-help edits). */
export function startWithPreset(id, edits = {}) {
  const config = presetConfig(id, new Date(), edits) || presetConfig(DEFAULT_PRESET_ID, new Date(), edits);
  if (id === 'auto') state.autoDetectedKind = null;
  state.sessionHelpGoals = Array.isArray(edits.helpGoals) ? [...edits.helpGoals] : [];
  emit('quickPreset:start', config);
}

// ===== Preset chips =====
function attachLongPress(el, onLongPress) {
  let timer = null;
  let fired = false;
  const clear = () => { clearTimeout(timer); timer = null; };
  el.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    fired = false;
    clear();
    timer = setTimeout(() => { fired = true; timer = null; navigator.vibrate?.(15); onLongPress(); }, LONG_PRESS_MS);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => el.addEventListener(ev, clear));
  // Right-click on desktop; Android also fires contextmenu on long-press
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    clear();
    if (!fired) { fired = true; onLongPress(); }
  });
  // The click that ends a long-press must not also select the chip
  el.addEventListener('click', (e) => {
    if (fired) { e.preventDefault(); e.stopImmediatePropagation(); fired = false; }
  }, true);
}

/**
 * Render preset chips (radio-like buttons) into `container`.
 * opts: selectedId, onSelect(id, event), onAdd() (adds a "+" chip), onLongPress(preset)
 * (custom chips only). Returns the rendered presets.
 */
export function renderPresetChips(container, { selectedId, onSelect, onAdd, onLongPress } = {}) {
  if (!container) return [];
  const presets = listQuickPresets();
  container.innerHTML = '';
  presets.forEach((p, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'start-chip' + (p.builtIn ? '' : ' start-chip-custom');
    btn.setAttribute('role', 'radio');
    const selected = p.id === selectedId;
    btn.setAttribute('aria-checked', String(selected));
    btn.classList.toggle('is-selected', selected);
    btn.dataset.presetId = p.id;
    btn.textContent = p.name;
    const hints = [];
    if (i < 9) hints.push(String(i + 1));
    if (!p.builtIn && onLongPress) hints.push(t('start.custom_hint'));
    if (hints.length) btn.title = hints.join(' · ');
    btn.addEventListener('click', (e) => onSelect?.(p.id, e));
    if (!p.builtIn && onLongPress) attachLongPress(btn, () => onLongPress(p));
    container.appendChild(btn);
  });
  if (onAdd) {
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'start-chip start-chip-add';
    add.setAttribute('aria-label', t('start.add_preset'));
    add.title = t('start.add_preset');
    add.innerHTML = '<svg class="icon-16" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>';
    add.addEventListener('click', () => onAdd());
    container.appendChild(add);
  }
  return presets;
}

// ===== Custom preset editor (long-press → 수정) =====
export function openPresetEditor(id, { onSaved } = {}) {
  const ct = loadCustomTypes().find(c => c.id === id);
  if (!ct) return;
  $('#presetEditModal')?.remove();
  const modal = document.createElement('div');
  modal.className = 'modal-overlay';
  modal.id = 'presetEditModal';
  modal.innerHTML = `
    <div class="modal preset-edit-sheet" role="dialog" aria-modal="true" aria-labelledby="presetEditTitle">
      <div class="modal-header">
        <h3 id="presetEditTitle" data-dialog-title>${escapeHtml(t('start.edit_title'))}</h3>
        <button class="btn btn-icon" type="button" data-act="close" aria-label="${escapeHtml(t('dialog.cancel'))}">&times;</button>
      </div>
      <div class="modal-body preset-edit-body">
        <label class="preset-edit-field"><span>${escapeHtml(t('start.field_name'))}</span>
          <input type="text" class="preset-edit-input" data-f="name" maxlength="40" value="${escapeHtml(ct.name || '')}"></label>
        <label class="preset-edit-field"><span>${escapeHtml(t('start.field_desc'))}</span>
          <input type="text" class="preset-edit-input" data-f="description" maxlength="80" value="${escapeHtml(ct.description || '')}"></label>
        <label class="preset-edit-field"><span>${escapeHtml(t('start.field_chips'))}</span>
          <textarea class="preset-edit-input" data-f="chatPresets" rows="4">${escapeHtml((ct.chatPresets || []).join('\n'))}</textarea></label>
        <label class="preset-edit-field"><span>${escapeHtml(t('start.field_prompt'))}</span>
          <textarea class="preset-edit-input preset-edit-prompt" data-f="prompt" rows="8">${escapeHtml(ct.prompt || '')}</textarea></label>
      </div>
      <div class="preset-edit-actions">
        <button class="btn" type="button" data-act="close">${escapeHtml(t('dialog.cancel'))}</button>
        <button class="btn btn-primary" type="button" data-act="save">${escapeHtml(t('dialog.save'))}</button>
      </div>
    </div>`;
  document.body.appendChild(modal);
  const field = (f) => modal.querySelector(`[data-f="${f}"]`);
  const close = () => { modal.remove(); document.removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  document.addEventListener('keydown', onKey, true);
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  modal.querySelectorAll('[data-act="close"]').forEach(b => b.addEventListener('click', close));
  modal.querySelector('[data-act="save"]').addEventListener('click', () => {
    const name = field('name').value.trim();
    if (!name) { field('name').focus(); return; }
    updateCustomType(id, {
      name,
      description: field('description').value.trim(),
      chatPresets: field('chatPresets').value.split('\n').map(s => s.trim()).filter(Boolean),
      prompt: field('prompt').value,
    });
    emit('customTypes:change');
    showToast(t('start.saved'), 'success');
    close();
    onSaved?.();
  });
  requestAnimationFrame(() => field('name').focus());
}

/** Ask, then delete a custom preset. Resolves true when deleted. */
export async function deleteCustomPreset(preset) {
  const ok = await confirmDialog({ message: t('start.delete_confirm', { name: preset.name }), confirmText: t('start.delete'), danger: true });
  if (!ok) return false;
  deleteCustomType(preset.id);
  let saved = {};
  try { saved = loadSettings() || {}; } catch { /* ignore */ }
  if (saved.startPresetId === preset.id) setStartPresetId(DEFAULT_PRESET_ID);
  emit('customTypes:change');
  showToast(t('start.deleted'), 'success');
  return true;
}

// ===== In-recording type switch: header chip "강의 ▾" → sheet with the same chips =====
function typeSwitchVisible() {
  return (state.phase === 'recording' || state.phase === 'paused') && state.source !== 'loaded';
}

export function updateSessionTypeChip() {
  const chip = $('#sessionTypeChip');
  if (!chip) return;
  const show = typeSwitchVisible();
  chip.hidden = !show;
  if (!show) return;
  const activeId = getActivePresetId();
  let name = findPreset(activeId)?.name || state.settings?.activeQuickPreset?.name || '—';
  if (activeId === 'auto') {
    const kind = state.autoDetectedKind;
    const kindMap = { lecture: 'lecture', meeting: 'meeting', conversation: 'one_on_one' };
    const detectedName = kind && kindMap[kind] ? findPreset(kindMap[kind])?.name : '';
    name = detectedName ? `${t('start.mode_auto_short')} · ${detectedName}` : t('start.mode_auto_short');
  }
  const label = chip.querySelector('.session-type-chip-label');
  if (label) label.textContent = name;
  chip.setAttribute('aria-label', t('session_type.aria', { name }));
}

function openTypeSheet() {
  const modal = $('#sessionTypeModal');
  if (!modal) return;
  const chipsEl = $('#sessionTypeChips');
  renderPresetChips(chipsEl, {
    selectedId: getActivePresetId(),
    onSelect: (id) => {
      modal.hidden = true;
      switchSessionType(id);
    },
  });
  // Prepend Auto chip so the user can switch back to Auto mid-session (A7)
  if (chipsEl) {
    const autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = 'start-chip' + (getActivePresetId() === 'auto' ? ' is-selected' : '');
    autoBtn.setAttribute('role', 'radio');
    autoBtn.setAttribute('aria-checked', String(getActivePresetId() === 'auto'));
    autoBtn.dataset.presetId = 'auto';
    autoBtn.textContent = t('start.mode_auto_short');
    autoBtn.addEventListener('click', () => {
      modal.hidden = true;
      switchSessionType('auto');
    });
    chipsEl.prepend(autoBtn);
  }
  // Inline mid-session help-goal override input (A7)
  let helpBox = modal.querySelector('#sessionTypeHelpBox');
  if (!helpBox) {
    helpBox = document.createElement('div');
    helpBox.id = 'sessionTypeHelpBox';
    helpBox.className = 'type-sheet-help';
    helpBox.innerHTML = `
      <input type="text" id="sessionTypeHelpInput" class="start-quick-input" placeholder="${escapeHtml(t('start.quick_goal_placeholder'))}">
      <button type="button" class="btn btn-sm btn-primary" id="btnSessionTypeHelpApply">${escapeHtml(t('dialog.save'))}</button>
    `;
    modal.querySelector('.type-sheet-hint')?.before(helpBox);
    helpBox.querySelector('#btnSessionTypeHelpApply')?.addEventListener('click', () => {
      const val = helpBox.querySelector('#sessionTypeHelpInput')?.value?.trim() || '';
      state.analysisContext = val;
      modal.hidden = true;
      if (state.transcript?.length || state.memos?.length) emit('analysis:rerunFresh');
      showToast(t('start.goal_applied'), 'success');
    });
  }
  const helpInput = helpBox.querySelector('#sessionTypeHelpInput');
  if (helpInput) helpInput.value = state.analysisContext || '';
  modal.hidden = false;
  requestAnimationFrame(() => modal.querySelector('.start-chip[aria-checked="true"]')?.focus());
}

/**
 * Change the running session's type: apply the new preset (prompt, chat persona + chips,
 * context, wording), keep any material the user added to the context, and — unless the
 * new type is record-only (1:1) — re-run the analysis over the whole transcript.
 * The final document follows the type at the end. Returns true when the type changed.
 */
export function switchSessionType(id) {
  if (!id || id === getActivePresetId()) return false;
  const config = presetConfig(id);
  if (!config) return false;

  // Swap only the preset's own background line; keep anything else in the context.
  const oldBase = String(findPreset(getActivePresetId())?.context || '').trim();
  const current = state.settings.meetingContext || '';
  let context = config.baseContext;
  if (current && current !== oldBase) {
    context = oldBase && current.includes(oldBase) ? current.replace(oldBase, config.baseContext) : current;
  }
  const wasProvisional = state.provisionalTitle && state.meetingTitle === state.provisionalTitle;
  applyPresetConfig({ ...config, context }, { remember: false });

  if (wasProvisional) {
    state.meetingTitle = state.provisionalTitle = provisionalTitle(config.name, new Date(state.meetingStartTime || Date.now()), getAiLanguage() === 'ko' ? 'ko' : 'en');
    const input = $('#meetingTitleInput');
    if (input) input.value = state.meetingTitle;
  }

  refreshTermVariants();
  if (!state.chatHistory?.length && state.phase !== 'idle') showChatWaiting();
  updateSessionTypeChip();
  const type = getActivePresetType();
  emit('sessionType:change', { presetId: id, type });
  if (type !== 'one_on_one' && (state.transcript?.length || state.memos?.length)) {
    emit('analysis:rerunFresh');
  }
  showToast(t('session_type.switched', { name: config.name }), 'success');
  return true;
}

export function initQuickStart() {
  const chip = $('#sessionTypeChip');
  chip?.addEventListener('click', openTypeSheet);
  on('session:transition', () => updateSessionTypeChip());
  on('customTypes:change', () => updateSessionTypeChip());
  on('auto:detected', () => updateSessionTypeChip());

  // AI preset builder saved a new preset → it becomes the selected chip (optionally starts)
  on('preset:saved', ({ id, start } = {}) => {
    if (!id) return;
    setStartPresetId(id);
    if (start && state.phase === 'idle') startWithPreset(id);
    else if (state.phase === 'idle') emit('launcher:open');
  });
}
