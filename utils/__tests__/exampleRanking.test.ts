import type { WordKnowledge } from '@/types/kanji';
import {
  CARD_ROTATION,
  EASY_CORE_RANK,
  EXAMPLE_BAND,
  grammarMet,
  isEasyKanaWord,
  lookupWordIds,
  nearDuplicateKey,
  pickForCard,
  rankExamples,
  unknownWords,
  unseenGrammar,
  unstartedKanji,
  type ExampleCandidate,
  type LearnerView,
} from '@/utils/exampleRanking';
import { GRAMMAR_PATTERNS, getPattern, patternsInLine } from '@/utils/grammarPatterns';
import type { Piece } from '@/utils/sentence';

/**
 * A word piece; `facts` are the word's level, core rank and first part of speech (a hiragana word is easy with any of
 * the first two, or as a grammar word), `steps` its conjugation.
 */
const word = (id: number, text: string, facts: { vocabJlpt?: number; coreRank?: number; pos?: string } = {}, steps: string[] = []) =>
  ({
    kind: 'word',
    text,
    start: 0,
    match: {
      word: {
        id,
        word: text,
        reading: text,
        conjugation: null,
        vocabJlpt: facts.vocabJlpt ?? null,
        coreRank: facts.coreRank,
        senses: [{ pos: [facts.pos ?? 'n'], glosses: [], misc: [] }],
      },
      steps,
    },
    furigana: [],
    alternatives: [],
  }) as unknown as Piece;
const grammar = (text: string) => ({ kind: 'grammar', text, start: 0, grammar: { text }, furigana: [] }) as unknown as Piece;

const view = (knowledge: [number, WordKnowledge][] = [], started: string[] = [], lesson: number | null = null): LearnerView => ({
  knowledge: new Map(knowledge),
  startedKanji: new Set(started.map((ch) => ch.codePointAt(0) ?? 0)),
  lesson,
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

  it('counts new words written with an unstarted kanji, not the word itself, known, learning or easy kana words', () => {
    const pieces = [word(1, '食べる'), word(2, '買う'), word(3, '映画'), word(4, 'きれい', { vocabJlpt: 5 }), word(5, '本'), grammar('を')];
    const knowledge: [number, WordKnowledge][] = [[3, 'known'], [5, 'learning']];
    expect(unknownWords(pieces, view(knowledge), 1)).toBe(1);
    expect(unknownWords(pieces, view(knowledge))).toBe(2);
    // Started kanji make a new word readable.
    expect(unknownWords(pieces, view(knowledge, ['買']), 1)).toBe(0);
  });

  it('counts a new kana word unless it is easy (N5, or a core rank up to EASY_CORE_RANK)', () => {
    const kanawanai = word(6, 'かなわない');
    expect(unknownWords([kanawanai], view())).toBe(1);
    expect(unknownWords([kanawanai], view([[6, 'learning']]))).toBe(0);
    expect(unknownWords([kanawanai], view([[6, 'known']]))).toBe(0);
    expect(unknownWords([word(7, 'ちょっと', { vocabJlpt: 5, coreRank: 264 })], view())).toBe(0);
    expect(unknownWords([word(8, 'とても', { coreRank: 33 })], view())).toBe(0);
    expect(unknownWords([word(9, 'きっと', { vocabJlpt: 4, coreRank: 443 })], view())).toBe(1);
    const noun = [{ pos: ['n'], glosses: [], misc: [] }];
    expect(isEasyKanaWord({ vocabJlpt: null, coreRank: EASY_CORE_RANK, senses: noun })).toBe(true);
    expect(isEasyKanaWord({ vocabJlpt: null, coreRank: EASY_CORE_RANK + 1, senses: noun })).toBe(false);
    expect(isEasyKanaWord({ vocabJlpt: 4, senses: noun })).toBe(false);
  });

  it('never counts small grammar words (left to the patterns), katakana words or numbers', () => {
    expect(unknownWords([word(2, 'お', { pos: 'pref' }), word(3, 'な', { pos: 'prt' }), word(4, 'さん', { pos: 'suf' })], view())).toBe(0);
    expect(unknownWords([word(4, 'エスペラント'), word(5, '１９'), word(6, 'ゆっくり', { vocabJlpt: 3, coreRank: 603, pos: 'adv' })], view())).toBe(1);
  });

  it('counts a hiragana word unless a pattern of the line covers it (the pattern counts it)', () => {
    // でしょうか is the でしょう pattern's; として has none.
    expect(unknownWords([word(1, 'でしょうか', { pos: 'exp' })], view())).toBe(0);
    expect(unknownWords([word(2, 'として', { pos: 'exp' })], view())).toBe(1);
  });

  it('lists the words that can be unknown, for the knowledge query: kanji words and kana words that are not easy', () => {
    const pieces = [word(1, '食べる'), word(2, '買う'), word(4, 'きれい', { vocabJlpt: 5 }), word(6, 'かなわない'), grammar('を')];
    expect(lookupWordIds(pieces)).toEqual([1, 2, 6]);
    expect(lookupWordIds(pieces, 1)).toEqual([2, 6]);
  });
});

describe('unseenGrammar', () => {
  // 食べたい: 〜たい, N5, Minna no Nihongo lesson 13.
  const tabetai = [word(1, '食べたい', {}, ['Want to'])];
  const tai = getPattern('tai');

  it('finds the pattern the test relies on', () => {
    expect(tai).toMatchObject({ level: 5, mnn: 13 });
    expect(patternsInLine(tabetai).map((p) => p.id)).toEqual(['tai']);
  });

  it("counts the patterns of a later lesson than the learner's", () => {
    expect(unseenGrammar(tabetai, { lesson: 10 })).toBe(1);
    expect(unseenGrammar(tabetai, { lesson: 13 })).toBe(0);
    expect(unseenGrammar(tabetai, { lesson: 25 })).toBe(0);
    // を is lesson 6.
    expect(unseenGrammar([word(2, '本'), grammar('を')], { lesson: 6 })).toBe(0);
    expect(unseenGrammar([word(2, '本'), grammar('を')], { lesson: 5 })).toBe(1);
  });

  it('with no lesson set, counts the patterns above N5', () => {
    expect(unseenGrammar(tabetai, { lesson: null })).toBe(0);
    expect(grammarMet({ level: 4, mnn: 17 }, null)).toBe(false);
    expect(grammarMet({ level: 5, mnn: 40 }, null)).toBe(true);
  });

  it('counts a pattern the book does not teach when it is above N5, whatever the lesson', () => {
    expect(grammarMet({ level: 4, mnn: null }, 50)).toBe(false);
    expect(grammarMet({ level: 3, mnn: null }, 10)).toBe(false);
    expect(grammarMet({ level: 5, mnn: null }, 1)).toBe(true);
    // A real one, found by its first conjugation step.
    const outside = GRAMMAR_PATTERNS.find((p) => p.mnn === null && p.level < 5 && (p.detect.steps?.length ?? 0) > 0);
    expect(outside).toBeDefined();
    const pieces = [word(3, '何か', {}, [outside?.detect.steps?.[0] ?? ''])];
    expect(patternsInLine(pieces)).toContain(outside);
    expect(unseenGrammar(pieces, { lesson: 50 })).toBeGreaterThanOrEqual(1);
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

  it('counts grammar beyond the lesson as a hurdle like an unknown word, before unstarted kanji and quality', () => {
    const later = line(1, 16, [word(1, '食べたい', {}, ['Want to'])], 90, '食べたい');
    const unknown = line(2, 16, [word(2, 'かなわない')], 80);
    const plain = { ...line(3, 16, [word(3, '映画')], 10), japanese: '映画映画映画映画'.padEnd(16, 'あ') };
    // Lesson 10: 〜たい (lesson 13) and かなわない are one hurdle each; the kanji-heavy, low-quality plain line wins.
    expect(rankExamples([later, unknown, plain], view([[1, 'known'], [3, 'known']], [], 10)).map((l) => l.id)).toEqual([3, 2, 1]);
    // Lesson 13: 〜たい is met, and its one unstarted kanji beats the plain line's eight.
    expect(rankExamples([later, unknown, plain], view([[1, 'known'], [3, 'known']], [], 13)).map((l) => l.id)).toEqual([1, 3, 2]);
  });

  it('puts lines the breakdown does not find the word in after those it does, hurdles or not', () => {
    const linked = line(1, 16, [word(9, 'きれい', { vocabJlpt: 5 })], 90);
    const found = line(2, 16, [word(7, '切る'), word(8, '映画')], 50);
    expect(rankExamples([linked, found], view(), { exceptWordId: 7 }).map((l) => l.id)).toEqual([2, 1]);
    // Without a word (a pattern's lines) nothing is missing.
    expect(rankExamples([linked, found], view()).map((l) => l.id)).toEqual([1, 2]);
  });

  it('puts lines that write the word in its own kanji spelling before kana or another spelling, before hurdles', () => {
    /** 猫 (id 7) as the line writes it: `as` is the spelling the piece was matched by, `common` false for another one. */
    const cat = (text: string, as: string, common = true, extra: Partial<{ usage: number; kanaUsage: number; misc: string[] }> = {}) => {
      const piece = word(7, text) as Extract<Piece, { kind: 'word' }>;
      Object.assign(piece.match.word, { word: as, reading: 'ねこ', common, usage: extra.usage ?? 300, kanaUsage: extra.kanaUsage });
      if (extra.misc) piece.match.word.senses[0].misc.push(...extra.misc);
      return piece;
    };
    const katakana = line(1, 16, [cat('ネコ', 'ネコ', false)], 90);
    const hiragana = line(2, 16, [cat('ねこ', '猫')], 90);
    const kanji = line(3, 16, [cat('猫', '猫'), word(8, '映画')], 50);
    // The kanji line wins although 映画 is a hurdle and its quality is lower.
    expect(rankExamples([katakana, hiragana, kanji], view(), { exceptWordId: 7 }).map((l) => l.id)).toEqual([3, 1, 2]);
    // Another kanji spelling of the entry (鉤 for 鍵) is marked less common by the breakdown: it doesn't count.
    const variant = line(4, 16, [cat('貓', '貓', false), word(8, '映画')], 50);
    expect(rankExamples([katakana, variant], view(), { exceptWordId: 7 }).map((l) => l.id)).toEqual([1, 4]);
    // As an alternative of the piece (お願いします read as お願い + ます) the word counts too.
    const alternative = word(9, '猫') as Extract<Piece, { kind: 'word' }>;
    alternative.alternatives.push(cat('猫', '猫').match);
    expect(rankExamples([katakana, line(5, 16, [alternative, word(8, '映画')], 50)], view(), { exceptWordId: 7 }).map((l) => l.id)).toEqual([5, 1]);
    // A word usually written in kana (uk), or that the corpus writes in kana at least as often as not: no preference.
    for (const extra of [{ misc: ['uk'] }, { usage: 300, kanaUsage: 200 }]) {
      const kana = line(1, 16, [cat('ねこ', '猫', true, extra)], 90);
      const written = line(3, 16, [cat('猫', '猫', true, extra), word(8, '映画')], 50);
      expect(rankExamples([kana, written], view(), { exceptWordId: 7 }).map((l) => l.id)).toEqual([1, 3]);
    }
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
