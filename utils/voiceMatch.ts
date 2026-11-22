import { katakanaToHiragana } from './kana';

/**
 * Whether what the recogniser heard is the word the learner meant to say (docs/speaking.md 3.2, shared from V1): by
 * spelling (as written, in kana, or an accepted spelling) or else by sound (a reading of what was heard, from the
 * breakdown: `getHeardReadings` in services/db/voiceMatch.ts), so a homophone passes too, which is fair for speaking.
 */

/** The word to be said. */
export interface VoiceTarget {
  /** As written. */
  text: string;
  /** In kana. */
  reading: string;
  /** Other spellings a recogniser may fairly write (下さい for ください). */
  accept?: readonly string[];
}

/** What the recogniser wrote: its best guess and the others. */
export interface Heard {
  transcript: string;
  alternatives: readonly string[];
}

/** The verdict: not the word, or the word by spelling or (`byReading`) by sound. */
export type HeardMatch = { matched: false; byReading?: undefined } | { matched: true; byReading: boolean };

/** Punctuation, spaces and symbols a recogniser may add, none of which the learner says. */
const NOT_SPOKEN = /[\s\p{P}\p{S}]/gu;

/** What is compared: width-folded (NFKC), in hiragana, lower case, without punctuation or spaces. */
export function normalizeHeard(text: string): string {
  return katakanaToHiragana(text.normalize('NFKC')).replace(NOT_SPOKEN, '').toLowerCase();
}

/**
 * Whether what was heard sounds like the word: a reading of the transcript or an alternative (from the breakdown)
 * equals the word's reading. Catches a phrase written with other kanji or kana than the list's; a homophone with other
 * kanji also passes.
 */
export function readingMatches(expected: VoiceTarget, heardReadings: readonly string[]): boolean {
  const wanted = normalizeHeard(expected.reading);
  return heardReadings.some((reading) => normalizeHeard(reading) === wanted);
}

/** Whether the transcript (or one of its alternatives) is the word: as written, in kana, or an accepted spelling. */
export function heardMatches(expected: VoiceTarget, transcript: string, alternatives: readonly string[] = []): boolean {
  const wanted = new Set([expected.text, expected.reading, ...(expected.accept ?? [])].map(normalizeHeard));
  return [transcript, ...alternatives].some((heard) => {
    const normal = normalizeHeard(heard);
    return normal !== '' && wanted.has(normal);
  });
}

/** The texts whose readings decide a match by sound: the transcript, then the alternatives. */
export const heardTexts = (heard: Heard): string[] => [heard.transcript, ...heard.alternatives];

/** Spelling first; by sound only when the spelling misses (`heardReadings`: the readings of `heardTexts`). */
export function matchHeard(expected: VoiceTarget, heard: Heard, heardReadings: readonly string[] = []): HeardMatch {
  if (heardMatches(expected, heard.transcript, heard.alternatives)) return { matched: true, byReading: false };
  return readingMatches(expected, heardReadings) ? { matched: true, byReading: true } : { matched: false };
}
