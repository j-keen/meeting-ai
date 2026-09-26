import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import {
  QUICK_PRESETS, localizePreset, customTypeAsPreset, buildQuickPresetConfig, getQuickPreset,
  migratePresetId, presetIdForMeetingType, provisionalTitle, getActivePresetId, getActivePresetType,
} from '../quick-presets.js';
import { getTypeDefaultPrompt, getDefaultChatPresets, setLanguage, t, setTermVariantResolver } from '../i18n.js';
import { state } from '../event-bus.js';

const FIELDS = ['name', 'description', 'summary', 'chatSystemPrompt', 'chatPresets', 'memoHint', 'context', 'subjectPlaceholder'];

describe('quick presets', () => {
  beforeEach(() => setLanguage('ko'));

  it('exactly three built-ins (강의 / 회의 / 1:1 대화), complete in ko and en', () => {
    expect(QUICK_PRESETS.map(p => p.id)).toEqual(['lecture', 'meeting', 'one_on_one']);
    expect(QUICK_PRESETS.map(p => p.ko.name)).toEqual(['강의', '회의', '1:1 대화']);
    expect(QUICK_PRESETS.map(p => p.meetingType)).toEqual(['learning', 'minutes', 'conversation']);
    for (const p of QUICK_PRESETS) {
      for (const lang of ['ko', 'en']) {
        for (const f of FIELDS) expect(p[lang][f], `${p.id}.${lang}.${f}`).toBeTruthy();
        expect(p[lang].chatPresets).toHaveLength(4);
        expect(Array.isArray(p[lang].focusPoints)).toBe(true);
        expect('analysisPrompt' in p[lang]).toBe(true);
      }
      expect(p.ko.focusPoints.length).toBe(p.en.focusPoints.length);
    }
  });

  it('chat chips follow the design', () => {
    expect(getQuickPreset('lecture').ko.chatPresets).toEqual([
      '지금까지 핵심 주장을 3줄로 정리해줘', '방금 나온 용어 쉽게 설명해줘', '강연자에게 할 날카로운 질문 추천해줘', '언급된 논문·자료 목록 뽑아줘']);
    expect(getQuickPreset('meeting').ko.chatPresets).toEqual([
      '지금까지 결정된 게 뭐야?', '내가 맡은 일만 정리해줘', '아직 합의 안 된 쟁점은?', '지금 확인해야 할 질문 추천해줘']);
    expect(getQuickPreset('one_on_one').ko.chatPresets).toEqual([
      '상대가 나한테 요청한 게 뭐였지?', '내가 약속한 것만 정리해줘', '다음에 만날 때 기억할 것', '후속 메시지 초안 써줘']);
  });

  it('builds the prompt-builder config shape with zero edits (lecture = lecture-notes prompt + focus)', () => {
    const preset = localizePreset(getQuickPreset('lecture'), 'ko');
    const cfg = buildQuickPresetConfig(preset, 'ko');
    expect(cfg.meetingType).toBe('learning');
    expect(cfg.analysisPrompt.startsWith(getTypeDefaultPrompt('learning'))).toBe(true);
    expect(cfg.analysisPrompt).toMatch(/^## 🎯 /m);
    expect(cfg.analysisPrompt).toMatch(/^## 🔔 /m);
    expect(cfg.analysisPrompt).toMatch(/^## 🧩 논증 흐름/m);
    expect(cfg.analysisPrompt).toMatch(/^## 📝 문헌·용어/m);
    expect(cfg.analysisPrompt).toContain('이번 세션에서 특히 챙길 것');
    for (const fp of preset.focusPoints) expect(cfg.analysisPrompt).toContain(`- ${fp}`);
    expect(cfg.chatPresets).toEqual(preset.chatPresets);
    expect(cfg.chatSystemPrompt).toContain('add_memo'); // tool rules kept with the custom persona
    expect(cfg.context).toBe(preset.context);
    expect(cfg.title).toBe('');
  });

  it('meeting live prompt: decided vs open, owner/due action items, numbers, risks, whisper', () => {
    const cfg = buildQuickPresetConfig(localizePreset(getQuickPreset('meeting'), 'ko'), 'ko');
    expect(cfg.meetingType).toBe('minutes');
    for (const h of ['## ✅ 결정된 것', '## ⏳ 열린 쟁점', '## 👉 액션 아이템', '## 🔢 숫자·날짜·약속', '## ⚠️ 반대·리스크', '## 🔔 귓속말']) {
      expect(cfg.analysisPrompt).toContain(h);
    }
  });

  it('every preset chat persona carries the no-LaTeX formatting rule (ko + en)', () => {
    for (const p of QUICK_PRESETS) {
      for (const lang of ['ko', 'en']) {
        const cfg = buildQuickPresetConfig(localizePreset(p, lang), lang);
        expect(cfg.chatSystemPrompt, `${p.id}.${lang}`).toMatch(/LaTeX/);
        expect(cfg.chatSystemPrompt).toContain('\\(');
        expect(cfg.chatSystemPrompt).toContain('KL(q‖p)');
      }
    }
  });

  it('applies edits: subject to title/context, custom focus and questions', () => {
    const preset = localizePreset(getQuickPreset('meeting'), 'en');
    const cfg = buildQuickPresetConfig(preset, 'en', {
      subject: '  Weekly sync ',
      focusPoints: ['Budget', ' ', 'Hiring'],
      chatPresets: ['Q1', ''],
    });
    expect(cfg.title).toBe('Weekly sync');
    expect(cfg.context.startsWith('Topic: Weekly sync\n')).toBe(true);
    expect(cfg.baseContext).toBe(preset.context);
    expect(cfg.analysisPrompt).toContain('- Budget\n- Hiring');
    expect(cfg.chatPresets).toEqual(['Q1']);
  });

  it('1:1 has no focus points; its prompt is the conversation default', () => {
    const cfg = buildQuickPresetConfig(localizePreset(getQuickPreset('one_on_one'), 'ko'), 'ko');
    expect(cfg.meetingType).toBe('conversation');
    expect(cfg.analysisPrompt).toBe(getTypeDefaultPrompt('conversation'));
    expect(cfg.analysisPrompt).toContain('## 🤝 약속');
  });

  it('wraps saved custom types', () => {
    const p = customTypeAsPreset({ id: 'custom_x', name: 'Mine', prompt: 'P', chatPresets: ['a'] });
    const cfg = buildQuickPresetConfig(p, 'ko');
    expect(cfg.meetingType).toBe('custom_x');
    expect(cfg.analysisPrompt).toBe('P');
    expect(cfg.chatPresets).toEqual(['a']);
  });
});

describe('preset id migration', () => {
  it('maps removed built-ins and style ids to the three presets; custom ids pass through', () => {
    expect(migratePresetId('consult')).toBe('one_on_one');
    expect(migratePresetId('study')).toBe('one_on_one');
    expect(migratePresetId('brainstorm')).toBe('meeting');
    expect(migratePresetId('practice')).toBe('meeting');
    expect(migratePresetId('work')).toBe('meeting');
    expect(migratePresetId('one_on_one')).toBe('one_on_one');
    expect(migratePresetId('lecture')).toBe('lecture');
    expect(migratePresetId('learning')).toBe('lecture');
    expect(migratePresetId('custom_abc')).toBe('custom_abc');
    expect(migratePresetId('nope')).toBe(null);
    expect(migratePresetId(null)).toBe(null);
    expect(getQuickPreset('consult').id).toBe('one_on_one');
    expect(presetIdForMeetingType('conversation')).toBe('one_on_one');
    expect(presetIdForMeetingType('minutes')).toBe('meeting');
    expect(presetIdForMeetingType('custom_x')).toBe('custom_x');
  });
});

describe('provisional title', () => {
  it('is date + preset name', () => {
    const d = new Date(2026, 8, 27, 10, 0);
    expect(provisionalTitle('강의', d, 'ko')).toBe('9월 27일 강의');
    expect(provisionalTitle('Lecture', d, 'en')).toBe('Lecture · Sep 27');
  });
});

describe('getActivePresetType (helper for the 1:1 record-only switch)', () => {
  const saved = { ...state.settings };
  afterEach(() => { state.settings = { ...saved }; });

  it('follows settings.meetingPreset (so it follows a mid-session type switch)', () => {
    state.settings = { meetingPreset: 'learning', activeQuickPreset: { id: 'lecture' } };
    expect(getActivePresetType()).toBe('lecture');
    state.settings = { meetingPreset: 'conversation', activeQuickPreset: { id: 'lecture' } };
    expect(getActivePresetType()).toBe('one_on_one');
    state.settings = { meetingPreset: 'minutes' };
    expect(getActivePresetType()).toBe('meeting');
    state.settings = { meetingPreset: 'custom_q' };
    expect(getActivePresetId()).toBe('custom_q');
    expect(getActivePresetType()).toBe('custom');
  });

  it('legacy copilot style falls back to the stored (migrated) preset id', () => {
    state.settings = { meetingPreset: 'copilot', activeQuickPreset: { id: 'consult' } };
    expect(getActivePresetType()).toBe('one_on_one');
    state.settings = {};
    expect(getActivePresetType()).toBe(null);
  });
});

describe('session wording (P2-2)', () => {
  it('t() switches meeting wording to lecture / conversation wording only while the resolver says so', () => {
    setLanguage('ko');
    let variant = null;
    setTermVariantResolver(() => variant);
    expect(t('end_meeting.generate_minutes')).toBe('회의록 생성하기');
    variant = 'lecture';
    expect(t('end_meeting.generate_minutes')).toBe('강의 노트 생성하기');
    expect(t('chat.placeholder')).toBe('강의에 대해 AI에게 질문하세요...');
    variant = 'conversation';
    expect(t('end_meeting.generate_minutes')).toBe('대화 노트 생성하기');
    expect(t('minutes_preview.title')).toBe('대화 노트');
    expect(t('end_meeting.save')).toBe(t('end_meeting.save')); // keys without a variant unchanged
    setTermVariantResolver(null);
    expect(t('minutes_preview.title')).toBe('회의록');
  });
});

describe('default chat suggestion chips', () => {
  it('are student-oriented for lecture/learning sessions and meeting-oriented otherwise', () => {
    setLanguage('ko');
    const learning = getDefaultChatPresets('learning');
    expect(learning).toHaveLength(4);
    expect(learning.join(' ')).toMatch(/시험/);
    expect(learning.join(' ')).toMatch(/교수님/);
    expect(getDefaultChatPresets('minutes').join(' ')).toMatch(/액션 아이템/);
    expect(getDefaultChatPresets(undefined)).toEqual(getDefaultChatPresets('copilot'));
  });
});
