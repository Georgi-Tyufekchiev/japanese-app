import type { Word } from '@/types/kanji';
import { buildReviewCards } from '@/utils/wordReview';

const word = (id: number, text: string, reading: string, conjugation: string | null): Word => ({
  id,
  word: text,
  reading,
  furigana: [],
  senses: [{ pos: [], glosses: ['x'], misc: [] }],
  meaning: 'x',
  jlpt: null,
  rank: 1,
  conjugation,
  usage: 0,
  pitch: [],
});

const words = [word(1, '食べる', 'たべる', 'v1'), word(2, '静か', 'しずか', 'adj-na'), word(3, '本', 'ほん', null)];

describe('buildReviewCards', () => {
  it('asks every word for its meaning, in random order', () => {
    const cards = buildReviewCards(words, 'meaning', () => 0.5);
    expect(cards.map((c) => c.word.id).sort()).toEqual([1, 2, 3]);
    expect(cards.every((c) => c.form === undefined)).toBe(true);
  });

  it('asks verbs and adjectives for one basic form other than the dictionary form', () => {
    for (const r of [0, 0.3, 0.99]) {
      const cards = buildReviewCards(words, 'forms', () => r);
      expect(cards.map((c) => c.word.id).sort()).toEqual([1, 2]);
      for (const card of cards) {
        expect(card.form?.basic).toBe(true);
        expect(['dictionary', 'plain']).not.toContain(card.form?.key);
      }
    }
  });
});
