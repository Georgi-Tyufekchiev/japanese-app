import type { FuriganaSegment, Word, WordKnowledge } from '@/types/kanji';
import { DIALOGUE_BASICS, patternName, usedWords, type DialogueSourceWord } from '@/utils/dialoguePrompt';
import { GRAMMAR_PATTERNS, findPattern } from '@/utils/grammarPatterns';
import { fullForm, usuallyKana } from '@/utils/grammarNotes';
import { rubySpokenText } from '@/utils/ruby';
import type { Piece } from '@/utils/sentence';
import { SPEAKING_TEST_MAX, unmetWords, type SpeakingWord } from '@/utils/speakingTest';

import { breakDownTexts } from './breakdown';
import { countMyWords, getMyWords } from './myWords';
import { getCustomLists, getWordsInList } from './queries';
import { getWordKnowledge } from './wordStates';

/**
 * The speaking test's data (docs/speaking.md 3.3), temporary like its screen: where a dialogue's words come from (My
 * words or one of the learner's lists), and, per line of the model's answer, the words it used and those the learner
 * hasn't met.
 */

export type DialogueSource = { kind: 'mine' } | { kind: 'list'; id: number };

export interface DialogueSourceOption {
  source: DialogueSource;
  name: string;
  wordCount: number;
}

/** My words, then every list that holds words. */
export async function getDialogueSources(): Promise<DialogueSourceOption[]> {
  const [mine, lists] = await Promise.all([countMyWords(), getCustomLists()]);
  return [
    { source: { kind: 'mine' } as const, name: 'My words', wordCount: mine },
    ...lists.filter((l) => l.wordCount > 0).map((l) => ({ source: { kind: 'list', id: l.id } as const, name: l.name, wordCount: l.wordCount })),
  ];
}

const knowledgeOf = (word: Word): WordKnowledge =>
  word.knowledge === 'known' || word.knowledge === 'learning' ? word.knowledge : 'new';

/** The source's words with how well each is known, in the source's order. */
export async function getDialogueSourceWords(source: DialogueSource): Promise<DialogueSourceWord[]> {
  const words = source.kind === 'mine' ? await getMyWords() : await getWordsInList(source.id);
  return words.map((word) => ({ id: word.id, form: fullForm(word), knowledge: knowledgeOf(word) }));
}

/**
 * A source's words for the recognition test (3.2): studied ones first (known, then learning), then the rest, each in
 * source order, at most `max`. A word usually written in kana is shown in kana, its kanji still accepted.
 */
export async function getSpeakingWords(source: DialogueSource, max = SPEAKING_TEST_MAX): Promise<SpeakingWord[]> {
  const words = source.kind === 'mine' ? await getMyWords() : await getWordsInList(source.id);
  const order = { known: 0, learning: 1, new: 2 } as const;
  const seen = new Set<string>();
  return words
    .map((word, index) => ({ word, index }))
    .sort((a, b) => order[knowledgeOf(a.word)] - order[knowledgeOf(b.word)] || a.index - b.index)
    .filter(({ word }) => (seen.has(word.word) ? false : (seen.add(word.word), true)))
    .slice(0, max)
    .map(({ word }) => {
      const kana = usuallyKana(word.senses);
      return {
        text: kana ? word.reading : word.word,
        reading: word.reading,
        english: word.meaning,
        ...(kana && word.word !== word.reading ? { accept: [word.word] } : {}),
      };
    });
}

export interface DialogueLineWords {
  /** The prompt's words the line uses. */
  used: string[];
  /** Words in the line the learner hasn't met (the basics count as met). */
  unmet: string[];
  /** The line with the breakdown's readings, for furigana. */
  furigana: FuriganaSegment[];
  /** The grammar patterns the line uses, in course order, with the Minna no Nihongo lesson of each (null: not in it). */
  patterns: LinePattern[];
}

export interface LinePattern {
  id: string;
  name: string;
  lesson: number | null;
}

/** The patterns found in broken-down pieces, in course order (patterns outside the book last). */
export function linePatterns(pieces: readonly Piece[]): LinePattern[] {
  return GRAMMAR_PATTERNS.filter((p) => findPattern(p, pieces).length > 0)
    .map((p) => ({ id: p.id, name: patternName(p), lesson: p.mnn }))
    .sort((a, b) => (a.lesson ?? 99) - (b.lesson ?? 99));
}

/** The line's text as furigana segments: each piece's readings, any gap between pieces as plain text. */
export function lineFurigana(text: string, pieces: readonly Piece[]): FuriganaSegment[] {
  const out: FuriganaSegment[] = [];
  let at = 0;
  for (const piece of [...pieces].sort((a, b) => a.start - b.start)) {
    if (piece.start < at) continue;
    if (piece.start > at) out.push({ text: text.slice(at, piece.start) });
    if (piece.kind === 'punctuation') out.push({ text: piece.text });
    else out.push(...piece.furigana);
    at = piece.start + piece.text.length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** Per line, the prompt's words it used and the words in it the learner hasn't met. */
export async function getDialogueLineWords(lines: readonly string[], words: readonly DialogueSourceWord[]): Promise<DialogueLineWords[]> {
  if (lines.length === 0) return [];
  const breakdowns = await breakDownTexts(lines);
  const ids = breakdowns.flatMap((b) => b.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : [])));
  const knowledge = await getWordKnowledge(ids);
  const basics = new Set(DIALOGUE_BASICS);
  return breakdowns.map((b, i) => ({
    used: usedWords(b.pieces, words),
    unmet: unmetWords(b.pieces, knowledge, basics),
    furigana: lineFurigana(lines[i], b.pieces),
    patterns: linePatterns(b.pieces),
  }));
}

/** The reading of each text, from its breakdown (for matching what the recogniser wrote by sound, `readingMatches`). */
export async function getHeardReadings(texts: readonly string[]): Promise<string[]> {
  const wanted = texts.filter((t) => t.trim() !== '');
  if (wanted.length === 0) return [];
  const breakdowns = await breakDownTexts(wanted);
  return breakdowns.map((b, i) => rubySpokenText(lineFurigana(wanted[i], b.pieces)));
}
