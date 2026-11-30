import type { FuriganaSegment, Word } from '@/types/kanji';
import { conjugate, formsCode, isVerbGroup, wordGroup, type ConjugatedForm } from '@/utils/conjugation';
import { shuffle } from '@/utils/drills';
import { surfaceFurigana } from '@/utils/sentence';

/**
 * The list review (practice only): "meaning" asks what a word means and how it is read; "produce" shows the
 * English and asks for the Japanese; "forms" asks for one basic form of a verb, adjective or noun (食べる -> polite
 * negative, 学生 -> past).
 */
export type ReviewMode = 'meaning' | 'produce' | 'forms';

export interface ReviewCard {
  word: Word;
  /** Forms mode: the form asked for. */
  form?: ConjugatedForm;
}

/** Forms a beginner is asked for: the basic ones, not the dictionary form itself. */
const SKIPPED = new Set(['dictionary', 'plain']);


/** One card per word, in random order; forms mode skips words that don't conjugate. */
export function buildReviewCards(words: readonly Word[], mode: ReviewMode, random: () => number = Math.random): ReviewCard[] {
  if (mode !== 'forms') return shuffle(words, random).map((word) => ({ word }));
  return shuffle(words, random).flatMap((word) => {
    const forms = conjugate(word.word, word.reading, formsCode(word)).filter((f) => f.basic && !SKIPPED.has(f.key));
    if (forms.length === 0) return [];
    return [{ word, form: forms[Math.floor(random() * forms.length)] }];
  });
}

/** A verb as a beginner first meets it: the polite ます form, with furigana (食べる -> 食べます). */
export interface PoliteVerb {
  written: string;
  reading: string;
  furigana: FuriganaSegment[];
}

/** The ます form of a verb (nouns + する included: 勉強 -> 勉強します); null for anything else. */
export function politeVerb(word: Pick<Word, 'word' | 'reading' | 'conjugation' | 'furigana'>): PoliteVerb | null {
  const group = wordGroup(word.conjugation);
  if (!group || !isVerbGroup(group)) return null;
  const masu = conjugate(word.word, word.reading, word.conjugation).find((f) => f.key === 'masu');
  if (!masu) return null;
  return { written: masu.written, reading: masu.reading, furigana: surfaceFurigana(word, masu.written) };
}
