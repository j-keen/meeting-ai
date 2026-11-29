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

/**
 * Auto mode preset: starts with zero setup and lets the AI detect whether the session is
 * a lecture, meeting, or 1:1 conversation from the live transcript.
 */
export const AUTO_PRESET = {
  id: 'auto',
  icon: 'sparkles',
  meetingType: 'auto',
  ko: {
    name: '자동 (Auto)',
    description: 'AI가 대화 내용을 보고 강의·회의·1:1을 자동 파악해 맞춤 정리',
    summary: '자동 모드 — 별도 선택 없이 시작하면 AI가 대화 성격을 파악해 가장 알맞은 구조로 실시간 노트와 최종 문서를 작성합니다.',
    subjectPlaceholder: '예: 오늘 어떤 도움이 필요하신가요? (선택)',
    focusPoints: [],
    analysisPrompt: `당신은 실시간 대화·회의·강의 AI 어시스턴트입니다.
먼저 트랜스크립트의 성격을 파악해 응답의 **맨 첫 줄**에 반드시 아래 HTML 주석 중 하나만 단독으로 적으세요(사용자에게는 숨겨집니다):
- 강의·세미나·발표·교육이면: <!-- detected: lecture -->
- 팀 회의·기획·업무 논의·미팅이면: <!-- detected: meeting -->
- 1:1 대화·상담·면담·인터뷰면: <!-- detected: conversation -->

그 다음 줄부터 파악한 상황에 가장 어울리는 마크다운 구조로 정리하세요:
## 🎯 지금 핵심
(현재 흐름 1~2줄 요약)

## 📌 주요 내용
- 강의면 핵심 개념·정의·논증, 회의면 결정된 것·열린 쟁점, 1:1이면 상대 요청·약속을 간결하게 정리

## 👉 할 일 · 다음 단계
- 담당자·기한·후속 조치가 언급된 경우에만 작성

## 🔔 귓속말
- 지금 바로 짚어보면 좋은 질문, 놓치기 쉬운 리스크, 강조된 마감/약속을 1~2개만 짧게 제안`,
    chatSystemPrompt: '당신은 이 세션(강의·회의·대화)을 함께 듣고 있는 만능 AI 비서입니다. 대화의 성격에 맞춰 핵심 요약, 개념 풀이, 결정·할 일 정리, 질문 추천을 바로 쓸 수 있게 답하세요.',
    chatPresets: [
      '지금까지 핵심만 3줄로 정리해줘',
      '지금 물어보면 좋은 질문 추천해줘',
      '결정된 것과 할 일 뽑아줘',
      '방금 나온 개념·맥락 쉽게 설명해줘',
    ],
    memoHint: '중요한 순간이나 궁금한 점을 적으면 AI가 상황에 맞게 반영해요',
    context: '자동 모드: 대화 내용을 바탕으로 강의·회의·1:1 성격을 자동 판별해 가장 유용한 형식으로 정리한다.',
  },
  en: {
    name: 'Auto',
    description: 'AI detects lecture, meeting, or 1:1 automatically and adapts notes',
    summary: 'Auto mode — start immediately and let AI infer the session type to structure live notes and the final document.',
    subjectPlaceholder: 'e.g. What should AI help with today? (optional)',
    focusPoints: [],
    analysisPrompt: `You are a real-time AI assistant for lectures, meetings, and conversations.
First, infer the session type from the transcript and output ONE of these HTML comments alone on the **very first line** (hidden from the user):
- Lecture / seminar / talk / class: <!-- detected: lecture -->
- Team meeting / planning / work sync: <!-- detected: meeting -->
- 1:1 conversation / consultation / interview: <!-- detected: conversation -->

Then write concise markdown notes tailored to that situation:
## 🎯 Right Now
(1-2 line summary of the current thread)

## 📌 Key Points
- Concepts/arguments for lectures, decisions/open issues for meetings, requests/commitments for 1:1s

## 👉 Action Items & Next Steps
- Include only when owners, dates, or follow-ups are mentioned

## 🔔 Whispers
- 1-2 short suggestions: sharp questions to ask now, risks, or emphasized deadlines`,
    chatSystemPrompt: 'You are a versatile AI assistant attending this session. Adapt to the context to summarize key points, explain concepts, track decisions/actions, and suggest useful questions.',
    chatPresets: [
      'Summarize the key points so far in 3 lines',
      'Suggest a good question to ask right now',
      'List decisions and action items',
      'Explain the concept or context just mentioned',
    ],
    memoHint: 'Jot down key moments or questions — AI weaves them into the notes',
    context: 'Auto mode: infer whether this is a lecture, meeting, or 1:1 conversation and adapt the structure accordingly.',
  },
};

/**
 * Deep-help goal chips (A6): user picks what they want AI to help with on top of Auto or any preset.
 */
export const HELP_GOALS = [
  {
    id: 'summary',
    ko: { label: '핵심 요약', prompt: '논의·발표의 핵심 결론과 흐름을 빠르고 간결하게 구조화해 요약' },
    en: { label: 'Key Summary', prompt: 'Structure and summarize core takeaways and flow concisely' },
  },
  {
    id: 'questions',
    ko: { label: '질문 추천', prompt: '지금 바로 던지면 좋은 날카로운 질문·확인 질문을 귓속말로 적극 제안' },
    en: { label: 'Question Ideas', prompt: 'Actively suggest sharp follow-up and clarifying questions as whispers' },
  },
  {
    id: 'actions',
    ko: { label: '할 일·담당자', prompt: '결정 사항, 실행 항목(담당자·기한), 후속 조치를 빠짐없이 추출' },
    en: { label: 'Actions & Owners', prompt: 'Extract all decisions, action items (owner & due date), and follow-ups' },
  },
  {
    id: 'risks',
    ko: { label: '리스크·빈틈 점검', prompt: '논리적 허점, 반대 의견, 빠진 전제, 일정·비용 리스크를 짚어주기' },
    en: { label: 'Risks & Gaps', prompt: 'Flag logical gaps, counterarguments, missing assumptions, and risks' },
  },
  {
    id: 'terms',
    ko: { label: '개념·용어 풀이', prompt: '어려운 전문 용어, 수식, 인용 개념을 쉬운 말과 원어로 함께 설명' },
    en: { label: 'Explain Terms', prompt: 'Explain technical terms, formulas, and cited concepts in plain language' },
  },
  {
    id: 'facts',
    ko: { label: '숫자·약속 기록', prompt: '금액, 날짜, 수치, 조건, 상대방 약속을 들린 그대로 정확히 기록' },
    en: { label: 'Facts & Numbers', prompt: 'Record figures, dates, terms, and commitments accurately as spoken' },
  },
];

/** Convert selected deep-help goal IDs + optional free-text goal into focus-point lines. */
export function buildHelpFocusLines(goalIds = [], customGoal = '', lang = 'ko') {
  const L = lang === 'ko' ? 'ko' : 'en';
  const lines = [];
  for (const id of goalIds || []) {
    const g = HELP_GOALS.find(item => item.id === id);
    if (g) lines.push(g[L].prompt);
  }
  const extra = String(customGoal || '').trim();
  if (extra) lines.push(extra);
  return lines;
}

/** Built-in style ids (settings.meetingPreset) → the preset that owns them. */
const MEETING_TYPE_PRESET = {
  auto: 'auto',
  learning: 'lecture',
  minutes: 'meeting',
  conversation: 'one_on_one',
  copilot: 'meeting',
};

export const DEFAULT_PRESET_ID = 'lecture';

/** Map an old or current preset id to a current one (custom_* ids pass through). */
export function migratePresetId(id) {
  if (!id) return null;
  if (id === 'auto') return 'auto';
  if (QUICK_PRESETS.some(p => p.id === id)) return id;
  if (LEGACY_PRESET_IDS[id]) return LEGACY_PRESET_IDS[id];
  if (MEETING_TYPE_PRESET[id]) return MEETING_TYPE_PRESET[id];
  if (String(id).startsWith('custom_')) return id;
  return null;
}

/** Preset id that owns a meetingPreset style id (custom_* → itself). */
export function presetIdForMeetingType(meetingType) {
  if (!meetingType) return null;
  if (meetingType === 'auto') return 'auto';
  if (String(meetingType).startsWith('custom_')) return meetingType;
  return MEETING_TYPE_PRESET[meetingType] || null;
}

export function getQuickPreset(id) {
  const mid = migratePresetId(id);
  if (mid === 'auto') return AUTO_PRESET;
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
  const baseFocus = cleanLines(edits.focusPoints ?? preset.focusPoints);
  const helpFocus = buildHelpFocusLines(edits.helpGoals, edits.customGoal, L);
  const focusPoints = [...baseFocus, ...helpFocus];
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
