import { buildHiveIndex, checkHive, chooseOuter, generateHive, hiveMatches, hiveRank, type HivePuzzle } from '@/utils/daily/hive';
import {
  chooseAutoLevel,
  inKanjiGamePool,
  inWordPool,
  isFragment,
  type DailyKanji,
  type DailyWord,
} from '@/utils/daily/levels';
import { addDays, dayNumber, rotationIndex, rotationPick } from '@/utils/daily/rotation';
import { createRandom, dailySeed } from '@/utils/daily/seed';
import { buildWadoIndex, buildWadoLinks, checkWado, generateWado, wadoAlternatives, type WadoPuzzle } from '@/utils/daily/wado';

let nextId = 1000;
function word(spelling: string, reading: string, extra: Partial<DailyWord> = {}): DailyWord {
  nextId += 100;
  return {
    id: nextId,
    word: spelling,
    reading,
    jlpt: 5,
    usage: 10,
    coreRank: null,
    conjugation: null,
    pos: ['n'],
    firstPos: ['n'],
    misc: [],
    gloss: '',
    ...extra,
  };
}

function kanji(literal: string, jlpt = 5): DailyKanji {
  return { id: literal.codePointAt(0)!, literal, jlpt, onyomi: [], kunyomi: [], meanings: [literal], parts: [literal] };
}

describe('seed and rotation', () => {
  it('gives the same stream for the same day, game and level', () => {
    const a = createRandom(dailySeed('2026-11-04', 'wado', 4));
    const b = createRandom(dailySeed('2026-11-04', 'wado', 4));
    const c = createRandom(dailySeed('2026-11-04', 'wado', 3));
    const first = [a.next(), a.next(), a.next()];
    expect([b.next(), b.next(), b.next()]).toEqual(first);
    expect(c.next()).not.toBe(first[0]);
    expect(first.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('counts days in UTC, across daylight saving and leap years', () => {
    expect(dayNumber('2000-01-01')).toBe(0);
    expect(dayNumber('2026-03-30') - dayNumber('2026-03-28')).toBe(2);
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('uses every item once before any comes back', () => {
    const count = 13;
    for (const pass of [0, 1, 5]) {
      const seen = Array.from({ length: count }, (_, i) => rotationIndex(count, pass * count + i, 'key'));
      expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: count }, (_, i) => i));
    }
    const items = ['a', 'b', 'c'];
    expect(rotationPick(items, '2026-11-04', 'k')).toBe(rotationPick(items, '2026-11-04', 'k'));
  });
});

describe('levels', () => {
  it('builds the pools from the level, usage and kind of word', () => {
    expect(inWordPool(word('学生', 'がくせい', { jlpt: 5 }), 4)).toBe(true);
    expect(inWordPool(word('研究', 'けんきゅう', { jlpt: 4 }), 5)).toBe(false);
    expect(inWordPool(word('公子', 'こうし', { usage: 1 }), 5)).toBe(false);
    expect(inWordPool(word('時半', 'じはん', { pos: ['suf'] }), 5)).toBe(false);
    expect(isFragment(word('的', 'てき', { pos: ['n', 'suf'] }))).toBe(false);
    const kana = { ...word('もう', 'もう', { jlpt: null }), id: 1599 };
    expect(inWordPool({ ...kana, coreRank: 300 }, 5)).toBe(true);
    expect(inWordPool({ ...kana, coreRank: 800 }, 5)).toBe(false);
    expect(inWordPool({ ...kana, coreRank: 800 }, 4)).toBe(true);
    expect(inKanjiGamePool(kana, 1)).toBe(false);
    expect(inKanjiGamePool(word('先ず', 'まず', { misc: ['uk'] }), 5)).toBe(false);
    expect(inKanjiGamePool(word('事にする', 'ことにする', { pos: ['exp', 'vs-i'] }), 5)).toBe(false);
  });

  it('picks Auto from N5 up: the first level under 70%', () => {
    const levels = (shares: number[]) => shares.map((s, i) => ({ level: (5 - i) as 5, known: s * 100, total: 100 }));
    expect(chooseAutoLevel(levels([0.1, 0, 0, 0, 0]))).toBe(5);
    expect(chooseAutoLevel(levels([0.9, 0.7, 0.5, 0, 0]))).toBe(3);
    expect(chooseAutoLevel(levels([1, 1, 1, 1, 1]))).toBe(1);
  });
});

describe('Wadō', () => {
  const links = buildWadoLinks(['学生', '先生', '生活', '生物', '人生', '学者', '先人', '人物', '大学', '活動', '動物']);
  const compound = (centre: string, partner: string, centreFirst: boolean) => ({
    wordId: 1,
    word: centreFirst ? centre + partner : partner + centre,
    reading: '',
    gloss: '',
    usage: 1,
    partner,
    centreFirst,
  });
  const puzzle = (centre: string, arrows: [string, boolean][]): WadoPuzzle => ({
    centre,
    centreId: centre.codePointAt(0)!,
    meanings: [],
    onyomi: [],
    kunyomi: [],
    compounds: arrows.map(([p, first]) => compound(centre, p, first)),
  });

  it('accepts a puzzle only one kanji solves', () => {
    expect(checkWado(puzzle('生', [['学', false], ['先', false], ['活', true], ['物', true]]), links)).toEqual([]);
  });

  it('rejects a puzzle with a second answer', () => {
    // 先→□ and □→物 fit 人 as well as 生 (先人, 人物).
    const two = puzzle('生', [['先', false], ['物', true]]);
    expect(wadoAlternatives('生', two.compounds, links)).toEqual(['人']);
    expect(checkWado(two, links)).toEqual(expect.arrayContaining(['2 compounds, not 4', 'also solved by 人']));
  });

  it('rejects a partner used twice or a wrong spelling', () => {
    const twice = puzzle('生', [['学', false], ['学', true], ['活', true], ['物', true]]);
    expect(checkWado(twice, links)).toContain('a partner kanji appears twice');
    const wrong = puzzle('生', [['学', false], ['先', false], ['活', true], ['物', true]]);
    wrong.compounds[0] = { ...wrong.compounds[0], word: '生学' };
    expect(checkWado(wrong, links)).toContain('生学 is not 学生');
  });

  it('generates the same three puzzles for the same day, each with one answer', () => {
    const words = ['学生', '先生', '生活', '生物', '人生', '一生', '生年', '学者', '大学', '人物', '先人', '中学', '学年', '入学'].map(
      (w, i) => word(w, `よみ${i}`),
    );
    const all = '学生先活物人一年者大中入'.split('').map((k) => kanji(k));
    const index = buildWadoIndex(words, all, 5);
    expect(index.centres).toEqual(expect.arrayContaining(['生', '学']));
    const day = generateWado(index, '2026-11-04');
    expect(generateWado(index, '2026-11-04')).toEqual(day);
    expect(day.puzzles.length).toBeGreaterThan(0);
    for (const p of day.puzzles) expect(checkWado(p, index.links)).toEqual([]);
    expect(new Set(day.puzzles.map((p) => p.centre)).size).toBe(day.puzzles.length);
  });
});

describe('Hive', () => {
  const words = [
    word('学生', 'がくせい'),
    word('学校', 'がっこう'),
    word('大学', 'だいがく'),
    word('大学生', 'だいがくせい'),
    word('小学校', 'しょうがっこう'),
    word('中学', 'ちゅうがく'),
    word('入学', 'にゅうがく'),
    word('学ぶ', 'まなぶ'),
    word('小学生', 'しょうがくせい'),
    word('学者', 'がくしゃ', { jlpt: 4 }),
    word('先生', 'せんせい'),
  ];
  const all = '学生校大小中入者先'.split('').map((k) => kanji(k));

  it('chooses the six kanji that give the centre the most words', () => {
    const outer = chooseOuter('学', words);
    expect(outer).toHaveLength(6);
    expect(outer).toEqual(expect.arrayContaining(['生', '校', '大', '小']));
  });

  it('generates a fair hive with its bonus words', () => {
    const index = buildHiveIndex(words, all, 5);
    expect(index.centres).toEqual(['学']);
    const rare = word('学友', 'がくゆう', { usage: 0 });
    const outside = word('学会', 'がっかい', { usage: 0 });
    const hive = generateHive(index, '2026-11-04', [...words, rare, outside, word('学生', 'がくしょう', { usage: 0 })])!;
    expect(checkHive(hive)).toEqual([]);
    expect(hive.answers.map((w) => w.word)).toContain('学ぶ');
    expect(hive.answers.map((w) => w.word)).not.toContain('先生');
    expect(hive.bonus.map((w) => w.word)).not.toContain('学会');
    // Another reading of an answer's spelling isn't shown twice.
    expect(hive.bonus.map((w) => w.word)).not.toContain('学生');
    expect(hive.answers.find((w) => w.word === '小学校')!.wide).toBe(true);
    expect(hiveMatches(hive, 'ガッコウ').map((w) => w.word)).toEqual(['学校']);
    expect(generateHive(index, '2026-11-04', words)).toEqual(generateHive(index, '2026-11-04', words));
  });

  it('rejects words outside the hive, without the centre, twice, or too few', () => {
    const hive: HivePuzzle = {
      day: '2026-11-04',
      level: 5,
      centre: '学',
      centreId: 1,
      centreMeanings: [],
      outer: ['生', '校', '大', '小', '中', '入'],
      answers: [
        { wordId: 1, word: '学生', reading: 'がくせい', gloss: '', usage: 1, jlpt: 5, wide: false },
        { wordId: 1, word: '学生', reading: 'がくせい', gloss: '', usage: 1, jlpt: 5, wide: false },
        { wordId: 2, word: '先生', reading: 'せんせい', gloss: '', usage: 1, jlpt: 5, wide: false },
      ],
      bonus: [],
    };
    expect(checkHive(hive)).toEqual(
      expect.arrayContaining([
        '学生 twice',
        "先生 doesn't use 学",
        '先生 uses 先, not in the hive',
        '3 words, outside 6–40',
      ]),
    );
  });

  it('ranks by the share found', () => {
    expect(hiveRank(0, 10).name).toBe('見習い');
    expect(hiveRank(3, 10).name).toBe('一人前');
    expect(hiveRank(9, 10).name).toBe('達人');
    expect(hiveRank(10, 10).name).toBe('名人');
  });
});
