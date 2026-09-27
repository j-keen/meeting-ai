import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../gemini-api.js', () => ({
  callGeminiGuarded: vi.fn(),
  isAiAvailable: vi.fn(() => true),
  UsageLimitError: class UsageLimitError extends Error {},
}));

import { callGeminiGuarded } from '../gemini-api.js';
import { setAiLanguage, setLanguage } from '../i18n.js';
import { generateFinalMinutes } from '../ai.js';
import {
  speakerName, speakerSlot, makeSpeakerLabel, refreshSpeakerLabels, renderSpeakerBar,
} from '../ui/speakers.js';
import { formatEstimate, progressText, isLectureMeeting, isNoteStale } from '../ui/diarize-flow.js';

const reply = text => ({ candidates: [{ content: { parts: [{ text }] } }] });
const lastBody = () => callGeminiGuarded.mock.calls.at(-1)[1];
const userText = body => body.contents.map(c => c.parts.map(p => p.text).join('')).join('\n');

const TWO = [{ id: 'S1', name: '나' }, { id: 'S2', name: '상대' }];
const THREE = [{ id: 'S1', name: '화자 1' }, { id: 'S2', name: '화자 2' }, { id: 'S3', name: '화자 3' }];

beforeEach(() => {
  callGeminiGuarded.mockReset();
  setAiLanguage('ko');
  try { setLanguage('ko'); } catch { /* ignore */ }
  document.body.innerHTML = '';
});

describe('speaker labels', () => {
  it('maps ids to names and falls back to the id', () => {
    expect(speakerName(TWO, 'S2')).toBe('상대');
    expect(speakerName(TWO, 'S9')).toBe('S9');
    expect(speakerName(null, '')).toBe('');
  });

  it('gives "나" the accent slot and cycles the others', () => {
    expect(speakerSlot(TWO, 'S1')).toBe('me');
    expect(speakerSlot(TWO, 'S2')).toBe('0');
    expect(speakerSlot(THREE, 'S3')).toBe('2');
  });

  it('builds a label only for lines with a speaker and refreshes after a swap', () => {
    expect(makeSpeakerLabel({ text: 'x' }, TWO)).toBeNull();
    const el = makeSpeakerLabel({ text: 'x', speaker: 'S1' }, TWO);
    expect(el.textContent).toBe('나');
    const root = document.createElement('div');
    root.appendChild(el);
    refreshSpeakerLabels(root, [{ id: 'S1', name: '상대' }, { id: 'S2', name: '나' }]);
    expect(el.textContent).toBe('상대');
    expect(el.dataset.slot).toBe('0');
  });
});

describe('speaker bar', () => {
  it('2 speakers: 나 ↔ 상대 with a swap button', () => {
    const bar = document.createElement('div');
    const onSwap = vi.fn();
    renderSpeakerBar(bar, { speakers: TWO, onSwap, onRename: vi.fn(), onShowLive: vi.fn() });
    expect(bar.hidden).toBe(false);
    expect([...bar.querySelectorAll('.speaker-chip')].map(c => c.textContent)).toEqual(['나', '상대']);
    expect(bar.querySelector('.speaker-bar-arrow')).not.toBeNull();
    bar.querySelector('.speaker-bar-swap').click();
    expect(onSwap).toHaveBeenCalledOnce();
    expect(bar.querySelector('.speaker-bar-live')).not.toBeNull();
  });

  it('>2 speakers: no swap, tapping a chip renames it inline', () => {
    document.body.innerHTML = '<div id="b"></div>';
    const bar = document.getElementById('b');
    const onRename = vi.fn();
    renderSpeakerBar(bar, { speakers: THREE, onSwap: vi.fn(), onRename, onShowLive: null });
    expect(bar.querySelector('.speaker-bar-swap')).toBeNull();
    expect(bar.querySelector('.speaker-bar-live')).toBeNull();
    bar.querySelectorAll('.speaker-chip')[1].click();
    const input = bar.querySelector('.speaker-chip-input');
    expect(input).not.toBeNull();
    input.value = '김 팀장';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(onRename).toHaveBeenCalledWith('S2', '김 팀장');
  });

  it('hides itself without speakers', () => {
    const bar = document.createElement('div');
    renderSpeakerBar(bar, { speakers: [] });
    expect(bar.hidden).toBe(true);
  });
});

describe('diarize flow helpers', () => {
  it('formats the estimate in seconds or minutes and dollars', () => {
    expect(formatEstimate(16, 0.004)).toEqual({ time: '16초', cost: '$0.01' });
    expect(formatEstimate(150, 0.125)).toEqual({ time: '3분', cost: '$0.13' });
  });

  it('labels each stage with chunk progress', () => {
    expect(progressText('upload', 1, 3)).toBe('녹음 올리는 중… (1/3)');
    expect(progressText('name', 1, 1)).toBe('누가 누군지 정리하는 중…');
  });

  it('flags the note as stale only when speakers changed after it was written', () => {
    const note = { isFinalMinutes: true, timestamp: 1000 };
    expect(isNoteStale({ analysisHistory: [], speakersEditedAt: 5000 })).toBe(false);
    expect(isNoteStale({ analysisHistory: [note], diarized: { at: 900 } })).toBe(false);
    expect(isNoteStale({ analysisHistory: [note], diarized: { at: 900 }, speakersEditedAt: 2000 })).toBe(true);
    expect(isNoteStale({ analysisHistory: [note], diarized: { at: 1500 } })).toBe(true);
  });

  it('treats 강의 sessions as lecture (option hidden)', () => {
    expect(isLectureMeeting({ preset: 'learning' })).toBe(true);
    expect(isLectureMeeting({ preset: 'conversation' })).toBe(false);
    expect(isLectureMeeting({ preset: 'minutes', categories: ['교육'] })).toBe(true);
  });
});

describe('final note with speakers', () => {
  const t0 = new Date('2026-09-01T10:00:00').getTime();
  const transcript = [
    { id: 'a', text: '다음 주까지 견적 보내 주세요', timestamp: t0, speaker: 'S2' },
    { id: 'b', text: '네, 금요일까지 보낼게요', timestamp: t0 + 5000, speaker: 'S1' },
  ];

  it('prefixes lines with speaker names and adds the speaker instruction', async () => {
    callGeminiGuarded.mockResolvedValue(reply('# 대화 노트: 견적'));
    await generateFinalMinutes({ transcript, meetingPreset: 'conversation', speakers: TWO });
    const text = userText(lastBody());
    expect(text).toContain('상대: 다음 주까지 견적 보내 주세요');
    expect(text).toContain('나: 네, 금요일까지 보낼게요');
    expect(text).toContain('[화자]');
  });

  it('is unchanged without speakers', async () => {
    callGeminiGuarded.mockResolvedValue(reply('# 대화 노트: 견적'));
    await generateFinalMinutes({ transcript: transcript.map(({ speaker: _s, ...l }) => l), meetingPreset: 'conversation', speakers: TWO });
    const text = userText(lastBody());
    expect(text).not.toContain('[화자]');
    expect(text).toContain(']: 다음 주까지 견적 보내 주세요');
  });
});
