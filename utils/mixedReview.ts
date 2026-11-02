import type { Flashcard, MixedCards } from '@/types/review';

import { shuffle } from './drills';

/** Every group of a mixed review's cards: kanji, verbs, adjectives, then each extra list. */
export function mixGroups(cards: MixedCards): Flashcard[][] {
  return [cards.kanji, cards.verbs, cards.adjectives, ...cards.extras];
}

/** How many cards a mixed review holds. */
export function mixTotal(cards: MixedCards): number {
  return mixGroups(cards).reduce((total, group) => total + group.length, 0);
}

/**
 * One mixed review from its kinds (kanji, verbs, adjectives): the cards to rate normally (due or new) from
 * every kind shuffled together, then the not-due practice top-ups, also shuffled.
 */
export function orderMix(groups: Flashcard[][], random: () => number = Math.random): Flashcard[] {
  const cards = groups.flat();
  return [...shuffle(cards.filter((c) => !c.practice), random), ...shuffle(cards.filter((c) => c.practice), random)];
}
