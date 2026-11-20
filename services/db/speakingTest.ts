import type { Word, WordKnowledge } from '@/types/kanji';
import { DIALOGUE_BASICS, usedWords, type DialogueSourceWord } from '@/utils/dialoguePrompt';
import { fullForm } from '@/utils/grammarNotes';
import { unmetWords } from '@/utils/speakingTest';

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

export interface DialogueLineWords {
  /** The prompt's words the line uses. */
  used: string[];
  /** Words in the line the learner hasn't met (the basics count as met). */
  unmet: string[];
}

/** Per line, the prompt's words it used and the words in it the learner hasn't met. */
export async function getDialogueLineWords(lines: readonly string[], words: readonly DialogueSourceWord[]): Promise<DialogueLineWords[]> {
  if (lines.length === 0) return [];
  const breakdowns = await breakDownTexts(lines);
  const ids = breakdowns.flatMap((b) => b.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : [])));
  const knowledge = await getWordKnowledge(ids);
  const basics = new Set(DIALOGUE_BASICS);
  return breakdowns.map((b) => ({ used: usedWords(b.pieces, words), unmet: unmetWords(b.pieces, knowledge, basics) }));
}
