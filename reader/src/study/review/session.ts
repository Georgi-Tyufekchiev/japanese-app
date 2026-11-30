import { ratedOnDay, type Rating } from '@/services/srs/fsrs';
import type { Flashcard, FlashcardReviewResult, FlashcardUndo } from '@/types/review';
import { withIntroductions } from '@/utils/introductions';

/**
 * A flashcard round on the PC, as plain state so the keyboard flow is testable. The rules are KanjiApp's
 * (app/flashcards.tsx): new cards are introduced first and tested a few cards later; Forgot (Again) brings the card back
 * at the end of the round until it is known; the summary counts each card once, by its first rating. The PC
 * adds Undo (docs/pc-reader.md 4.9).
 */

/** review: today's due and new cards. practice: extra rounds of cards not due, logged as practice. */
export type RoundMode = 'review' | 'practice';

export interface Round {
  mode: RoundMode;
  /** The round's steps: introductions, tests, and cards brought back by Again. */
  cards: Flashcard[];
  index: number;
  showBack: boolean;
  /** Each card's first rating this round, in order: the summary. */
  firstRatings: { key: string; rating: Rating }[];
  /** Ratings that can be taken back, newest last, with the round as it was before each. */
  undoable: { before: Omit<Round, 'undoable'>; undo: FlashcardUndo }[];
}

/** A card in a session: a word's English -> Japanese card is a card of its own. */
export const cardKey = (card: Pick<Flashcard, 'kind' | 'refId' | 'produce'>) =>
  `${card.kind}:${card.refId}${card.produce ? ':produce' : ''}`;

export function startRound(cards: readonly Flashcard[], mode: RoundMode): Round {
  const steps = withIntroductions(cards, (c) => c.isNew).map((s) => (s.intro ? { ...s.item, intro: true } : s.item));
  return { mode, cards: steps, index: 0, showBack: false, firstRatings: [], undoable: [] };
}

export const currentCard = (round: Round): Flashcard | null => round.cards[round.index] ?? null;

export const isFinished = (round: Round) => round.index >= round.cards.length;

/** The cards whose backs are wanted now: the current card and the next one (loaded ahead, so its back shows at once). */
export function cardsAhead(round: Round): Flashcard[] {
  const ahead = round.cards.slice(round.index, round.index + 2);
  return ahead.filter((card, i) => ahead.findIndex((other) => cardKey(other) === cardKey(card)) === i);
}

/** A practice rating (Missed / Knew it) rather than the four FSRS ratings. */
export const isPractice = (round: Round, card: Flashcard) => round.mode === 'practice' || card.practice === true;

/**
 * Only Forgot / Fine are offered: in practice, and on a card already rated today (only a day's first rating moves
 * a card's memory, so Slow / Instant would log a grade that changes nothing). Graded like the phone: the review is
 * logged as practice only in a practice round (`isPractice`), not for a card rated today.
 */
export const twoButtons = (round: Round, card: Flashcard) => isPractice(round, card) || ratedOnDay(card.memory);

export const reveal = (round: Round): Round => ({ ...round, showBack: true });

/** "Got it" on an introduction: nothing rated or logged; its test comes a few cards later. */
export const meet = (round: Round): Round => ({ ...round, index: round.index + 1, showBack: false });

/** The round after the current card was rated and saved. */
export function rated(round: Round, rating: Rating, result: Pick<FlashcardReviewResult, 'memory' | 'undo'>): Round {
  const card = currentCard(round);
  if (!card) return round;
  const { undoable, ...before } = round;
  const key = cardKey(card);
  const first = round.firstRatings.some((r) => r.key === key) ? round.firstRatings : [...round.firstRatings, { key, rating }];
  // Again: the card is due again today, so it comes back at the end of the round with its new memory.
  const cards =
    rating === 'again' ? [...round.cards, { ...card, memory: result.memory, isNew: false, intro: false }] : round.cards;
  return {
    ...round,
    cards,
    index: round.index + 1,
    showBack: false,
    firstRatings: first,
    undoable: [...undoable, { before, undo: result.undo }],
  };
}

/** The last rating taken back: the round as it was, the card showing its back to be rated again. */
export function undone(round: Round): { round: Round; undo: FlashcardUndo } | null {
  const last = round.undoable[round.undoable.length - 1];
  if (!last) return null;
  return { round: { ...last.before, showBack: true, undoable: round.undoable.slice(0, -1) }, undo: last.undo };
}

/** Cards still to be rated when a round is ended early (Esc): each counted once, introductions included. */
export function cardsLeft(round: Round): number {
  const rated = new Set(round.firstRatings.map((r) => r.key));
  return new Set(round.cards.slice(round.index).map(cardKey).filter((key) => !rated.has(key))).size;
}

export function summary(round: Round): { reviewed: number; remembered: number } {
  return {
    reviewed: round.firstRatings.length,
    remembered: round.firstRatings.filter((r) => r.rating !== 'again').length,
  };
}

/**
 * The rating a number key gives: 1-4 are Forgot, Slow, Fine, Instant; with two buttons (`twoButtons`) 1 is Forgot
 * and 2-4 Fine. Null for any other key.
 */
export function ratingForKey(key: string, twoButtons: boolean): Rating | null {
  const ratings: Record<string, Rating> = twoButtons
    ? { '1': 'again', '2': 'good', '3': 'good', '4': 'good' }
    : { '1': 'again', '2': 'hard', '3': 'good', '4': 'easy' };
  return ratings[key] ?? null;
}
