/**
 * @jest-environment node
 */
const { WORD_SCORE, learnRanks, wordScore } = require('../wordScore');

const word = (id, extra = {}) => ({ id, word: '語', rank: 100, usage: 0, priority: [], senses: [{ misc: [] }], ...extra });

describe('wordScore', () => {
  it('adds ln(1 + usage), ichi1 and the level bonus', () => {
    expect(wordScore(word(1))).toBe(0);
    expect(wordScore(word(1, { usage: 9 }))).toBeCloseTo(Math.log(10));
    expect(wordScore(word(1, { priority: ['ichi1', 'news1'] }))).toBe(WORD_SCORE.ichi1);
    expect(wordScore(word(1, { priority: ['news1'] }))).toBe(0);
    expect(wordScore(word(1, { vocabJlpt: 5 }))).toBe(WORD_SCORE.level[5]);
    expect(wordScore(word(1, { vocabJlpt: 2 }))).toBe(0);
  });
});

describe('learnRanks', () => {
  const order = (words) => [...learnRanks(words)].sort((a, b) => a[1] - b[1]).map(([id]) => id);

  it('ranks by score, then rank, length and id, 1 first', () => {
    const words = [word(1, { usage: 1 }), word(2, { usage: 50 }), word(3, { vocabJlpt: 5 }), word(4, { word: '語語', usage: 1 }), word(5, { usage: 1, rank: 5 })];
    expect(order(words)).toEqual([2, 3, 5, 1, 4]);
    expect(learnRanks(words).get(2)).toBe(1);
  });

  it('puts usually-kana words, then digit spellings, then sensitive words last', () => {
    const words = [
      word(1, { usage: 100, senses: [{ misc: ['uk'] }] }),
      word(2, { usage: 100, word: '3日' }),
      word(3, { usage: 100, senses: [{ misc: ['derog'] }] }),
      word(4, { usage: 1 }),
    ];
    expect(order(words)).toEqual([4, 3, 2, 1]);
  });
});
