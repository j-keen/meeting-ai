import { describe, it, expect, beforeEach } from 'vitest';
import { resampleFloat32 } from '../stt-cloud.js';
import { extractDetectedKind, getFinalDocKind } from '../ai.js';
import { AUTO_PRESET, HELP_GOALS, buildHelpFocusLines, buildQuickPresetConfig, localizePreset, getQuickPreset } from '../quick-presets.js';
import { getStartMode, setStartMode, findPreset, presetConfig } from '../quick-start.js';
import { state } from '../event-bus.js';
import { setLanguage, setAiLanguage } from '../i18n.js';

describe('mobile STT & 3-mode start features', () => {
  beforeEach(() => {
    localStorage.clear();
    setLanguage('ko');
    setAiLanguage('ko');
    state.autoDetectedKind = null;
  });

  it('resampleFloat32 downsamples 48kHz to 24kHz cleanly and preserves 24kHz as no-op', () => {
    const src24 = new Float32Array([0.1, 0.2, 0.3, 0.4]);
    expect(resampleFloat32(src24, 24000, 24000)).toBe(src24);

    const src48 = new Float32Array(480);
    for (let i = 0; i < src48.length; i++) src48[i] = Math.sin(i * 0.1);
    const out = resampleFloat32(src48, 48000, 24000);
    expect(out.length).toBe(240);
    expect(out[0]).toBeCloseTo(src48[0], 5);
  });

  it('extractDetectedKind parses and strips Auto-mode HTML comment marker', () => {
    const raw = '<!-- detected: lecture -->\n## 🎯 지금 핵심\n고유값 분해 설명';
    const { kind, text } = extractDetectedKind(raw);
    expect(kind).toBe('lecture');
    expect(text).toBe('## 🎯 지금 핵심\n고유값 분해 설명');
    expect(extractDetectedKind('## 일반 노트')).toEqual({ kind: null, text: '## 일반 노트' });
  });

  it('getFinalDocKind resolves auto mode from detectedKind / state.autoDetectedKind', () => {
    expect(getFinalDocKind('auto', [], '', 'lecture')).toBe('lecture');
    expect(getFinalDocKind('auto', [], '', 'conversation')).toBe('conversation');
    state.autoDetectedKind = 'lecture';
    expect(getFinalDocKind('auto')).toBe('lecture');
    state.autoDetectedKind = null;
    expect(getFinalDocKind('auto')).toBe('meeting');
  });

  it('buildHelpFocusLines and buildQuickPresetConfig merge deep-help goals and custom goal', () => {
    const lines = buildHelpFocusLines(['questions', 'risks'], '견적 비교해줘', 'ko');
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe('견적 비교해줘');

    const autoCfg = buildQuickPresetConfig(localizePreset(AUTO_PRESET, 'ko'), 'ko', {
      helpGoals: ['actions'],
      customGoal: '마감일 체크',
    });
    expect(autoCfg.meetingType).toBe('auto');
    expect(autoCfg.analysisPrompt).toContain('마감일 체크');
    expect(autoCfg.analysisPrompt).toContain(HELP_GOALS.find(g => g.id === 'actions').ko.prompt);
  });

  it('startMode defaults to auto and remembers last selection (B1)', () => {
    expect(getStartMode()).toBe('auto');
    setStartMode('deep');
    expect(getStartMode()).toBe('deep');
    setStartMode('preset');
    expect(getStartMode()).toBe('preset');
    expect(findPreset('auto')?.id).toBe('auto');
    expect(getQuickPreset('auto')?.id).toBe('auto');
    const cfg = presetConfig('auto', new Date(2026, 10, 30), { customGoal: '핵심만' });
    expect(cfg.meetingType).toBe('auto');
    expect(cfg.analysisPrompt).toContain('핵심만');
  });
});
