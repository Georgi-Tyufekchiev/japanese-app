import { describe, expect, it } from 'vitest';

import type { CardMemory } from '@/services/srs/fsrs';
import type { Flashcard, FlashcardUndo } from '@/types/review';
import { INTRO_GAP } from '@/utils/introductions';

import { cardsAhead, cardsLeft, currentCard, isFinished, meet, rated, ratingForKey, reveal, startRound, summary, twoButtons, undone } from '../session';

const memory: CardMemory = { stability: 3, difficulty: 5, state: 2, reps: 2, lapses: 0, lastReview: '2026-10-01T00:00:00Z' };

function card(refId: number, isNew = false): Flashcard {
  return {
    kind: 'word',
    refId,
    label: `w${refId}`,
    reading: null,
    conjugation: null,
    furigana: [],
    meaning: null,
    memory: isNew ? null : memory,
    isNew,
  };
}

const undoFor = (refId: number): FlashcardUndo => ({ kind: 'word', refId, logId: refId, before: null });
const result = (refId: number) => ({ memory, undo: undoFor(refId) });

describe('a flashcard round', () => {
  it("wants the current card's back and the next one's, each once", () => {
    const round = startRound([card(1), card(2), card(3)], 'review');
    expect(cardsAhead(round).map((c) => c.refId)).toEqual([1, 2]);
    expect(cardsAhead(rated(round, 'good', result(1))).map((c) => c.refId)).toEqual([2, 3]);
    // A new card's introduction and its test are the same card: loaded once.
    const intro = startRound([card(7, true)], 'review');
    expect(cardsAhead(intro).map((c) => c.refId)).toEqual([7]);
    expect(cardsAhead({ ...round, index: 3 })).toEqual([]);
  });

  it('introduces a new card first and tests it later', () => {
    const round = startRound([card(1, true), card(2), card(3), card(4), card(5)], 'review');
    expect(round.cards[0]).toMatchObject({ refId: 1, intro: true });
    const test = round.cards.findIndex((c, i) => i > 0 && c.refId === 1);
    expect(test).toBe(INTRO_GAP + 1);
    expect(round.cards[test].intro).toBeUndefined();
    expect(meet(round).index).toBe(1);
  });

  it('brings a card marked Again back at the end, and counts each card once', () => {
    let round = reveal(startRound([card(1), card(2)], 'review'));
    round = rated(round, 'again', result(1));
    expect(round.cards.map((c) => c.refId)).toEqual([1, 2, 1]);
    round = rated(round, 'good', result(2));
    round = rated(round, 'good', result(1));
    expect(isFinished(round)).toBe(true);
    expect(summary(round)).toEqual({ reviewed: 2, remembered: 1 });
  });

  it('takes ratings back one by one, newest first, back to the rated card', () => {
    let round = startRound([card(1), card(2)], 'review');
    round = rated(reveal(round), 'again', result(1));
    round = rated(reveal(round), 'good', result(2));

    const second = undone(round)!;
    expect(second.undo.refId).toBe(2);
    expect(currentCard(second.round)?.refId).toBe(2);
    expect(second.round.showBack).toBe(true);

    const first = undone(second.round)!;
    expect(first.undo.refId).toBe(1);
    expect(first.round.cards.map((c) => c.refId)).toEqual([1, 2]);
    expect(first.round.firstRatings).toEqual([]);
    expect(undone(first.round)).toBeNull();
  });

  it('maps number keys to ratings, with Missed / Knew it in practice', () => {
    expect(['1', '2', '3', '4', '5'].map((k) => ratingForKey(k, false))).toEqual(['again', 'hard', 'good', 'easy', null]);
    expect(['1', '2', '3', '4'].map((k) => ratingForKey(k, true))).toEqual(['again', 'good', 'good', 'good']);
  });
});

describe('twoButtons', () => {
  it('offers only Forgot / Fine in practice and on a card already rated today', () => {
    const today = { ...memory, lastReview: new Date().toISOString() };
    const review = startRound([card(1)], 'review');
    expect(twoButtons(review, card(1))).toBe(false);
    expect(twoButtons(review, { ...card(1), memory: today })).toBe(true);
    expect(twoButtons(review, { ...card(1), practice: true })).toBe(true);
    expect(twoButtons(startRound([card(1)], 'practice'), card(1))).toBe(true);
    // The card Forgot brought back is rated today, so its second showing has two buttons.
    expect(twoButtons(review, { ...card(1), memory: today, isNew: false })).toBe(true);
  });
});

describe('cardsLeft', () => {
  it('counts the cards still to rate once each, nothing when the round is through', () => {
    let round = startRound([card(1), card(2), card(3)], 'review');
    expect(cardsLeft(round)).toBe(3);
    round = rated(reveal(round), 'again', result(1));
    // Card 1 comes back at the end, but it was rated already: 2 and 3 are left.
    expect(cardsLeft(round)).toBe(2);
    round = rated(reveal(round), 'good', result(2));
    round = rated(reveal(round), 'good', result(3));
    round = rated(reveal(round), 'good', result(1));
    expect(isFinished(round)).toBe(true);
    expect(cardsLeft(round)).toBe(0);
  });

  it('counts a new card still being introduced', () => {
    expect(cardsLeft(startRound([card(1, true)], 'review'))).toBe(1);
  });
});
