import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../gemini-api.js', () => ({
  callGeminiGuarded: vi.fn(),
  isAiAvailable: vi.fn(() => true),
  UsageLimitError: class UsageLimitError extends Error {},
}));

import { callGeminiGuarded } from '../gemini-api.js';
import { setAiLanguage } from '../i18n.js';
import { state } from '../event-bus.js';
import { saveSettings } from '../storage.js';
import { generateFinalMinutes, importantMarksBlock } from '../ai.js';
import { levelFromRms, rmsOf, getMicLevel, noteSpeechActivity, setLevelAnalyser, clearLevelAnalyser, hasLiveLevel } from '../mic-level.js';
import { isOneOnOneType, isOneOnOneSession, currentSessionType } from '../session-type.js';
import {
  makeMaterial, buildMaterialsBlock, addMaterial, removeMaterial, withMaterials, materialLabel,
  MAX_MATERIAL_CHARS, MAX_MATERIALS,
} from '../session-materials.js';
import { formatPocketClock, shouldShowPocket, markerMemos } from '../pocket-mode.js';

const reply = text => ({ candidates: [{ content: { parts: [{ text }] } }] });
const lastBody = () => callGeminiGuarded.mock.calls.at(-1)[1];
const userText = body => body.contents.map(c => c.parts.map(p => p.text).join('')).join('\n');

beforeEach(() => {
  callGeminiGuarded.mockReset();
  setAiLanguage('ko');
  state.settings = {};
  state.attachedMaterials = [];
  try { localStorage.clear(); } catch { /* no storage */ }
});

describe('mic level', () => {
  it('maps RMS to a 0..1 dB meter', () => {
    expect(levelFromRms(0)).toBe(0);
    expect(levelFromRms(NaN)).toBe(0);
    expect(levelFromRms(1)).toBe(1);
    expect(levelFromRms(0.001)).toBe(0); // -60 dBFS
    expect(levelFromRms(0.01)).toBeCloseTo(0.4, 5); // -40 dBFS
  });

  it('computes RMS of a block', () => {
    expect(rmsOf(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5, 6);
    expect(rmsOf([])).toBe(0);
  });

  it('falls back to a decaying pulse from transcript activity when no analyser exists', () => {
    clearLevelAnalyser();
    expect(hasLiveLevel()).toBe(false);
    noteSpeechActivity(1000);
    expect(getMicLevel(1000)).toBeGreaterThan(0.5);
    expect(getMicLevel(1600)).toBeLessThan(getMicLevel(1000));
    expect(getMicLevel(5000)).toBe(0);
  });

  it('reads the registered analyser (same capture graph, no second mic)', () => {
    const node = { fftSize: 4, getFloatTimeDomainData: (buf) => buf.set([1, -1, 1, -1]) };
    setLevelAnalyser(node);
    expect(hasLiveLevel()).toBe(true);
    expect(getMicLevel()).toBe(1);
    clearLevelAnalyser({}); // someone else's node: ignored
    expect(hasLiveLevel()).toBe(true);
    clearLevelAnalyser(node);
    expect(hasLiveLevel()).toBe(false);
  });
});

describe('session type (1:1 gate)', () => {
  it('recognizes 1:1 type ids', () => {
    expect(isOneOnOneType('one_on_one')).toBe(true);
    expect(isOneOnOneType('lecture')).toBe(false);
    expect(isOneOnOneType(null)).toBe(false);
  });

  it('falls back to the active quick preset while its prompt is still in use', () => {
    state.settings = { meetingPreset: 'minutes', customPrompt: 'P', activeQuickPreset: { id: 'one_on_one', name: '1:1', prompt: 'P' } };
    expect(currentSessionType()).toBe('one_on_one');
    expect(isOneOnOneSession()).toBe(true);
    // The user changed the style afterwards: the stale preset no longer counts.
    state.settings.customPrompt = 'other';
    expect(currentSessionType()).toBe('minutes');
    expect(isOneOnOneSession()).toBe(false);
  });

  it('reads the persisted activeQuickPreset when settings were rebuilt without it', () => {
    saveSettings({ activeQuickPreset: { id: 'one_on_one', prompt: 'P' } });
    state.settings = { meetingPreset: 'minutes', customPrompt: 'P' };
    expect(isOneOnOneSession()).toBe(true);
  });
});

describe('자료 붙이기 (materials)', () => {
  it('normalizes pasted text and labels it by its first line', () => {
    const m = makeMaterial('\r\n  선형대수 강의계획서\r\n\r\n\r\n\r\n1주차: 벡터  ');
    expect(m.label).toBe('선형대수 강의계획서');
    expect(m.text).toBe('선형대수 강의계획서\n\n1주차: 벡터');
    expect(makeMaterial('   \n ')).toBeNull();
    expect(materialLabel('a'.repeat(40), 10)).toHaveLength(10);
  });

  it('caps one item at MAX_MATERIAL_CHARS', () => {
    const m = makeMaterial('x'.repeat(MAX_MATERIAL_CHARS + 50));
    expect(m.text).toHaveLength(MAX_MATERIAL_CHARS);
    expect(m.truncated).toBe(true);
  });

  it('builds a labelled background block that shares the budget', () => {
    const a = makeMaterial('안건\n' + 'a'.repeat(5000));
    const b = makeMaterial('슬라이드\n' + 'b'.repeat(100));
    const block = buildMaterialsBlock([a, b], 2000, 'ko');
    expect(block).toContain('[첨부 자료');
    expect(block).toContain('녹취록(실제 발언)이 아님');
    expect(block).toContain('1. 안건');
    expect(block).toContain('2. 슬라이드');
    expect(block).toContain('…(이하 생략)');
    expect(block.length).toBeLessThan(2600);
    expect(buildMaterialsBlock([], 2000)).toBe('');
  });

  it('adds / removes on the session state and appends to a context', () => {
    const m = addMaterial('회의 안건: 3분기 예산');
    expect(state.attachedMaterials).toHaveLength(1);
    expect(withMaterials('Topic: X', 'analysis', 'ko')).toMatch(/^Topic: X\n\n\[첨부 자료/);
    expect(withMaterials('', 'chat', 'en')).toMatch(/^\[Attached materials/);
    removeMaterial(m.id);
    expect(state.attachedMaterials).toHaveLength(0);
    expect(withMaterials('Topic: X', 'analysis', 'ko')).toBe('Topic: X');
  });

  it('keeps at most MAX_MATERIALS items (oldest dropped)', () => {
    for (let i = 0; i < MAX_MATERIALS + 2; i++) addMaterial(`item ${i}`);
    expect(state.attachedMaterials).toHaveLength(MAX_MATERIALS);
    expect(state.attachedMaterials[0].label).toBe('item 2');
  });
});

describe('pocket mode helpers', () => {
  it('formats the big timer', () => {
    expect(formatPocketClock(0)).toBe('0:00');
    expect(formatPocketClock(65_000)).toBe('1:05');
    expect(formatPocketClock(3_723_000)).toBe('1:02:03');
    expect(formatPocketClock(-5)).toBe('0:00');
  });

  it('shows only while recording a 1:1 session that the user has not peeked away from', () => {
    expect(shouldShowPocket({ phase: 'recording', oneOnOne: true, peeked: false })).toBe(true);
    expect(shouldShowPocket({ phase: 'recording', oneOnOne: true, peeked: true })).toBe(false);
    expect(shouldShowPocket({ phase: 'paused', oneOnOne: true, peeked: false })).toBe(false);
    expect(shouldShowPocket({ phase: 'recording', oneOnOne: false, peeked: false })).toBe(false);
  });

  it('finds marker memos', () => {
    expect(markerMemos([{ text: 'a' }, { text: '⭐', important: true }])).toHaveLength(1);
  });
});

describe('final document: 중요 표시 markers', () => {
  const t0 = new Date('2026-09-27T14:00:00').getTime();
  const transcript = [
    { text: '다음 주까지 견적서 보내주실 수 있죠?', timestamp: t0 },
    { text: '네, 금요일까지 보내드릴게요.', timestamp: t0 + 60_000 },
  ];

  it('lists markers in their own block with a highlight rule, not as plain memos', async () => {
    callGeminiGuarded.mockResolvedValue(reply('# 대화 노트\n본문'));
    await generateFinalMinutes({
      transcript,
      meetingPreset: 'minutes',
      memos: [
        { text: '가격 다시 확인', timestamp: t0 + 30_000 },
        { text: '⭐ 중요 표시', timestamp: t0 + 60_000, important: true },
      ],
    });
    const text = userText(lastBody());
    expect(text).toContain('[중요 표시');
    expect(text).toMatch(/- ⭐ \S*\s?\d{1,2}:\d{2}/);
    expect(text).toContain('"⭐ "로 시작');
    expect(text).toContain('가격 다시 확인');
    expect(text.match(/⭐ 중요 표시/g) || []).toHaveLength(0); // the marker memo text itself is not repeated
  });

  it('adds nothing when there are no markers', async () => {
    callGeminiGuarded.mockResolvedValue(reply('# 회의록'));
    await generateFinalMinutes({ transcript, meetingPreset: 'minutes', memos: [{ text: 'm', timestamp: t0 }] });
    expect(userText(lastBody())).not.toContain('[중요 표시');
  });

  it('has an English variant', () => {
    expect(importantMarksBlock([{ timestamp: t0 }], 'en')).toContain('[Important marks');
  });
});
