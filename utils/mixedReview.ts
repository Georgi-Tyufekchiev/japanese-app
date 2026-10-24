import type { Flashcard } from '@/types/review';

import { shuffle } from './drills';

/**
 * One mixed review from its kinds (kanji, verbs, adjectives): the cards to rate normally (due or new) from
 * every kind shuffled together, then the not-due practice top-ups, also shuffled.
 */
export function orderMix(groups: Flashcard[][], random: () => number = Math.random): Flashcard[] {
  const cards = groups.flat();
  return [...shuffle(cards.filter((c) => !c.practice), random), ...shuffle(cards.filter((c) => c.practice), random)];
}
