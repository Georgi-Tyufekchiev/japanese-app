import type { Word } from '@/types/kanji';
import { conjugate, type ConjugatedForm } from '@/utils/conjugation';
import { shuffle } from '@/utils/drills';

/**
 * The list review (practice only): "meaning" asks what a word means and how it is read; "forms" asks
 * for one basic form of a verb or adjective (食べる -> polite negative).
 */
export type ReviewMode = 'meaning' | 'forms';

export interface ReviewCard {
  word: Word;
  /** Forms mode: the form asked for. */
  form?: ConjugatedForm;
}

/** Forms a beginner is asked for: the basic ones, not the dictionary form itself. */
const SKIPPED = new Set(['dictionary', 'plain']);


/** One card per word, in random order; forms mode skips words that don't conjugate. */
export function buildReviewCards(words: readonly Word[], mode: ReviewMode, random: () => number = Math.random): ReviewCard[] {
  if (mode === 'meaning') return shuffle(words, random).map((word) => ({ word }));
  return shuffle(words, random).flatMap((word) => {
    const forms = conjugate(word.word, word.reading, word.conjugation).filter((f) => f.basic && !SKIPPED.has(f.key));
    if (forms.length === 0) return [];
    return [{ word, form: forms[Math.floor(random() * forms.length)] }];
  });
}
