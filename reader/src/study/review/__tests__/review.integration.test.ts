import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { setDatabase } from '@/services/db/connection';
import {
  getFlashcardQueue,
  getFlashcardSettings,
  getSlippingCards,
  recordFlashcardReview,
  undoFlashcardReview,
} from '@/services/db/flashcards';
import { addMyWords } from '@/services/db/myWords';
import { searchWordsInGroup } from '@/services/db/words';
import { NO_WORD_FILTERS } from '@/types/words';
import { saveLine } from '@/services/db/savedLines';
import { setLeitnerStatus } from '@/services/db/writing';
import { SLIP_LAPSES, type Flashcard } from '@/types/review';

import { engineDatabase, type SqlEngine } from '../../../db/engine';
import { openTestConnection } from '../../../db/__tests__/wasmSupport';
import { loadCardDetails, spokenText } from '../cardDetails';
import { currentCard, meet, rated, reveal, startRound, undone } from '../session';

/** The Words tab's search, as the palette and the phone search. */
const searchWords = (text: string) => searchWordsInGroup(text, NO_WORD_FILTERS, 20);

// A flashcard round as Study runs it, over SQLite WebAssembly and the real dictionary.
describe('a review on the PC', () => {
  let engine: SqlEngine;
  const count = (sql: string) => Number(engine.first(sql, [])?.n);

  beforeAll(async () => {
    ({ engine } = await openTestConnection());
    setDatabase(engineDatabase(engine));
  });
  afterAll(() => setDatabase(null));

  it("gets a started kanji's card, shows its back, rates it and takes the rating back", async () => {
    await setLeitnerStatus('食'.codePointAt(0)!, 1);
    const queue = await getFlashcardQueue(await getFlashcardSettings(), new Date());
    const card = queue.fresh.find((c) => c.label === '食') as Flashcard;
    expect(card).toMatchObject({ kind: 'kanji', isNew: true });

    // A new card is introduced first; its test is the first real review.
    let round = startRound([card], 'review');
    expect(currentCard(round)?.intro).toBe(true);
    round = reveal(meet(round));
    expect(currentCard(round)?.intro).toBeFalsy();

    const details = await loadCardDetails(card);
    expect(details?.kind).toBe('kanji');
    expect(spokenText(card, details, true)).toBe('ショク、く.う');

    const result = await recordFlashcardReview(card.kind, card.refId, 'again');
    round = rated(round, 'again', result);
    expect(round.cards).toHaveLength(3);
    expect(count("SELECT count(*) AS n FROM review_log WHERE mode = 'flashcard'")).toBe(1);

    const back = undone(round)!;
    await undoFlashcardReview(back.undo);
    expect(count("SELECT count(*) AS n FROM review_log WHERE mode = 'flashcard'")).toBe(0);
    expect(count("SELECT count(*) AS n FROM srs_cards")).toBe(0);
    expect(back.round.showBack).toBe(true);
  });

  it('says a verb in the ます form while the learner has those on, and loads its example', async () => {
    const [taberu] = await searchWords('食べる');
    const card: Flashcard = {
      kind: 'word',
      refId: taberu.id,
      label: taberu.word,
      reading: taberu.reading,
      conjugation: taberu.conjugation,
      furigana: taberu.furigana,
      meaning: taberu.meaning,
      memory: null,
      isNew: true,
    };
    expect(spokenText(card, null, true)).toBe('たべます');
    expect(spokenText(card, null, false)).toBe('たべる');
    const details = await loadCardDetails(card);
    expect(details?.kind === 'word' && details.example?.pieces.length).toBeGreaterThan(0);

    // A line saved for the word is its example (and a context card's front), as on the phone.
    await saveLine({ text: 'パンを食べる。', translation: 'I eat bread.', translationBy: null, card: null, wordId: taberu.id, sourceKind: 'youtube', sourceRef: 'IxcAKhB3_HI', sourceTitle: 'A', startMs: 0, endMs: 1000 });
    const withLine = await loadCardDetails(card);
    expect(withLine?.kind === 'word' && withLine.example?.saved?.text).toBe('パンを食べる。');
  });

  it('reviews the cards that keep slipping: due ones as usual, the others as practice', async () => {
    const [school] = await searchWords('学校');
    const day = (d: number) => new Date(2026, 9, d, 12);
    // Only My words' word cards are scheduled.
    await addMyWords([school.id], day(1));
    await recordFlashcardReview('word', school.id, 'good', { now: day(1) });
    for (let d = 2; d <= 7; d += 1) await recordFlashcardReview('word', school.id, 'again', { now: day(d) });
    const cards = await getSlippingCards(day(8));
    expect(cards.map((c) => c.refId)).toContain(school.id);
    const card = cards.find((c) => c.refId === school.id)!;
    expect(card.memory?.lapses).toBeGreaterThanOrEqual(SLIP_LAPSES);
    expect(card.practice).toBeUndefined();
  });
});
