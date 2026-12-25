import { isHumanTranslation } from './learningEvidence';
import type { FeedLine } from './reelsFeed';
import { phraseTranslation } from './reelsPhrases';

/** Which English a line shows: a person's, the PC's AI one (utils/songHints.ts) or Apple's. The last two carry ✦. */
export interface CardEnglish {
  text: string;
  by: 'human' | 'pc' | 'apple';
}

/**
 * The English to show under a card's line: a person's, else the PC's, else Apple's. `stored` is the song's translation,
 * `hints` the PC's English by line. All of the card's line comes from one of them, never half from each. Display only:
 * what may be asked or what a word means is never read from this.
 */
export function cardEnglish(
  line: Pick<FeedLine, 'i' | 'until'>,
  stored: { source: string; lines: Readonly<Record<number, string>> } | null | undefined,
  hints: Readonly<Record<number, string>> | undefined,
): CardEnglish | null {
  const own = phraseTranslation(line, stored?.lines);
  if (own && isHumanTranslation(stored)) return { text: own, by: 'human' };
  const pc = phraseTranslation(line, hints);
  if (pc) return { text: pc, by: 'pc' };
  return own ? { text: own, by: 'apple' } : null;
}
