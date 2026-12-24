import type { KanjiWord } from '@/types/kanji';

import { usuallyKana } from './grammarNotes';

/** JMdict marks words usually written in kana (出来る, 下さい) with 'uk' on their first sense. */
export const isUsuallyKana = (word: KanjiWord): boolean => usuallyKana(word.senses);

/** A word the learner knows, studies, or has in one of their lists or My words. */
export function isLearnersWord(word: KanjiWord): boolean {
  return word.knowledge === 'known' || word.knowledge === 'learning' || word.inList === true;
}

/** The JMdict entry a word id belongs to (ids are `ent_seq * 100 + spelling index`). */
const entryOf = (word: KanjiWord): number => Math.floor(word.id / 100);

/**
 * The words that can cue or illustrate `literal` on a card: two or more characters, one spelling per JMdict
 * entry, those usually written in kana only after the rest, and the learner's own words (known, studied or in a
 * list) before the others. Within each tier the order is the query's usefulness order.
 */
export function exampleWordsFor(words: KanjiWord[], literal: string): KanjiWord[] {
  const seen = new Set<number>();
  const unique = words.filter((w) => {
    if (!w.word.includes(literal) || Array.from(w.word).length < 2 || seen.has(entryOf(w))) return false;
    seen.add(entryOf(w));
    return true;
  });
  const tier = (w: KanjiWord): number => (isUsuallyKana(w) ? 2 : 0) + (isLearnersWord(w) ? 0 : 1);
  return unique
    .map((word, index) => ({ word, index }))
    .sort((a, b) => tier(a.word) - tier(b.word) || a.index - b.index)
    .map((item) => item.word);
}

/** The words on a kanji's flashcard back: the first `count` of `exampleWordsFor`. */
export function cardWords(words: KanjiWord[], literal: string, count: number): KanjiWord[] {
  return exampleWordsFor(words, literal).slice(0, count);
}
