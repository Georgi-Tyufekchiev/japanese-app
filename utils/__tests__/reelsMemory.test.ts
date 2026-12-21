import { mulberry32, type SongPiece } from '../reelsFeed';
import { LAST_KEYS, RETURN_MAX, RETURN_MIN, quizWordByNeed, rankGroups, returnSlot, startQuizWords, type WordQuiz } from '../reelsMemory';

// Invented words only.
const piece = (id: number): SongPiece => ({ surface: `ご${id}`, reading: null, kind: 'word', wordId: id, gloss: `gloss ${id}`, furigana: [{ text: `ご${id}`, reading: null }] });
const quiz = (entries: [number, 'right' | 'wrong', number][]): WordQuiz => new Map(entries.map(([id, result, at]) => [id, { result, at }]));

describe('quizWordByNeed', () => {
  const words = [piece(1), piece(2), piece(3)];

  it('a word last answered wrong comes first, the most recent miss first', () => {
    const wq = quiz([[1, 'right', 50], [2, 'wrong', 10], [3, 'wrong', 20]]);
    for (let s = 1; s < 8; s++) expect(quizWordByNeed(words, wq, mulberry32(s))?.wordId).toBe(3);
    expect(quizWordByNeed(words, quiz([[1, 'wrong', 90], [2, 'wrong', 10], [3, 'right', 99]]), mulberry32(1))?.wordId).toBe(1);
  });

  it('then a word never asked, then the one asked longest ago', () => {
    const asked = quiz([[1, 'right', 300], [2, 'right', 100]]);
    for (let s = 1; s < 8; s++) expect(quizWordByNeed(words, asked, mulberry32(s))?.wordId).toBe(3); // never asked
    const all = quiz([[1, 'right', 300], [2, 'right', 100], [3, 'right', 200]]);
    expect(quizWordByNeed(words, all, mulberry32(1))?.wordId).toBe(2); // asked longest ago
  });

  it('ties are broken by the random function: the same seed the same word, other seeds other words', () => {
    const picks = new Set<number>();
    for (let s = 1; s <= 30; s++) picks.add(quizWordByNeed(words, new Map(), mulberry32(s))?.wordId as number);
    expect(picks.size).toBeGreaterThan(1);
    expect(quizWordByNeed(words, undefined, mulberry32(9))?.wordId).toBe(quizWordByNeed(words, new Map(), mulberry32(9))?.wordId);
  });

  it('no candidates: null', () => {
    expect(quizWordByNeed([], new Map(), mulberry32(1))).toBeNull();
  });
});

describe('rankGroups', () => {
  const list = ['a', 'b', 'c', 'd', 'e'].map((key) => ({ key }));

  it('groups never shown first (their order kept), then the shown ones, the longest ago first', () => {
    const seen = new Map([['b', 500], ['d', 100], ['e', 100]]);
    expect(rankGroups(list, seen).map((c) => c.key)).toEqual(['a', 'c', 'd', 'e', 'b']);
  });

  it('with no memory the list is unchanged (a copy); nothing is dropped', () => {
    expect(rankGroups(list, undefined).map((c) => c.key)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(rankGroups(list, new Map())).not.toBe(list);
    expect(rankGroups(list, new Map(list.map((c, n) => [c.key, 10 - n]))).map((c) => c.key)).toEqual(['e', 'd', 'c', 'b', 'a']);
  });
});

describe('returnSlot', () => {
  it('a missed question returns 5 to 8 cards later, every value reachable', () => {
    expect([RETURN_MIN, RETURN_MAX]).toEqual([5, 8]);
    const seen = new Set<number>();
    for (let s = 1; s <= 200; s++) {
      const at = returnSlot(10, mulberry32(s));
      expect(at).toBeGreaterThanOrEqual(10 + RETURN_MIN);
      expect(at).toBeLessThanOrEqual(10 + RETURN_MAX);
      seen.add(at - 10);
    }
    expect([...seen].sort()).toEqual([5, 6, 7, 8]);
    expect(returnSlot(3, () => 0)).toBe(8);
    expect(returnSlot(3, () => 0.999)).toBe(11);
  });
});

describe('startQuizWords', () => {
  it('the word ids last missed, the most recent first; right answers are not in it', () => {
    const wq = quiz([[5, 'wrong', 100], [6, 'right', 900], [7, 'wrong', 300], [8, 'wrong', 200]]);
    expect(startQuizWords(wq)).toEqual([7, 8, 5]);
    expect(startQuizWords(wq, 2)).toEqual([7, 8]);
    expect(startQuizWords(new Map())).toEqual([]);
    expect(startQuizWords(undefined)).toEqual([]);
  });

  it('keeps 20 keys for a session start', () => {
    expect(LAST_KEYS).toBe(20);
  });
});
