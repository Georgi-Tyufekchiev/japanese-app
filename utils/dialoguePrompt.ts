import type { WordKnowledge } from '@/types/kanji';

import { GRAMMAR_PATTERNS, type GrammarPattern } from './grammarPatterns';
import type { Piece } from './sentence';

/**
 * The speaking test's question for Apple's on-device model (docs/speaking.md 3.3): a short spoken exchange built
 * around the learner's own words (My words or a list), with grammar no later than the learner's lesson. Pure, so the
 * PC can send the same prompt to its local model and the two can be compared.
 */

/** Words taken as known whatever the data says: never marked as unmet in the answer. */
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

export interface DialoguePrompt {
  instructions: string;
  prompt: string;
}

/** "は — topic" → "は". The title before its gloss is name enough for the model. */
export const patternName = (pattern: GrammarPattern): string => pattern.title.split(' — ')[0].trim();

/** The instructions and the prompt: these words, grammar no later than these patterns (simple N5 grammar when none). */
export function dialoguePrompt(words: readonly string[], patterns: readonly GrammarPattern[]): DialoguePrompt {
  const instructions = [
    'You write short, simple spoken Japanese for a beginner.',
    'Write only Japanese, in the polite です / ます style, one line per turn, each starting with "A:" or "B:".',
    'No romaji, no English, no readings in brackets, no notes or titles.',
  ].join(' ');
  const names = [...new Set(patterns.map(patternName))];
  const prompt = [
    'Write a short, simple spoken exchange (4-6 lines) that uses as many of these words as is natural:',
    words.join('、'),
    names.length > 0
      ? `Use only grammar a beginner knows: ${names.join('、')}.`
      : 'Use only the simplest N5 grammar.',
  ].join('\n');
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

/** Of the prompt's words, those a broken-down line uses (by dictionary id, so conjugated forms count), in prompt order. */
export function usedWords(pieces: readonly Piece[], words: readonly DialogueSourceWord[]): string[] {
  const ids = new Set(pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : [])));
  return words.filter((w) => ids.has(w.id)).map((w) => w.form);
}

/** One line of a conversation (docs/speaking.md 4.3): the model's or the learner's. */
export interface TalkTurn {
  by: 'partner' | 'learner';
  text: string;
}

/** The prompt carries at most this many of the latest turns. */
export const TALK_MEMORY = 12;

/**
 * A conversation partner's next line (the speaking test's try of 4.3): one short spoken line around these words, with
 * grammar no later than these patterns, answering the learner's last line. Starts the conversation when `turns` is
 * empty. Pure, so the PC can send the same prompt to its local model.
 */
export function talkPrompt(
  words: readonly string[],
  patterns: readonly GrammarPattern[],
  turns: readonly TalkTurn[],
  target: GrammarPattern | null = null,
): DialoguePrompt {
  const instructions = [
    'You are a friendly conversation partner for a beginner learning Japanese.',
    'Reply with one short turn of spoken Japanese only: at most two short sentences, polite です / ます style.',
    'Usually end with a simple question the learner can answer. Keep to everyday topics.',
    'No romaji, no English, no readings in brackets, no speaker names, no notes.',
  ].join(' ');
  const names = [...new Set(patterns.map(patternName))];
  const recent = turns.slice(-TALK_MEMORY);
  const prompt = [
    words.length > 0 ? `Bring in some of these words where natural: ${words.join('、')}.` : null,
    names.length > 0 ? `Use only grammar a beginner knows: ${names.join('、')}.` : 'Use only the simplest N5 grammar.',
    target ? targetLine(target) : null,
    recent.length === 0
      ? 'Start the conversation: greet the learner and ask one simple question.'
      : [
          'The conversation so far:',
          ...recent.map((t) => `${t.by === 'partner' ? 'You' : 'Learner'}: ${t.text}`),
          'Write your next turn, answering the learner.',
        ].join('\n'),
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
  return { instructions, prompt };
}

/** The pattern to aim at: its name, meaning and the book's example, so the model knows which use is meant. */
const targetLine = (target: GrammarPattern): string =>
  `Practise this grammar: use ${patternName(target)} (${target.meaning}) in your turns where it fits, like 「${target.example.ja}」.`;

/**
 * A reply the learner could give to the partner's last line (Help in the talk test): one short, simple line, in the
 * same words and grammar, so the learner can say it.
 */
export function talkHelpPrompt(
  words: readonly string[],
  patterns: readonly GrammarPattern[],
  turns: readonly TalkTurn[],
  target: GrammarPattern | null = null,
): DialoguePrompt {
  const instructions = [
    'You help a beginner learning Japanese answer in a conversation.',
    'Write one short answer the learner could say: one or two short sentences, polite です / ます style, simple words.',
    'Only Japanese. No romaji, no English, no readings in brackets, no speaker names, no notes.',
  ].join(' ');
  const names = [...new Set(patterns.map(patternName))];
  const prompt = [
    words.length > 0 ? `Use one of these words if it fits: ${words.join('、')}.` : null,
    names.length > 0 ? `Use only grammar a beginner knows: ${names.join('、')}.` : 'Use only the simplest N5 grammar.',
    target ? `If it fits, use ${patternName(target)} (${target.meaning}).` : null,
    'The conversation so far:',
    ...turns.slice(-TALK_MEMORY).map((t) => `${t.by === 'partner' ? 'Partner' : 'Learner'}: ${t.text}`),
    'Write the learner’s next answer.',
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
  return { instructions, prompt };
}

/** The partner's turn from the model's answer: its lines (speaker names taken off) joined, or null when it has none. */
export function talkReply(answer: string): string | null {
  const lines = dialogueLines(answer);
  if (lines.length === 0) return null;
  // A model that writes both sides puts the learner's part after its own: stop at the first other speaker.
  const first = lines[0].speaker;
  const own: DialogueLine[] = [];
  for (const line of lines) {
    if (own.length > 0 && line.speaker !== null && line.speaker !== first) break;
    own.push(line);
  }
  return own.map((l) => l.text).join(' ');
}
