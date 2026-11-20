import type { WordKnowledge } from '@/types/kanji';

import { GRAMMAR_PATTERNS, type GrammarPattern } from './grammarPatterns';
import type { Piece } from './sentence';
import type { ReplyProblem } from './talkChecks';

/**
 * The speaking test's questions for Apple's on-device model (docs/speaking.md 3.3): a short spoken exchange built
 * around the learner's own words (My words or a list), and a conversation partner (Talk), with grammar no later than
 * the learner's lesson. The answers come back as named fields (guided generation): the fields, their descriptions and
 * the options are defined here, the native side only runs the model. Pure, so the PC can send the same prompts to its
 * local model and the two can be compared.
 */

/** Words taken as known whatever the data says: never marked as unmet in the answer (by spelling, or by reading when
 * written in kana). */
export const DIALOGUE_BASICS: readonly string[] = [
  '私', 'あなた', 'さん', 'はい', 'いいえ', 'これ', 'それ', 'あれ', 'この', 'その', 'ここ', 'そこ', 'どこ', '何', '誰',
  'いつ', '今', 'そう', 'とても', 'ちょっと', 'すみません', 'ありがとうございます', 'こんにちは', 'じゃあ',
];

/** At most this many of the source's words go into the prompt. */
export const DIALOGUE_MAX_WORDS = 15;

export interface DialogueSourceWord {
  id: number;
  /** The form to use (a な-adjective with its な). */
  form: string;
  knowledge: WordKnowledge;
}

const KNOWLEDGE_ORDER: Record<WordKnowledge, number> = { known: 0, learning: 1, new: 2 };

/** The words for the prompt: known first, then studied, then the rest, each in source order; one per form. */
export function pickDialogueWords(words: readonly DialogueSourceWord[], max = DIALOGUE_MAX_WORDS): DialogueSourceWord[] {
  const seen = new Set<string>();
  return words
    .map((word, index) => ({ word, index }))
    .sort((a, b) => KNOWLEDGE_ORDER[a.word.knowledge] - KNOWLEDGE_ORDER[b.word.knowledge] || a.index - b.index)
    .map(({ word }) => word)
    .filter((word) => (seen.has(word.form) ? false : (seen.add(word.form), true)))
    .slice(0, max);
}

/** The grammar ceiling: the patterns Minna no Nihongo teaches up to lesson `lesson`, in course order; none without a lesson. */
export function grammarUpTo(lesson: number | null): GrammarPattern[] {
  if (lesson === null) return [];
  return GRAMMAR_PATTERNS.filter((p) => p.mnn !== null && p.mnn <= lesson).sort((a, b) => a.mnn! - b.mnn!);
}

/** How many lessons past the learner's the prompts name as grammar to avoid. */
export const AVOID_LESSONS = 8;

/**
 * The grammar of the next `lessons` lessons, in course order: what a model reaches for first and the learner hasn't
 * met (〜て, 〜ている, 〜たい after lesson 9). Named in the prompt as grammar to avoid; none without a lesson.
 */
export function grammarAfter(lesson: number | null, lessons = AVOID_LESSONS): GrammarPattern[] {
  if (lesson === null) return [];
  return GRAMMAR_PATTERNS.filter((p) => p.mnn !== null && p.mnn > lesson && p.mnn <= lesson + lessons).sort((a, b) => a.mnn! - b.mnn!);
}

export interface DialoguePrompt {
  instructions: string;
  prompt: string;
}

/** "は — topic" → "は". The title before its gloss is name enough for the model. */
export const patternName = (pattern: GrammarPattern): string => pattern.title.split(' — ')[0].trim();

const names = (patterns: readonly GrammarPattern[]): string[] => [...new Set(patterns.map(patternName))];

// ── The model's answers: fields, options and the context window ────────────────────────────────────────────────────

/** One field of a guided answer: a string, or a list of strings (`list`). The description tells the model what goes in it. */
export interface ModelField {
  name: string;
  description: string;
  list?: { min: number; max: number };
}

/** Sampling temperature and a cap on the answer, so a runaway answer can't fill the context window. */
export interface ModelOptions {
  temperature: number;
  maximumResponseTokens: number;
}

/** The on-device model's context window: instructions, every prompt and answer of a session, and the schemas. */
export const MODEL_CONTEXT_TOKENS = 4096;

export const DIALOGUE_OPTIONS: ModelOptions = { temperature: 0.7, maximumResponseTokens: 500 };
export const TALK_OPTIONS: ModelOptions = { temperature: 0.8, maximumResponseTokens: 160 };
export const HELP_OPTIONS: ModelOptions = { temperature: 0.6, maximumResponseTokens: 100 };

const WIDE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}、。「」！？・ー]/u;

/**
 * A generous guess at the tokens of a text: a Japanese character each, about four other characters each. Only used to
 * keep a prompt well inside the window, never to cut the model off.
 */
export function estimateTokens(text: string): number {
  let wide = 0;
  let other = 0;
  for (const ch of text) {
    if (WIDE.test(ch)) wide += 1;
    else other += 1;
  }
  return wide + Math.ceil(other / 4);
}

/** Whether a one-shot request fits: instructions, prompt, the fields' schema and the longest answer allowed. */
export function fitsContext(request: DialoguePrompt, fields: readonly ModelField[], options: ModelOptions): boolean {
  const schema = fields.reduce((sum, f) => sum + estimateTokens(`${f.name} ${f.description}`) + 20, 40);
  return estimateTokens(request.instructions) + estimateTokens(request.prompt) + schema + options.maximumResponseTokens <= MODEL_CONTEXT_TOKENS;
}

// ── Write a dialogue ────────────────────────────────────────────────────────────────────────────────────────────────

/** The dialogue comes back as a list of lines, A and B in turn. */
export const DIALOGUE_FIELDS: readonly ModelField[] = [
  {
    name: 'lines',
    description: 'The exchange, one turn per item, two people taking turns. Japanese only, without speaker names.',
    list: { min: 4, max: 6 },
  },
];

/**
 * The instructions and the prompt: these words, grammar no later than these patterns (simple N5 grammar when none),
 * and the next lessons' grammar named to avoid.
 */
export function dialoguePrompt(words: readonly string[], patterns: readonly GrammarPattern[], avoid: readonly GrammarPattern[] = []): DialoguePrompt {
  const instructions = [
    'You write short, simple spoken Japanese for a beginner.',
    'Write only Japanese, in the polite です / ます style.',
    'No romaji, no English, no readings in brackets, no notes or titles.',
  ].join(' ');
  const known = names(patterns);
  const later = names(avoid);
  const prompt = [
    'Write a short, simple spoken exchange (4-6 lines) that uses as many of these words as is natural:',
    words.join('、'),
    known.length > 0 ? `Use only grammar a beginner knows: ${known.join('、')}.` : 'Use only the simplest N5 grammar.',
    later.length > 0 ? `Do not use: ${later.join('、')}.` : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
  return { instructions, prompt };
}

export interface DialogueLine {
  /** "A", "B", a name; null when the line has none. */
  speaker: string | null;
  text: string;
}

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
/** "A:", "Ｂ：", "田中：", "**A:**" at the start of a line. */
const SPEAKER = /^\**\s*([^\s:：*\d０-９]{1,8})\s*\**\s*[:：]\s*\**\s*/u;

/** The model's answer as lines: list marks, bold and wrapping quotes taken off, lines without Japanese dropped. */
export function dialogueLines(answer: string): DialogueLine[] {
  const out: DialogueLine[] = [];
  for (const raw of answer.replace(/\r\n?/g, '\n').split('\n')) {
    let line = raw.trim().replace(/^(?:[-•・*]|\d+[.)．])\s+/u, '');
    let speaker: string | null = null;
    const found = SPEAKER.exec(line);
    if (found) {
      speaker = found[1];
      line = line.slice(found[0].length);
    }
    line = line.replace(/\*+/g, '').trim();
    const quoted = /^「(.*)」$/u.exec(line);
    if (quoted) line = quoted[1].trim();
    if (line && JAPANESE.test(line)) out.push({ speaker, text: line });
  }
  return out;
}

/** The dialogue's list of lines as A / B turns (a speaker the model wrote anyway is kept), lines without Japanese dropped. */
export function dialogueFromFields(lines: readonly string[]): DialogueLine[] {
  const out: DialogueLine[] = [];
  for (const item of lines) {
    for (const line of dialogueLines(item)) out.push({ speaker: line.speaker ?? (out.length % 2 === 0 ? 'A' : 'B'), text: line.text });
  }
  return out;
}

/** Of the prompt's words, those a broken-down line uses (by dictionary id, so conjugated forms count), in prompt order. */
export function usedWords(pieces: readonly Piece[], words: readonly DialogueSourceWord[]): string[] {
  const ids = new Set(pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : [])));
  return words.filter((w) => ids.has(w.id)).map((w) => w.form);
}

// ── Talk: a conversation partner ────────────────────────────────────────────────────────────────────────────────────

/** One line of a conversation (docs/speaking.md 4.3): the model's or the learner's. */
export interface TalkTurn {
  by: 'partner' | 'learner';
  text: string;
}

/** Help's prompt, and a new session after the window filled, carry at most this many of the latest turns. */
export const TALK_MEMORY = 12;
/** A new session (the old one's window was full) starts from this many of the latest turns. */
export const TALK_RESUME = 6;

/** The language the model's instructions are written in (a test switch: Japanese instructions may keep it in Japanese). */
export type TalkLanguage = 'en' | 'ja';

/** An everyday topic to start a conversation from, so the partner asks about the learner and moves on. */
export interface TalkTopic {
  ja: string;
  en: string;
}

export const TALK_TOPICS: readonly TalkTopic[] = [
  { ja: '週末', en: 'the weekend' },
  { ja: '食べ物', en: 'food' },
  { ja: '朝', en: 'the morning' },
  { ja: '家族', en: 'family' },
  { ja: '仕事', en: 'work' },
  { ja: '趣味', en: 'hobbies' },
  { ja: '天気', en: 'the weather' },
  { ja: '買い物', en: 'shopping' },
  { ja: '町', en: 'the town you live in' },
  { ja: '旅行', en: 'travel' },
];

/** A topic from a number (`Math.random()` on the screen, any integer in tests). */
export const pickTalkTopic = (seed: number): TalkTopic =>
  TALK_TOPICS[((Math.floor(seed) % TALK_TOPICS.length) + TALK_TOPICS.length) % TALK_TOPICS.length];

export interface TalkSetup {
  /** The source's words to bring in. */
  words: readonly string[];
  /** The grammar the learner knows (`grammarUpTo`). */
  patterns: readonly GrammarPattern[];
  /** The next lessons' grammar (`grammarAfter`). */
  avoid: readonly GrammarPattern[];
  topic: TalkTopic;
  /** A pattern to aim at. */
  target: GrammarPattern | null;
  language: TalkLanguage;
}

/**
 * The partner's instructions for a whole conversation (one session): who it is, the topic, how a turn goes, the
 * grammar ceiling, the words and the target. Kept by the session, so each turn's prompt is short.
 */
export function talkInstructions(setup: TalkSetup): string {
  const known = names(setup.patterns);
  const later = names(setup.avoid);
  const target = setup.target;
  if (setup.language === 'ja') {
    return [
      'あなたは日本語を勉強している人の会話の相手です。',
      `話題は「${setup.topic.ja}」です。相手のことを聞きます。`,
      '毎回、相手の答えに短く反応して、新しい質問を一つします。',
      'やさしい日本語で、です・ますで話します。英語とローマ字は使いません。',
      '同じ質問を二回しません。相手の言葉をそのまま言いません。',
      known.length > 0 ? `使う文法：${known.join('、')}。` : 'いちばんやさしい文法だけ使います。',
      later.length > 0 ? `使わない文法：${later.join('、')}。` : null,
      setup.words.length > 0 ? `この言葉をときどき使います：${setup.words.join('、')}。` : null,
      target ? `この文法をよく使います：${patternName(target)}（「${target.example.ja}」）。` : null,
    ]
      .filter((line): line is string => line !== null)
      .join('\n');
  }
  return [
    'You are a friendly conversation partner for a beginner learning Japanese.',
    `The topic is ${setup.topic.en} (${setup.topic.ja}): ask the learner about their own life.`,
    'Each turn, react to the learner’s answer in a few words, then ask one new, different question.',
    'Write only simple spoken Japanese in the polite です / ます style. No English, no romaji, no readings in brackets.',
    'Never ask the same question twice, and never say the learner’s words back as your own.',
    known.length > 0 ? `Use only grammar a beginner knows: ${known.join('、')}.` : 'Use only the simplest N5 grammar.',
    later.length > 0 ? `Do not use: ${later.join('、')}.` : null,
    setup.words.length > 0 ? `Bring in some of these words where natural: ${setup.words.join('、')}.` : null,
    target
      ? `Practise this grammar: use ${patternName(target)} (${target.meaning}) in your turns where it fits, like 「${target.example.ja}」.`
      : null,
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

/** The partner's turn as two fields: a reaction and one question. */
export function talkFields(language: TalkLanguage): ModelField[] {
  if (language === 'ja') {
    return [
      { name: 'reaction', description: '相手の言ったことへの短い反応（最初はあいさつ）。日本語だけ。' },
      { name: 'question', description: '会話を進める、新しいやさしい質問を一つ。日本語だけ。' },
    ];
  }
  return [
    { name: 'reaction', description: 'A short reaction in Japanese to what the learner just said (a greeting at the start).' },
    { name: 'question', description: 'One new, simple question in Japanese that moves the conversation on.' },
  ];
}

/** The first turn's prompt: greet and ask a first question about the topic. */
export function talkOpening(topic: TalkTopic, language: TalkLanguage): string {
  return language === 'ja'
    ? `あいさつをして、「${topic.ja}」について、やさしい質問を一つしてください。`
    : `Greet the learner and ask a first simple question about ${topic.en}.`;
}

/** A turn's prompt: the learner's line, and what to do with it. */
export function talkTurnPrompt(learner: string, language: TalkLanguage): string {
  return language === 'ja'
    ? `相手：「${learner}」\n短く反応して、新しい質問を一つしてください。`
    : `The learner said: 「${learner}」\nReact in a few words, then ask one new question.`;
}

/** Asking for the turn again, saying what was wrong with the last one (the code's checks, `replyProblems`). */
export function talkRetryPrompt(problems: readonly ReplyProblem[], language: TalkLanguage): string {
  const ja = language === 'ja';
  const reasons = problems.map((problem) => {
    switch (problem.kind) {
      case 'empty':
        return ja ? '日本語で答えてください。' : 'Answer in Japanese.';
      case 'latin':
        return ja ? '英語とローマ字は使わないでください。日本語だけです。' : 'Use only Japanese: no English, no romaji.';
      case 'repeat':
        return ja ? `「${problem.line}」はもう聞きました。違う質問をしてください。` : `You already asked 「${problem.line}」: ask something new.`;
      case 'echo':
        return ja ? '相手の言葉を繰り返さないでください。それに反応してください。' : 'Don’t say the learner’s words back: react to them.';
      case 'grammar':
        return ja
          ? `この文法はまだ使わないでください：${problem.patterns.join('、')}。`
          : `Don’t use this grammar yet: ${problem.patterns.join('、')}. Use simpler grammar.`;
    }
  });
  return [ja ? 'もう一度書いてください。' : 'Write your turn again.', ...reasons].join('\n');
}

/**
 * The first prompt of a new session when the old one's window was full: the latest turns, then the prompt that
 * didn't fit, so the conversation goes on where it was.
 */
export function talkResumePrompt(turns: readonly TalkTurn[], prompt: string, language: TalkLanguage): string {
  const ja = language === 'ja';
  return [
    ja ? 'ここまでの会話：' : 'The conversation so far:',
    ...turns.slice(-TALK_RESUME).map((t) => `${t.by === 'partner' ? (ja ? 'あなた' : 'You') : ja ? '相手' : 'Learner'}: ${t.text}`),
    prompt,
  ].join('\n');
}

const SENTENCE_END = /[。！？!?…]$/u;

/** One field's text, cleaned like a dialogue line (speaker names, quotes, marks); '' when it holds no Japanese. */
const cleanField = (text: string | undefined): string =>
  dialogueLines(text ?? '')
    .map((line) => line.text)
    .join('');

/** The partner's turn from its fields: the reaction and the question as one line, and the question on its own. */
export function partnerLine(fields: Readonly<Record<string, unknown>>): { text: string; question: string } {
  const reaction = cleanField(typeof fields.reaction === 'string' ? fields.reaction : undefined);
  const question = cleanField(typeof fields.question === 'string' ? fields.question : undefined);
  const lead = reaction && question && !SENTENCE_END.test(reaction) ? `${reaction}。` : reaction;
  return { text: `${lead}${question}`, question };
}

/** Help's answer comes back as one field. */
export function helpFields(language: TalkLanguage): ModelField[] {
  return [
    language === 'ja'
      ? { name: 'answer', description: '学生が言える短い答え。やさしい日本語だけ。' }
      : { name: 'answer', description: 'One short answer the learner could say, in simple Japanese only.' },
  ];
}

/**
 * A reply the learner could give to the partner's last line (Help in the talk test): one short, simple line, in the
 * same words and grammar, so the learner can say it. One-shot, with the conversation in the prompt.
 */
export function talkHelpPrompt(
  words: readonly string[],
  patterns: readonly GrammarPattern[],
  turns: readonly TalkTurn[],
  target: GrammarPattern | null = null,
  language: TalkLanguage = 'en',
): DialoguePrompt {
  const known = names(patterns);
  const recent = turns.slice(-TALK_MEMORY);
  if (language === 'ja') {
    return {
      instructions: [
        'あなたは日本語を勉強している学生を手伝います。',
        '学生が言える短い答えを一つ書きます。やさしい言葉で、です・ますで、一つか二つの短い文です。',
        '日本語だけ。英語とローマ字は使いません。',
      ].join('\n'),
      prompt: [
        words.length > 0 ? `合えば、この言葉を一つ使います：${words.join('、')}。` : null,
        known.length > 0 ? `使う文法：${known.join('、')}。` : 'いちばんやさしい文法だけ使います。',
        target ? `合えば、${patternName(target)}を使います。` : null,
        'ここまでの会話：',
        ...recent.map((t) => `${t.by === 'partner' ? '相手' : '学生'}: ${t.text}`),
        '学生の次の答えを書いてください。',
      ]
        .filter((line): line is string => line !== null)
        .join('\n'),
    };
  }
  const instructions = [
    'You help a beginner learning Japanese answer in a conversation.',
    'Write one short answer the learner could say: one or two short sentences, polite です / ます style, simple words.',
    'Only Japanese. No romaji, no English, no readings in brackets, no speaker names, no notes.',
  ].join(' ');
  const prompt = [
    words.length > 0 ? `Use one of these words if it fits: ${words.join('、')}.` : null,
    known.length > 0 ? `Use only grammar a beginner knows: ${known.join('、')}.` : 'Use only the simplest N5 grammar.',
    target ? `If it fits, use ${patternName(target)} (${target.meaning}).` : null,
    'The conversation so far:',
    ...recent.map((t) => `${t.by === 'partner' ? 'Partner' : 'Learner'}: ${t.text}`),
    'Write the learner’s next answer.',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
  return { instructions, prompt };
}

/** Help's answer from its field, cleaned; null when it holds no Japanese. */
export const helpLine = (fields: Readonly<Record<string, unknown>>): string | null =>
  cleanField(typeof fields.answer === 'string' ? fields.answer : undefined) || null;
