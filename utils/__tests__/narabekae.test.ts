import type { DailyLevel } from '@/types/daily';
import {
  checkNarabekae,
  checkNarabekaeFile,
  chunkWindows,
  NARABEKAE_FILE_FORMAT,
  narabekaeEntry,
  narabekaeForDay,
  narabekaeItem,
  permutations,
  windowProblem,
  type NarabekaeEntry,
  type NarabekaeLevelFile,
  type NarabekaeSource,
  type PairScore,
} from '@/utils/daily/narabekae';
import {
  narabekaeCounts,
  narabekaeFinished,
  narabekaeGoTo,
  narabekaePlace,
  narabekaeSetOrder,
  narabekaeSubmit,
  narabekaeTakeBack,
  newNarabekaePlay,
  parseNarabekaeResult,
  toNarabekaeResult,
  type NarabekaePlay,
} from '@/utils/daily/narabekaePlay';
import { addDays } from '@/utils/daily/rotation';
import { narabekaeShare } from '@/utils/daily/share';
import type { Piece } from '@/utils/sentence';

// A tiny sentence by hand: words (ids 1…) and particles, as the breakdown gives them.
let start = 0;
let nextId = 1;
const at = (text: string) => {
  const s = start;
  start += text.length;
  return s;
};
const word = (text: string, pos = 'n'): Piece =>
  ({
    kind: 'word',
    text,
    start: at(text),
    furigana: [],
    alternatives: [],
    match: { word: { id: nextId++, word: text, reading: text, senses: [{ pos: [pos], glosses: [text], misc: [] }], conjugation: pos === 'v5r' ? 'v5r' : null }, steps: [] },
  }) as unknown as Piece;
const particle = (text: string): Piece => ({ kind: 'grammar', text, start: at(text), furigana: [], grammar: { text, kind: 'particle', meaning: text, note: '' } }) as Piece;
const stop = (text: string): Piece => ({ kind: 'punctuation', text, start: at(text) });

function sentence(): NarabekaeSource {
  start = 0;
  nextId = 1;
  // 私は 毎朝 公園で 犬と 走ります。
  const pieces = [word('私'), particle('は'), word('毎朝', 'n-t'), word('公園'), particle('で'), word('犬'), particle('と'), word('走ります', 'v5r'), stop('。')];
  return { sentenceId: 7, text: pieces.map((p) => p.text).join(''), english: 'I run with the dog in the park every morning.', pieces, patternId: null, highlight: [] };
}

// The corpus likes exactly the sentence's own joins.
const keyOf = (s: NarabekaeSource, text: string) => {
  const p = s.pieces.find((x) => x.text === text)!;
  return p.kind === 'word' ? String(p.match.word.id) : `g:${p.text}`;
};
const liking = (s: NarabekaeSource, pairs: [string, string][]): PairScore => {
  const known = new Map(pairs.map(([a, b]) => [`${keyOf(s, a)} ${keyOf(s, b)}`, 2]));
  return (prev, next) => known.get(`${prev} ${next}`) ?? 0;
};

describe('narabekae', () => {
  it('lists every order of four once', () => {
    const all = permutations(4);
    expect(all).toHaveLength(24);
    expect(new Set(all.map((o) => o.join())).size).toBe(24);
  });

  it('blanks four phrases in a row, leaving enough sentence around them', () => {
    const s = sentence();
    expect(chunkWindows(s).map((w) => w.chunks)).toEqual([['私は', '毎朝', '公園で', '犬と']]);
    // A pattern outside the four leaves nothing to blank.
    expect(chunkWindows({ ...s, highlight: [7] })).toEqual([]);
  });

  it('takes its chunks from the parser’s phrases when the breakdown has them', () => {
    const s = sentence();
    // The parse cuts as the card does: the same window.
    const same = [[0, 2], [2, 4], [4, 7], [7, 9], [9, 14]].map(([b, e], k, all) => ({ start: b, end: e, head: k + 1 < all.length ? all.length - 1 : -1 }));
    expect(chunkWindows({ ...s, phrases: same }).map((w) => w.chunks)).toEqual([['私は', '毎朝', '公園で', '犬と']]);
    // The parse keeps 毎朝公園で as one phrase: its four phrases are the whole sentence, with nothing around the blanks,
    // so the card's window is the one left.
    const merged = [[0, 2], [2, 7], [7, 9], [9, 14]].map(([b, e], k, all) => ({ start: b, end: e, head: k + 1 < all.length ? all.length - 1 : -1 }));
    expect(chunkWindows({ ...s, phrases: merged }).map((w) => w.chunks)).toEqual([['私は', '毎朝', '公園で', '犬と']]);
  });

  it('skips a sentence another order reads as well, and keeps one whose joins only fit in order', () => {
    const s = sentence();
    const [window] = chunkWindows(s);
    expect(windowProblem(s.pieces, window, () => 0)).toMatch(/reads as well/);
    const fits = liking(s, [
      ['は', '毎朝'],
      ['毎朝', '公園'],
      ['で', '犬'],
      ['と', '走ります'],
    ]);
    expect(windowProblem(s.pieces, window, fits)).toBeNull();
  });

  it('rejects two chunks ending in the same particle (they could swap)', () => {
    start = 0;
    nextId = 1;
    const pieces = [word('昨日', 'n-t'), word('駅'), particle('で'), word('友達'), particle('と'), word('店'), particle('で'), word('会いました', 'v5r'), stop('。')];
    const s: NarabekaeSource = { sentenceId: 8, text: '', english: null, pieces, patternId: null, highlight: [] };
    const [window] = chunkWindows(s);
    expect(windowProblem(pieces, window, () => 5)).toBe('two chunks end in the same particle');
  });


  it('never cuts a word at a blank: after a prefix, before a suffix, between a bare noun and the next word', () => {
    start = 0;
    nextId = 1;
    // 今日 母に お 電話を かけて 話した。 (お / 電話 would be a cut)
    const pieces = [word('今日', 'n-t'), word('母'), particle('に'), word('お', 'pref'), word('電話'), particle('を'), word('かけて', 'v1'), word('話した', 'v5s'), stop('。')];
    const windows = chunkWindows({ pieces, highlight: [] });
    expect(windows.some((w) => w.chunks.includes('お'))).toBe(false);
    expect(windows.every((w) => w.chunks.every((c) => c.length >= 2))).toBe(true);
    // 毎朝 is a time word, so 毎朝 / 公園で stays a fair cut.
    expect(chunkWindows(sentence()).length).toBe(1);
  });

  it('keeps a sentence as a pool entry that solves back to the sentence, and deals it shuffled with a ★', () => {
    const s = sentence();
    const fits = liking(s, [
      ['は', '毎朝'],
      ['毎朝', '公園'],
      ['で', '犬'],
      ['と', '走ります'],
    ]);
    const entry = narabekaeEntry(s, fits)!;
    expect(entry).toMatchObject({ before: '', chunks: ['私は', '毎朝', '公園で', '犬と'], after: '走ります。' });
    expect(narabekaeEntry(s, () => 0)).toBeNull();
    const item = narabekaeItem(entry, 42);
    expect(item.answer.map((c) => item.chunks[c])).toEqual(entry.chunks);
    expect(item.answer).not.toEqual([0, 1, 2, 3]);
    expect(narabekaeItem(entry, 42)).toEqual(item);
  });
});

const entry = (sentenceId: number, patternId: string | null): NarabekaeEntry => ({
  sentenceId,
  patternId,
  text: `前${sentenceId}あいうえ後`,
  english: null,
  before: `前${sentenceId}`,
  chunks: ['あ', 'い', 'う', 'え'],
  after: '後',
});

const file = (entries: NarabekaeEntry[], level: DailyLevel = 4): NarabekaeLevelFile => ({ format: NARABEKAE_FILE_FORMAT, level, dictVersion: 'test', entries });

describe('narabekae: the day from the pool file', () => {
  const days = Array.from({ length: 90 }, (_, i) => addDays('2026-11-01', i));

  it('gives five fair sentences a day, never a pattern twice, the same for the same day', () => {
    // Eight patterns, one to six sentences each.
    const pool = file(Array.from({ length: 8 }, (_, p) => Array.from({ length: p % 6 + 1 }, (_, k) => entry(p * 10 + k, `p${p}`))).flat());
    expect(checkNarabekaeFile(pool)).toEqual([]);
    for (const day of days) expect(checkNarabekae(narabekaeForDay(pool, day))).toEqual([]);
    expect(narabekaeForDay(pool, '2026-12-01')).toEqual(narabekaeForDay(file(pool.entries), '2026-12-01'));
  });

  it('brings a pattern back with its next sentence, and one with a single sentence less often', () => {
    const pool = file([...Array.from({ length: 6 }, (_, p) => Array.from({ length: 4 }, (_, k) => entry(p * 10 + k, `p${p}`))).flat(), entry(99, 'lone')]);
    const shown = days.flatMap((d) => narabekaeForDay(pool, d).items);
    const count = (id: number) => shown.filter((i) => i.sentenceId === id).length;
    // Each of p0's four sentences in turn, not the same one again and again.
    expect([0, 1, 2, 3].map(count).every((n) => n > 0)).toBe(true);
    expect(count(99)).toBeLessThan(shown.filter((i) => i.patternId === 'p0').length / 2);
  });

  it('mixes sentences without a pattern into a level with few patterns (N3), and goes by sentence at N2–N1', () => {
    const few = file([...Array.from({ length: 5 }, (_, p) => entry(p, `p${p}`)), ...Array.from({ length: 40 }, (_, k) => entry(100 + k, null))], 3);
    expect(checkNarabekaeFile(few)).toEqual([]);
    const items = days.slice(0, 10).flatMap((d) => narabekaeForDay(few, d).items);
    expect(items.filter((i) => i.patternId === null).length).toBeGreaterThan(15);
    for (const day of days) expect(checkNarabekae(narabekaeForDay(few, day))).toEqual([]);

    const free = file(Array.from({ length: 30 }, (_, k) => entry(k, null)), 2);
    const week = days.slice(0, 6).flatMap((d) => narabekaeForDay(free, d).items.map((i) => i.sentenceId));
    expect(new Set(week).size).toBe(30);
  });

  it('finds what is wrong with a file or a day', () => {
    expect(checkNarabekaeFile(file([entry(1, 'a'), entry(1, 'b')]))).toEqual(expect.arrayContaining(['a sentence twice', 'only 2 patterns']));
    expect(checkNarabekaeFile(file([{ ...entry(1, null), after: 'x' }]))[0]).toMatch(/don't make it/);
    const day = narabekaeForDay(file(Array.from({ length: 5 }, (_, k) => entry(k, null)), 1), '2026-11-04');
    expect(checkNarabekae(day)).toEqual([]);
    expect(checkNarabekae({ ...day, items: day.items.slice(1) })).toEqual(['4 sentences']);
    expect(checkNarabekae({ ...day, items: [{ ...day.items[0], answer: [0, 1, 2, 3] }, ...day.items.slice(1)] }).some((p) => p.includes('the answer reads') || p.includes('shown in order'))).toBe(true);
  });
});

describe('narabekae: playing', () => {
  const puzzle = narabekaeForDay(file(Array.from({ length: 5 }, (_, k) => entry(k, null)), 2), '2026-11-04');
  const solve = (play: NarabekaePlay, right: boolean) => {
    const item = play.puzzle.items[play.current];
    const order = right ? item.answer : [...item.answer].reverse();
    let p = play;
    for (const c of order) p = narabekaePlace(p, c);
    return narabekaeSubmit(p);
  };

  it('places chunks in the blanks, moves a placed one, takes one back, and submits only four', () => {
    let play = newNarabekaePlay(puzzle);
    play = narabekaePlace(play, 2);
    play = narabekaePlace(play, 0);
    play = narabekaePlace(play, 2);
    expect(play.placed[0]).toEqual([0, 2]);
    expect(narabekaeSubmit(play).outcome).toBeNull();
    play = narabekaeTakeBack(play);
    expect(play.placed[0]).toEqual([0]);
    play = narabekaeSetOrder(play, [3, 3, 1, 9, 0, 2]);
    expect(play.placed[0]).toEqual([3, 1, 0, 2]);
  });

  it('scores the ★ as the exam does and full orders apart, once per sentence, and keeps the result', () => {
    let play = newNarabekaePlay(puzzle);
    const first = solve(play, true);
    expect(first.outcome).toEqual({ order: true, star: true });
    play = first.play;
    expect(play.current).toBe(1);
    // A submitted sentence can't change.
    expect(narabekaePlace(narabekaeGoTo(play, 0), 1)).toEqual(narabekaeGoTo(play, 0));
    for (const right of [false, true, true, false]) play = solve(play, right).play;
    expect(narabekaeFinished(play)).toBe(true);
    const { orders, stars } = narabekaeCounts(play);
    expect(orders).toBe(3);
    // A reversed order never has the ★ right (four distinct chunks), so exactly the three in order.
    expect(stars).toBe(3);
    const result = toNarabekaeResult(play);
    expect(result).toMatchObject({ finished: true, solved: true, score: stars });
    expect(parseNarabekaeResult(result.result)).toEqual(play);
    expect(parseNarabekaeResult('{"v":2}')).toBeNull();
    expect(narabekaeShare(play)).toMatch(/^並べ替え Narabekae · 2026-11-04 · N2\n[🟩🟨⬛]{5} ★ \d\/5 · in order 3$/u);
  });

  it('is not solved with fewer than three ★ right', () => {
    let play = newNarabekaePlay(puzzle);
    for (let i = 0; i < 5; i += 1) play = solve(play, false).play;
    expect(narabekaeCounts(play)).toEqual({ orders: 0, stars: 0, done: 5 });
    expect(toNarabekaeResult(play)).toMatchObject({ finished: true, solved: false, score: 0 });
  });
});
