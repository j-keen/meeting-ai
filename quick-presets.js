// quick-presets.js - Built-in session presets (data + pure config builder).
//
// Exactly three built-ins — 강의 / 회의 / 1:1 대화 — plus the user's saved custom
// presets (storage customTypes). Each preset produces the SAME config shape the AI
// prompt builder generates (prompt-builder.js / prompt-templates.js getJsonSchema):
//   { name, description, summary, focusPoints, analysisPrompt, chatSystemPrompt,
//     chatPresets, memoHint, context }
// plus { meetingType, title, presetId } so a session starts with one tap and no AI
// round-trip. `meetingType` is the style id stored as settings.meetingPreset; it also
// picks the final document (ai.js getFinalDocKind): learning → 강의 노트,
// minutes → 회의록, conversation → 대화 노트.

import { getTypeDefaultPrompt } from './i18n.js';
import { state } from './event-bus.js';

// Appended to every preset chat persona: the default chat prompt (chat.js) carries
// the tool rules, and a custom chatSystemPrompt replaces it wholesale.
const CHAT_TOOL_RULES = {
  ko: `사용 가능한 도구: add_context (맥락 추가), add_memo (메모 추가), rerun_analysis (재분석 실행)
중요: 사용자의 질문에는 항상 텍스트로 직접 답하세요. 도구는 사용자가 "메모해줘", "맥락에 추가해줘", "다시 분석해줘"처럼 명시적으로 요청할 때만 사용하세요.
짧고 바로 쓸 수 있게 답하세요. 한국어로 답변하세요.
형식: 수식은 LaTeX 없이 일반 텍스트로 쓰세요(\\( \\), \\[ \\], $, \\frac, \\mathbb 같은 표기 금지; 예: KL(q‖p), z = μ + σ·ε, p(z|x)). 표 대신 목록을 쓰고, 구분선(---)은 쓰지 마세요.`,
  en: `Available tools: add_context, add_memo, rerun_analysis
Important: always answer the user's question directly in text. Use a tool only when the user explicitly asks to add a memo, add context, or re-run analysis.
Keep answers short and immediately usable. Respond in English.
Format: write formulas as plain text, never LaTeX (no \\( \\), \\[ \\], $, \\frac, \\mathbb; e.g. KL(q‖p), z = μ + σ·ε, p(z|x)). Use lists instead of tables and no horizontal rules (---).`,
};

const FOCUS_HEADER = {
  ko: '## 이번 세션에서 특히 챙길 것 (사용자 지정)',
  en: '## Extra focus for this session (set by the user)',
};
const FOCUS_FOOTER = {
  ko: '위 항목은 해당하는 섹션에서 우선적으로 다루세요. 아직 나오지 않았으면 억지로 채우지 마세요.',
  en: 'Prioritize these in the matching sections. Do not invent content for items that have not come up yet.',
};
const SUBJECT_LINE = { ko: '주제', en: 'Topic' };

/**
 * Memo text prefix for a moment the user flagged as important (1:1 pocket mode
 * "중요 표시"). The 대화 노트 prompt (ai.js) highlights memos that start with it.
 */
export const IMPORTANT_MARK = '⭐';

/**
 * Built-in presets, in chip order. `analysisPrompt: null` = the meetingType's default
 * live prompt (i18n.js AI_PROMPT_PRESETS: learning = lecture notes, minutes = meeting,
 * conversation = 1:1 notes).
 */
export const QUICK_PRESETS = [
  {
    id: 'lecture',
    icon: 'lecture',
    meetingType: 'learning',
    ko: {
      name: '강의',
      description: '핵심 개념 · 질문 추천 · 강의 노트',
      summary: '심화 강의·세미나 — 개념과 정의, 논증 흐름, 인용 문헌, 강사에게 할 질문을 실시간 노트로',
      subjectPlaceholder: '예: 선형대수 7강 — 고유값 분해',
      focusPoints: [
        '정의와 공식은 기호·조건까지 정확히',
        '강사가 반복·강조하거나 과제·시험·마감을 말하면 귓속말로',
        '인용된 논문·인물·용어는 원어와 함께',
        '가정이나 빈틈은 강사에게 할 질문 후보로',
      ],
      analysisPrompt: null,
      chatSystemPrompt: '당신은 이 강의를 함께 듣고 있는 유능한 조교입니다. 강의 녹취록에 근거해 개념을 쉽게 풀어주고, 강사의 주장과 근거를 정리하고, 인용된 문헌과 용어를 원어와 함께 짚어주세요. 강의에 없는 내용을 보충할 때는 보충이라고 밝히세요.',
      chatPresets: [
        '지금까지 핵심 주장을 3줄로 정리해줘',
        '방금 나온 용어 쉽게 설명해줘',
        '강연자에게 할 날카로운 질문 추천해줘',
        '언급된 논문·자료 목록 뽑아줘',
      ],
      memoHint: '헷갈리는 부분이나 질문을 적어두면 노트와 질문 후보에 반영돼요',
      context: '대학·대학원 수준 심화 강의/세미나. 청중은 학생. 수식은 기호와 조건까지 정확히 적을 것.',
    },
    en: {
      name: 'Lecture',
      description: 'Key concepts · question ideas · lecture notes',
      summary: 'Advanced lecture or seminar — live notes of concepts, the argument, cited works and questions for the lecturer',
      subjectPlaceholder: 'e.g. Linear Algebra L7 — eigendecomposition',
      focusPoints: [
        'Definitions and formulas exact, with symbols and conditions',
        'Whisper when the lecturer repeats or stresses something, or mentions homework, exams or deadlines',
        'Cited papers, people and terms with their original names',
        'Turn assumptions and gaps into questions for the lecturer',
      ],
      analysisPrompt: null,
      chatSystemPrompt: 'You are a capable teaching assistant attending this lecture. Ground answers in the lecture transcript: explain concepts plainly, lay out the lecturer\'s claims and evidence, and point out cited works and terms with their original names. Label anything not from the lecture as a supplement.',
      chatPresets: [
        'Summarize the key claims so far in 3 lines',
        'Explain the term that just came up in simple words',
        'Suggest a sharp question for the speaker',
        'List the papers and sources mentioned',
      ],
      memoHint: 'Jot down confusing parts or questions — they feed the notes and question list',
      context: 'Advanced university/graduate lecture or seminar; the listener is a student. Keep formulas exact, with symbols and conditions.',
    },
  },
  {
    id: 'meeting',
    icon: 'briefcase',
    meetingType: 'minutes',
    ko: {
      name: '회의',
      description: '결정 · 할 일 · 회의록',
      summary: '회의 — 결정된 것과 열린 쟁점, 담당자·기한이 있는 할 일, 숫자·약속, 반대 의견과 리스크',
      subjectPlaceholder: '예: 3분기 로드맵 회의',
      focusPoints: [
        '결정된 것과 아직 열린 쟁점을 구분',
        '할 일은 담당자와 기한까지',
        '숫자·날짜·약속은 들린 그대로',
        '반대 의견과 리스크',
      ],
      analysisPrompt: null,
      chatSystemPrompt: '당신은 이 회의를 함께 듣는 꼼꼼한 동료입니다. 결정 사항과 미결 쟁점을 구분하고, 담당자·기한이 빠진 할 일과 리스크를 짚어주세요.',
      chatPresets: [
        '지금까지 결정된 게 뭐야?',
        '내가 맡은 일만 정리해줘',
        '아직 합의 안 된 쟁점은?',
        '지금 확인해야 할 질문 추천해줘',
      ],
      memoHint: '오늘 꼭 결론 내야 할 안건을 적어두세요',
      context: '회의. 결정 사항, 미결 쟁점, 액션 아이템(담당자·기한), 숫자·날짜·약속, 반대 의견과 리스크 중심.',
    },
    en: {
      name: 'Meeting',
      description: 'Decisions · to-dos · minutes',
      summary: 'Meeting — decided vs. open issues, action items with owner and due date, numbers and commitments, objections and risks',
      subjectPlaceholder: 'e.g. Q3 roadmap review',
      focusPoints: [
        'Separate what was decided from what is still open',
        'Action items with owner and due date',
        'Numbers, dates and commitments exactly as heard',
        'Objections and risks',
      ],
      analysisPrompt: null,
      chatSystemPrompt: 'You are a meticulous colleague listening to this meeting. Separate decisions from open issues and point out action items missing an owner or due date, and any risks.',
      chatPresets: [
        'What has been decided so far?',
        'List only the tasks assigned to me',
        'Which issues are still unresolved?',
        'Suggest questions I should confirm now',
      ],
      memoHint: 'Note the agenda items that must be settled today',
      context: 'Meeting. Focus on decisions, open issues, action items (owner and due date), numbers/dates/commitments, objections and risks.',
    },
  },
  {
    id: 'one_on_one',
    icon: 'users',
    meetingType: 'conversation',
    ko: {
      name: '1:1 대화',
      description: '녹음만 · 끝나고 대화 노트',
      summary: '1:1 대화 — 지금은 녹음만, 끝나면 상대의 요청·약속·기억할 맥락을 대화 노트로',
      subjectPlaceholder: '예: 김팀장님과 주간 1:1',
      focusPoints: [],
      analysisPrompt: null,
      chatSystemPrompt: '당신은 이 1:1 대화를 함께 들은 꼼꼼한 비서입니다. 상대의 요청과 우려, 서로 약속한 것, 다음에 기억할 맥락을 녹취록에 근거해 정확히 정리하세요. 화자 구분이 없으니 누가 한 말인지 불확실하면 그렇다고 밝히세요.',
      chatPresets: [
        '상대가 나한테 요청한 게 뭐였지?',
        '내가 약속한 것만 정리해줘',
        '다음에 만날 때 기억할 것',
        '후속 메시지 초안 써줘',
      ],
      memoHint: '기억해둘 것을 적어두면 대화 노트에 반영돼요',
      context: '1:1 대화. 상대의 요청과 우려, 서로의 약속(나/상대), 다음에 기억할 맥락 중심.',
    },
    en: {
      name: '1:1 Conversation',
      description: 'Just record · conversation notes after',
      summary: '1:1 conversation — record now; afterwards, their requests, commitments and context to remember as conversation notes',
      subjectPlaceholder: 'e.g. Weekly 1:1 with my manager',
      focusPoints: [],
      analysisPrompt: null,
      chatSystemPrompt: 'You are a meticulous assistant who listened to this 1:1 conversation. Using the transcript, accurately organize the other person\'s requests and concerns, what each side committed to, and context worth remembering. There is no speaker attribution, so say so when it is unclear who said something.',
      chatPresets: [
        'What did they ask me to do?',
        'List only what I committed to',
        'What should I remember next time we meet?',
        'Draft a follow-up message',
      ],
      memoHint: 'Note anything to remember — it goes into the conversation notes',
      context: '1:1 conversation. Focus on their requests and concerns, commitments on each side (me / them), and context to remember.',
    },
  },
];

/** Removed built-ins → the preset that replaces them (stored ids from older versions). */
const LEGACY_PRESET_IDS = {
  work: 'meeting',
  brainstorm: 'meeting',
  practice: 'meeting',
  consult: 'one_on_one',
  study: 'one_on_one', // 배움·멘토링: a mentoring talk is a 1:1 conversation
};

/** Built-in style ids (settings.meetingPreset) → the preset that owns them. */
const MEETING_TYPE_PRESET = {
  learning: 'lecture',
  minutes: 'meeting',
  conversation: 'one_on_one',
  copilot: 'meeting',
};

export const DEFAULT_PRESET_ID = 'lecture';

/** Map an old or current preset id to a current one (custom_* ids pass through). */
export function migratePresetId(id) {
  if (!id) return null;
  if (QUICK_PRESETS.some(p => p.id === id)) return id;
  if (LEGACY_PRESET_IDS[id]) return LEGACY_PRESET_IDS[id];
  if (MEETING_TYPE_PRESET[id]) return MEETING_TYPE_PRESET[id];
  if (String(id).startsWith('custom_')) return id;
  return null;
}

/** Preset id that owns a meetingPreset style id (custom_* → itself). */
export function presetIdForMeetingType(meetingType) {
  if (!meetingType) return null;
  if (String(meetingType).startsWith('custom_')) return meetingType;
  return MEETING_TYPE_PRESET[meetingType] || null;
}

export function getQuickPreset(id) {
  const mid = migratePresetId(id);
  return QUICK_PRESETS.find(p => p.id === mid) || null;
}

/** Localized view of a built-in preset (falls back to English). */
export function localizePreset(preset, lang) {
  const loc = preset[lang] || preset.en;
  return { id: preset.id, icon: preset.icon, meetingType: preset.meetingType, builtIn: true, ...loc };
}

/** A saved custom type (storage.addCustomType shape) viewed as a preset. */
export function customTypeAsPreset(ct) {
  return {
    id: ct.id,
    icon: 'star',
    meetingType: ct.id, // custom_* id: ai.js/getPromptForType resolve its prompt + guidance
    builtIn: false,
    name: ct.name || ct.label || ct.id,
    description: ct.description || '',
    summary: ct.description || '',
    subjectPlaceholder: '',
    focusPoints: [],
    analysisPrompt: ct.prompt || null,
    chatSystemPrompt: ct.chatSystemPrompt || '',
    chatPresets: ct.chatPresets || [],
    memoHint: ct.memoHint || '',
    context: ct.context || '',
  };
}

function cleanLines(list) {
  return (list || []).map(s => String(s).trim()).filter(Boolean);
}

/**
 * Build the session config for a (localized) preset plus optional edits.
 * Pure: no DOM, no storage. `edits` = { subject?, focusPoints?, chatPresets? }.
 * Returns the prompt-builder config shape plus:
 *   meetingType  - style id to store as settings.meetingPreset
 *   title        - meeting title (the subject), may be ''
 *   baseContext  - context without the per-session subject line (safe to persist)
 */
export function buildQuickPresetConfig(preset, lang, edits = {}) {
  const L = lang === 'ko' ? 'ko' : 'en';
  const subject = String(edits.subject || '').trim();
  const focusPoints = cleanLines(edits.focusPoints ?? preset.focusPoints);
  const chatPresets = cleanLines(edits.chatPresets ?? preset.chatPresets);

  let analysisPrompt = preset.analysisPrompt || getTypeDefaultPrompt(preset.meetingType);
  if (focusPoints.length) {
    analysisPrompt += `\n\n${FOCUS_HEADER[L]}\n${focusPoints.map(p => `- ${p}`).join('\n')}\n${FOCUS_FOOTER[L]}`;
  }

  const persona = String(preset.chatSystemPrompt || '').trim();
  const chatSystemPrompt = persona ? `${persona}\n${CHAT_TOOL_RULES[L]}` : '';

  const baseContext = String(preset.context || '').trim();
  const context = subject
    ? `${SUBJECT_LINE[L]}: ${subject}${baseContext ? '\n' + baseContext : ''}`
    : baseContext;

  return {
    presetId: preset.id,
    name: preset.name,
    description: preset.description || '',
    summary: preset.summary || '',
    focusPoints,
    analysisPrompt,
    chatSystemPrompt,
    chatPresets,
    memoHint: preset.memoHint || '',
    context,
    baseContext,
    meetingType: preset.meetingType,
    title: subject,
  };
}

/**
 * Provisional session title: date + preset name ("9월 27일 강의" / "Lecture · Sep 27").
 * The AI proposes the real title when the session is saved.
 */
export function provisionalTitle(name, date = new Date(), lang = 'ko') {
  const d = date instanceof Date ? date : new Date(date);
  if (lang === 'ko') return `${d.getMonth() + 1}월 ${d.getDate()}일 ${name}`;
  const day = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${name} · ${day}`;
}

/**
 * Id of the preset the current session runs with: a built-in id ('lecture' | 'meeting' |
 * 'one_on_one') or a custom_* id; null when no preset applies (e.g. a legacy style).
 * Source of truth is settings.meetingPreset (what the analysis and final document use),
 * so it follows the in-recording type switch.
 */
export function getActivePresetId() {
  const s = state.settings || {};
  const fromType = presetIdForMeetingType(s.meetingPreset);
  if (fromType && s.meetingPreset !== 'copilot') return fromType;
  return migratePresetId(s.activeQuickPreset?.id) || fromType;
}

/**
 * Type of the current session for feature switches (other modules call this):
 *   'lecture' | 'meeting' | 'one_on_one' | 'custom' | null
 * e.g. getActivePresetType() === 'one_on_one' → record-only (no live analysis, pocket mode).
 * 'sessionType:change' is emitted ({ presetId, type }) when it changes mid-session.
 */
export function getActivePresetType() {
  const id = getActivePresetId();
  if (!id) return null;
  if (String(id).startsWith('custom_')) return 'custom';
  return id;
}
