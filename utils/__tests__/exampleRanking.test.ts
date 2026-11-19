import type { WordKnowledge } from '@/types/kanji';
import {
  CARD_ROTATION,
  EXAMPLE_BAND,
  kanjiWordIds,
  nearDuplicateKey,
  pickForCard,
  rankExamples,
  unknownWords,
  unstartedKanji,
  type ExampleCandidate,
  type LearnerView,
} from '@/utils/exampleRanking';
import type { Piece } from '@/utils/sentence';

const word = (id: number, text: string) =>
  ({ kind: 'word', text, start: 0, match: { word: { id } }, furigana: [], alternatives: [] }) as unknown as Piece;
const grammar = (text: string) => ({ kind: 'grammar', text, start: 0 }) as unknown as Piece;

const view = (knowledge: [number, WordKnowledge][] = [], started: string[] = []): LearnerView => ({
  knowledge: new Map(knowledge),
  startedKanji: new Set(started.map((ch) => ch.codePointAt(0) ?? 0)),
});

/** A line of `length` characters (padded with あ) with the given word pieces. */
const line = (id: number, length: number, pieces: Piece[], quality = 70, prefix = ''): ExampleCandidate => ({
  id,
  japanese: (prefix || `L${id}`).padEnd(length, 'あ'),
  quality,
  pieces,
});

describe('unstartedKanji and unknownWords', () => {
  it('counts the kanji the learner has not started', () => {
    expect(unstartedKanji('食べ物を買う', view([], ['食']).startedKanji)).toBe(2);
    expect(unstartedKanji('たべもの', view().startedKanji)).toBe(0);
  });

  it('counts new words written with an unstarted kanji, not the word itself, known, learning or kana words', () => {
    const pieces = [word(1, '食べる'), word(2, '買う'), word(3, '映画'), word(4, 'きれい'), word(5, '本'), grammar('を')];
    const knowledge: [number, WordKnowledge][] = [[3, 'known'], [5, 'learning']];
    expect(unknownWords(pieces, view(knowledge), 1)).toBe(1);
    expect(unknownWords(pieces, view(knowledge))).toBe(2);
    // Started kanji make a new word readable.
    expect(unknownWords(pieces, view(knowledge, ['買']), 1)).toBe(0);
  });

  it('lists the words that are written with a kanji, for the knowledge query', () => {
    const pieces = [word(1, '食べる'), word(2, '買う'), word(4, 'きれい'), grammar('を')];
    expect(kanjiWordIds(pieces)).toEqual([1, 2]);
    expect(kanjiWordIds(pieces, 1)).toEqual([2]);
  });
});

describe('nearDuplicateKey', () => {
  it('folds width, punctuation and final particles', () => {
    expect(nearDuplicateKey('誰かいる？')).toBe(nearDuplicateKey('誰かいるの？'));
    expect(nearDuplicateKey('行くよね。')).toBe(nearDuplicateKey('行く'));
    expect(nearDuplicateKey('ＡＢＣ　です')).toBe('ABCです');
    expect(nearDuplicateKey('猫が好き')).not.toBe(nearDuplicateKey('犬が好き'));
  });
});

describe('rankExamples', () => {
  const noUnknown = view([], ['食', '買', '映', '画']);

  it('puts lines inside the length band before the others, whatever else they score', () => {
    const short = line(1, 5, [], 100);
    const long = line(2, EXAMPLE_BAND.max + 5, [], 100);
    const inside = line(3, 12, [word(9, '映画')], 10);
    expect(rankExamples([short, long, inside], view()).map((l) => l.id)).toEqual([3, 1, 2]);
  });

  it('prefers fewer unknown words, then fewer unstarted kanji, then quality, then the length nearest 16, then the id', () => {
    const hard = line(1, 16, [word(5, '映画'), word(6, '買う'), word(8, '食べる')], 90);
    const oneUnknown = line(2, 16, [word(5, '映画'), word(6, '買う')], 60);
    const known = line(3, 16, [word(5, '映画')], 50);
    const v = view([[5, 'known']]);
    expect(rankExamples([hard, oneUnknown, known], v).map((l) => l.id)).toEqual([3, 2, 1]);

    // Same unknown words: fewer unstarted kanji first.
    const manyKanji = { ...line(4, 16, [], 80), japanese: '映画を見に行く約束をした。' };
    const fewKanji = { ...line(5, 16, [], 80), japanese: '映画の話をしたいな。ああ' };
    expect(rankExamples([manyKanji, fewKanji], view()).map((l) => l.id)).toEqual([5, 4]);

    // Ties: quality, then closeness to 16 characters, then id.
    const a = line(10, 20, [], 70);
    const b = line(11, 16, [], 70);
    const c = line(12, 16, [], 80);
    const d = line(9, 16, [], 70);
    expect(rankExamples([a, b, c, d], view()).map((l) => l.id)).toEqual([12, 9, 11, 10]);
  });

  it('is stable: the same candidates in any order give the same ranking', () => {
    const lines = [line(1, 16, [], 70), line(2, 16, [], 70), line(3, 14, [], 70), line(4, 18, [], 70)];
    const expected = rankExamples(lines, noUnknown).map((l) => l.id);
    expect(rankExamples([...lines].reverse(), noUnknown).map((l) => l.id)).toEqual(expected);
  });

  it('keeps the better of two near-duplicates, and skips keys already shown', () => {
    const better = { ...line(1, 16, [], 80), japanese: '誰かいるの？' };
    const worse = { ...line(2, 16, [], 60), japanese: '誰かいる？' };
    const other = { ...line(3, 16, [], 50), japanese: '猫がいる。' };
    const ranked = rankExamples([worse, other, better], view());
    expect(ranked.map((l) => l.id)).toEqual([1, 3]);
    expect(rankExamples([worse, other, better], view(), { seenKeys: [nearDuplicateKey('猫がいる')] }).map((l) => l.id)).toEqual([1]);
  });

  it("does not count the card's own word as unknown, and narrows the band when asked", () => {
    const own = line(1, 20, [word(7, '食べる')], 70);
    const rival = line(2, 20, [word(8, '映画')], 70);
    expect(rankExamples([rival, own], view(), { exceptWordId: 7 }).map((l) => l.id)).toEqual([1, 2]);
    // A drill that allows 18 characters: both lines are over the band, the order falls back to the other keys.
    const fits = line(3, 17, [], 10);
    expect(rankExamples([own, fits], view(), { bandMax: 18 }).map((l) => l.id)).toEqual([3, 1]);
  });
});

describe('pickForCard', () => {
  const ranked = ['a', 'b', 'c', 'd', 'e'];

  it('takes the best line while the word is not known', () => {
    for (const day of ['2026-11-01', '2026-11-02', '2026-11-03']) expect(pickForCard(ranked, 7, false, day)).toBe('a');
    expect(pickForCard([], 7, false, '2026-11-01')).toBeNull();
  });

  it('rotates among the best three by day once the word is known, the same all day', () => {
    const days = Array.from({ length: 40 }, (_, i) => `2026-11-${String((i % 28) + 1).padStart(2, '0')}-${i}`);
    const seen = new Set(days.map((day) => pickForCard(ranked, 7, true, day)));
    expect([...seen].sort()).toEqual(ranked.slice(0, CARD_ROTATION));
    expect(pickForCard(ranked, 7, true, '2026-11-05')).toBe(pickForCard(ranked, 7, true, '2026-11-05'));
    expect(pickForCard(['only'], 7, true, '2026-11-05')).toBe('only');
    // Two words do not all rotate in step.
    const steps = days.map((day) => ranked.indexOf(pickForCard(ranked, 7, true, day) ?? '') === ranked.indexOf(pickForCard(ranked, 8, true, day) ?? ''));
    expect(steps.some((same) => !same)).toBe(true);
  });
});
