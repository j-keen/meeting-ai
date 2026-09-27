// session-materials.js - "자료 붙이기": syllabus / agenda / slide text the user pastes before or
// during a session. Stored on state.attachedMaterials (saved with the meeting), shown as small
// removable "첨부 자료" chips above the chat input, and fed as background context to the next
// live analysis, every chat turn and the final document. Replaces the pre-meeting prep wizard.

import { state, on, emit } from './event-bus.js';
import { t } from './i18n.js';

export const MAX_MATERIAL_CHARS = 20000;   // per pasted item
export const MAX_MATERIALS = 8;
/** Context budgets (chars) per consumer: live analysis runs often, so it gets the least. */
export const MATERIAL_BUDGET = { analysis: 6000, chat: 12000, minutes: 12000 };

const $ = (sel) => document.querySelector(sel);

function newId() {
  return 'mat_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/** Short chip label: first non-empty line, trimmed. */
export function materialLabel(text, max = 24) {
  const first = String(text || '').split('\n').map(s => s.trim()).find(Boolean) || '';
  return first.length > max ? first.slice(0, max - 1) + '…' : first;
}

/** Normalize a pasted text into a material record, or null when empty. Pure. */
export function makeMaterial(text, now = Date.now()) {
  const clean = String(text || '').replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (!clean) return null;
  const body = clean.length > MAX_MATERIAL_CHARS ? clean.slice(0, MAX_MATERIAL_CHARS) : clean;
  return { id: newId(), label: materialLabel(body), text: body, addedAt: now, truncated: clean.length > MAX_MATERIAL_CHARS };
}

/**
 * The context block for a consumer. Items share the budget evenly (newest last); an item over
 * its share is cut with a marker. Returns '' when there is nothing attached. Pure.
 */
export function buildMaterialsBlock(materials, maxChars, lang = 'ko') {
  const list = (materials || []).filter(m => m && m.text);
  if (!list.length || !(maxChars > 0)) return '';
  const header = lang === 'ko'
    ? '[첨부 자료 — 사용자가 붙인 강의계획서·안건·슬라이드 등. 배경 참고용이며 녹취록(실제 발언)이 아님. 용어·고유명사 표기와 구조 파악에 활용]'
    : '[Attached materials — syllabus / agenda / slides pasted by the user. Background reference only, NOT part of the transcript. Use for terms, names and structure]';
  const share = Math.max(400, Math.floor(maxChars / list.length));
  const cut = lang === 'ko' ? '…(이하 생략)' : '…(truncated)';
  const parts = list.map((m, i) => {
    const body = m.text.length > share ? m.text.slice(0, share) + '\n' + cut : m.text;
    return `--- ${i + 1}. ${m.label || ''} ---\n${body}`;
  });
  const footer = lang === 'ko' ? '[첨부 자료 끝]' : '[End of attached materials]';
  return `${header}\n${parts.join('\n\n')}\n${footer}`;
}

/** Current session's materials block for `kind` ('analysis' | 'chat' | 'minutes'). */
export function sessionMaterialsBlock(kind = 'analysis', lang = 'ko') {
  return buildMaterialsBlock(state.attachedMaterials, MATERIAL_BUDGET[kind] || MATERIAL_BUDGET.analysis, lang);
}

/** Append the materials block to a context string. */
export function withMaterials(context, kind, lang) {
  const block = sessionMaterialsBlock(kind, lang);
  if (!block) return context || '';
  return context ? `${context}\n\n${block}` : block;
}

export function addMaterial(text) {
  const m = makeMaterial(text);
  if (!m) return null;
  if (!Array.isArray(state.attachedMaterials)) state.attachedMaterials = [];
  if (state.attachedMaterials.length >= MAX_MATERIALS) state.attachedMaterials.shift();
  state.attachedMaterials.push(m);
  emit('materials:changed');
  return m;
}

export function removeMaterial(id) {
  const before = (state.attachedMaterials || []).length;
  state.attachedMaterials = (state.attachedMaterials || []).filter(m => m.id !== id);
  if (state.attachedMaterials.length !== before) emit('materials:changed');
}

// ===== UI =====
let sheet = null;
let viewing = null; // id of the material opened from its chip (edit in place), or null = new

function buildSheet() {
  sheet = document.createElement('div');
  sheet.className = 'modal-overlay mat-overlay';
  sheet.id = 'materialsModal';
  sheet.hidden = true;
  sheet.innerHTML = `
    <div class="modal mat-sheet">
      <div class="mat-head">
        <h2 class="mat-title" data-dialog-title></h2>
        <p class="mat-desc"></p>
      </div>
      <textarea class="mat-textarea" id="materialsText" rows="10"></textarea>
      <div class="mat-meta">
        <label class="btn btn-sm mat-file-btn">
          <span class="mat-file-label"></span>
          <input type="file" class="a11y-visually-hidden mat-file-input" accept=".txt,.md,.csv,.json,.html,.xml,.log,.yaml,.yml">
        </label>
        <span class="mat-count"></span>
      </div>
      <div class="mat-actions">
        <button type="button" class="btn mat-remove" hidden></button>
        <span class="mat-spacer"></span>
        <button type="button" class="btn mat-cancel"></button>
        <button type="button" class="btn btn-primary mat-save"></button>
      </div>
    </div>`;
  document.body.appendChild(sheet);
  const ta = sheet.querySelector('.mat-textarea');
  const count = () => {
    const n = ta.value.trim().length;
    sheet.querySelector('.mat-count').textContent = n
      ? t('materials.count', { n: n.toLocaleString() }) + (n > MAX_MATERIAL_CHARS ? ' · ' + t('materials.too_long', { n: MAX_MATERIAL_CHARS.toLocaleString() }) : '')
      : '';
    sheet.querySelector('.mat-save').disabled = !n;
  };
  ta.addEventListener('input', count);
  // A text file (syllabus, agenda) fills the textarea; saving it works like a paste.
  sheet.querySelector('.mat-file-input').addEventListener('change', (e) => {
    const input = /** @type {HTMLInputElement} */ (e.target);
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      ta.value = ta.value.trim() ? `${ta.value.trim()}

${text}` : text;
      count();
      ta.focus();
    };
    reader.readAsText(file);
  });
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
  sheet.querySelector('.mat-cancel').addEventListener('click', closeSheet);
  sheet.querySelector('.mat-remove').addEventListener('click', () => {
    if (viewing) removeMaterial(viewing);
    closeSheet();
  });
  sheet.querySelector('.mat-save').addEventListener('click', () => {
    const text = ta.value;
    if (viewing) removeMaterial(viewing);
    const m = addMaterial(text);
    closeSheet();
    if (m) emit('toast', { message: t(state.phase === 'recording' ? 'materials.added_live' : 'materials.added'), type: 'success' });
  });
  sheet._count = count;
}

export function openMaterialsSheet(id = null) {
  if (!sheet) buildSheet();
  viewing = id;
  const existing = id ? (state.attachedMaterials || []).find(m => m.id === id) : null;
  sheet.querySelector('.mat-title').textContent = t(existing ? 'materials.edit_title' : 'materials.title');
  sheet.querySelector('.mat-desc').textContent = t('materials.desc');
  const ta = sheet.querySelector('.mat-textarea');
  ta.placeholder = t('materials.placeholder');
  sheet.querySelector('.mat-file-label').textContent = t('materials.from_file');
  ta.value = existing ? existing.text : '';
  sheet.querySelector('.mat-cancel').textContent = t('materials.cancel');
  sheet.querySelector('.mat-save').textContent = t(existing ? 'materials.update' : 'materials.save');
  const rm = sheet.querySelector('.mat-remove');
  rm.textContent = t('materials.remove');
  rm.hidden = !existing;
  sheet._count();
  sheet.hidden = false;
  requestAnimationFrame(() => ta.focus());
}

function closeSheet() {
  if (sheet) sheet.hidden = true;
  viewing = null;
}

export function renderMaterialChips() {
  const row = $('#materialChips');
  if (!row) return;
  const list = state.attachedMaterials || [];
  row.innerHTML = '';
  row.hidden = list.length === 0;
  list.forEach(m => {
    const chip = document.createElement('span');
    chip.className = 'mat-chip';
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'mat-chip-open';
    open.title = t('materials.chip_title');
    open.innerHTML = '<svg class="icon-14" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg>';
    const label = document.createElement('span');
    label.textContent = `${t('materials.chip')} · ${m.label}`;
    open.appendChild(label);
    open.addEventListener('click', () => openMaterialsSheet(m.id));
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'mat-chip-remove';
    rm.setAttribute('aria-label', t('materials.remove_one', { name: m.label }));
    rm.title = t('materials.remove');
    rm.textContent = '×';
    rm.addEventListener('click', () => removeMaterial(m.id));
    chip.append(open, rm);
    row.appendChild(chip);
  });
}

export function initSessionMaterials() {
  if (!Array.isArray(state.attachedMaterials)) state.attachedMaterials = [];
  $('#btnPasteMaterial')?.addEventListener('click', () => openMaterialsSheet());
  on('materials:changed', renderMaterialChips);
  // reset / loadMeeting / draft recovery replace state.attachedMaterials
  on('session:transition', renderMaterialChips);
  renderMaterialChips();
}
