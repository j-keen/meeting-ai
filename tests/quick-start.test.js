import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../ui.js', () => ({ showToast: vi.fn(), showChatWaiting: vi.fn() }));
vi.mock('../ui/dialogs.js', () => ({ confirmDialog: vi.fn(async () => true) }));

import { state, on } from '../event-bus.js';
import { setLanguage, setAiLanguage } from '../i18n.js';
import { saveSettings, loadSettings, addCustomType } from '../storage.js';
import {
  getStartPresetId, setStartPresetId, presetConfig, applyPresetConfig, switchSessionType,
  renderPresetChips, presetLabelFor, deleteCustomPreset,
} from '../quick-start.js';

const events = [];
on('sessionType:change', d => events.push(['type', d]));
on('analysis:rerunFresh', () => events.push(['rerun']));

beforeEach(() => {
  localStorage.clear();
  setLanguage('ko');
  setAiLanguage('ko');
  events.length = 0;
  state.settings = {};
  state.phase = 'idle';
  state.transcript = [];
  state.memos = [];
  state.chatHistory = [];
  state.meetingTitle = '';
  state.provisionalTitle = '';
  state.minutesPromptConfig = { referenceDoc: '', basePromptOverride: '', userInstruction: '' };
  document.body.innerHTML = '<input id="meetingTitleInput"><span id="memoPlaceholder"></span><button id="sessionTypeChip" hidden><span class="session-type-chip-label"></span></button>';
});

describe('start preset memory', () => {
  it('defaults to 강의, migrates old stored ids, and remembers the last pick', () => {
    expect(getStartPresetId()).toBe('lecture');
    saveSettings({ activeQuickPreset: { id: 'brainstorm' } });
    expect(getStartPresetId()).toBe('meeting');
    setStartPresetId('one_on_one');
    expect(getStartPresetId()).toBe('one_on_one');
    saveSettings({ startPresetId: 'custom_gone' }); // deleted custom preset → next candidate
    expect(getStartPresetId()).toBe('meeting');
  });

  it('presetConfig carries the provisional "9월 27일 강의" title', () => {
    const cfg = presetConfig('lecture', new Date(2026, 8, 27));
    expect(cfg.title).toBe('9월 27일 강의');
    expect(cfg.meetingType).toBe('learning');
  });

  it('labels saved sessions by type', () => {
    expect(presetLabelFor('learning')).toBe('강의');
    expect(presetLabelFor('conversation')).toBe('1:1 대화');
    const ct = addCustomType({ name: '논문 세미나', prompt: 'P' });
    expect(presetLabelFor(ct.id)).toBe('논문 세미나');
  });
});

describe('chips', () => {
  it('render built-ins + customs as radios, the selected one checked, plus an add chip', () => {
    addCustomType({ name: 'Mine', prompt: 'P' });
    const el = document.createElement('div');
    const picked = [];
    renderPresetChips(el, { selectedId: 'meeting', onSelect: id => picked.push(id), onAdd: () => picked.push('+'), onLongPress: () => {} });
    const chips = [...el.querySelectorAll('.start-chip')];
    expect(chips.map(c => c.textContent)).toEqual(['강의', '회의', '1:1 대화', 'Mine', '']);
    expect(el.querySelector('[aria-checked="true"]').dataset.presetId).toBe('meeting');
    chips[2].click();
    chips[4].click();
    expect(picked).toEqual(['one_on_one', '+']);
  });

  it('deleting the remembered custom preset falls back to the default', async () => {
    const ct = addCustomType({ name: 'Mine', prompt: 'P' });
    setStartPresetId(ct.id);
    expect(await deleteCustomPreset({ id: ct.id, name: 'Mine' })).toBe(true);
    expect(getStartPresetId()).toBe('lecture');
  });
});

describe('in-recording type switch', () => {
  function startLecture() {
    const cfg = presetConfig('lecture', new Date(2026, 8, 27));
    applyPresetConfig(cfg);
    state.meetingTitle = state.provisionalTitle = cfg.title;
    state.phase = 'recording';
    state.meetingStartTime = new Date(2026, 8, 27, 10).getTime();
  }

  it('applies the new preset, keeps pasted material in the context, re-runs the analysis fresh', () => {
    startLecture();
    state.transcript = [{ text: 'a', timestamp: 1 }];
    state.settings.meetingContext += '\n[자료] 7주차 강의계획서';
    state.minutesPromptConfig.docKind = 'conversation';
    expect(switchSessionType('meeting')).toBe(true);
    expect(state.settings.meetingPreset).toBe('minutes');
    expect(state.settings.chatPresets[0]).toBe('지금까지 결정된 게 뭐야?');
    expect(state.settings.meetingContext).toContain('[자료] 7주차 강의계획서');
    expect(state.settings.meetingContext).toContain('회의.');
    expect(state.settings.meetingContext).not.toContain('강의/세미나');
    expect(state.meetingTitle).toBe('9월 27일 회의');
    expect(document.querySelector('#meetingTitleInput').value).toBe('9월 27일 회의');
    expect(state.minutesPromptConfig.docKind).toBe(''); // final document follows the type again
    expect(events).toEqual([['type', { presetId: 'meeting', type: 'meeting' }], ['rerun']]);
    expect(loadSettings().startPresetId).toBe('lecture'); // a one-off switch keeps the start screen's chip
    expect(document.querySelector('#sessionTypeChip').hidden).toBe(false);
    expect(document.querySelector('.session-type-chip-label').textContent).toBe('회의');
  });

  it('switching to 1:1 does not re-run the analysis; a user-edited title is kept; same type is a no-op', () => {
    startLecture();
    state.transcript = [{ text: 'a', timestamp: 1 }];
    state.meetingTitle = '변분 추론 7강';
    expect(switchSessionType('lecture')).toBe(false);
    expect(switchSessionType('one_on_one')).toBe(true);
    expect(state.settings.meetingPreset).toBe('conversation');
    expect(state.meetingTitle).toBe('변분 추론 7강');
    expect(events).toEqual([['type', { presetId: 'one_on_one', type: 'one_on_one' }]]);
  });
});
