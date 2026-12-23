import {
  accuracy,
  chooseGaps,
  choicesFor,
  distractors,
  echoPieces,
  hitFrequency,
  isNewBest,
  isTiny,
  judge,
  lineEnd,
  mixTypes,
  missedPlan,
  multiplier,
  newRun,
  pausePoint,
  points,
  rank,
  readableShare,
  recordEcho,
  recordHit,
  recordMiss,
  replayRange,
  retryGaps,
  rng,
  scriptOf,
  shortGlossMax,
  wrapUnits,
  type Run,
  type Judgement,
} from '../gapGame';
import type { FeedLine, FeedSong, PieceKind, SongPiece, WordKnowledge } from '../reelsFeed';

// Invented fixtures only, never real lyrics. Times are ms (the prototype used seconds).

function w(surface: string, wordId: number, extra?: Partial<SongPiece>): SongPiece {
  return { surface, reading: null, kind: 'word', wordId, gloss: `gloss ${wordId}`, furigana: [{ text: surface, reading: null }], ...extra };
}
function other(kind: PieceKind, surface: string): SongPiece {
  return { surface, reading: null, kind, wordId: null, gloss: null, furigana: [{ text: surface, reading: null }] };
}
function line(i: number, tMs: number | null, pieces: SongPiece[], extra?: Partial<FeedLine>): FeedLine {
  return { i, tMs, text: pieces.map((p) => p.surface).join(''), jp: true, repeat: 1, firstIndex: i, pieces, ...extra };
}
const song1 = (lines: FeedLine[]): FeedSong => ({ slug: 'invented', lines });
const knowing =
  (map: Record<number, WordKnowledge>) =>
  (id: number): WordKnowledge =>
    map[id] ?? 'new';

// Invented words: ids 1-9 (none is a tiny kana piece, so the distractor rules leave them all to choose from).
const song: FeedSong = song1([
  line(0, 1000, [w('あおぞら', 1), other('grammar', 'の'), w('そらいろ', 2), other('punct', '、'), other('unknown', 'Wow')]),
  line(1, 5000, [w('ひかり', 3), w('ゆうやけ', 4), w('うみなり', 5)]),
  line(2, 9000, [w('くもり', 6), w('あまやどり', 7)]),
  line(3, 13000, [w('はなびら', 8)]),
  line(4, 17000, [other('unknown', 'Yeah'), other('grammar', 'を')]),
  line(5, 21000, [w('くもり', 6), w('あまやどり', 7)], { firstIndex: 2, repeat: 2 }),
  { i: 6, tMs: 25000, text: 'plain english', jp: false, repeat: 1, firstIndex: 6, pieces: [] },
  line(7, null, [w('ほしぞら', 9)]),
]);

function allGapPieces(gaps: Record<number, number[]>): [number, number][] {
  const out: [number, number][] = [];
  for (const k of Object.keys(gaps)) for (const p of gaps[Number(k)]) out.push([Number(k), p]);
  return out;
}

// ---- gaps ----

test('level one prefers a learning piece over a barred one', () => {
  const gaps = chooseGaps(song, knowing({ 3: 'learning' }), { level: 'one', seed: 1 });
  expect(gaps[1]).toEqual([0]);
});

test('level one: a barred piece in a near line beats a barred piece in a locked line', () => {
  // line 2 has barred 6 and 7 (locked); line 3 has only 8 (near). Each line still gets its own single gap.
  const gaps = chooseGaps(song, knowing({}), { level: 'one', seed: 2 });
  expect(gaps[3]).toHaveLength(1);
  expect(song.lines[3].pieces[gaps[3][0]].wordId).toBe(8);
  expect(gaps[2]).toHaveLength(1);
});

test('level one: with only known words a clear word with a gloss still plays', () => {
  const gaps = chooseGaps(song, knowing({ 1: 'known', 2: 'known' }), { level: 'one', seed: 3 });
  expect(gaps[0]).toHaveLength(1);
  const piece = song.lines[0].pieces[gaps[0][0]];
  expect(piece.kind).toBe('word');
  expect(piece.gloss).toBeTruthy();
});

test('level one: a clear word without a gloss is not used', () => {
  const noGloss = song1([line(0, 1000, [w('あお', 1, { gloss: null })])]);
  expect(chooseGaps(noGloss, knowing({ 1: 'known' }), { level: 'one', seed: 1 })).toEqual({});
});

test('never a grammar, punct or unknown piece, in either level', () => {
  const allKnown = { 1: 'known', 2: 'known', 3: 'known', 4: 'known', 5: 'known', 6: 'known', 7: 'known', 8: 'known' } as const;
  for (const level of ['one', 'all'] as const) {
    for (const known of [{}, allKnown] as Record<number, WordKnowledge>[]) {
      const gaps = chooseGaps(song, knowing(known), { level, seed: 5 });
      for (const [li, p] of allGapPieces(gaps)) {
        const piece = song.lines[li].pieces[p];
        expect(piece.kind).toBe('word');
        expect(piece.wordId).not.toBeNull();
      }
    }
  }
});

test('a line with no word pieces, a plain line and a line with no time have no gaps', () => {
  const gaps = chooseGaps(song, knowing({}), { level: 'all', seed: 1 });
  expect(gaps[4]).toBeUndefined();
  expect(gaps[6]).toBeUndefined();
  expect(gaps[7]).toBeUndefined();
});

test('level one gives at most one gap per line', () => {
  const gaps = chooseGaps(song, knowing({ 3: 'learning', 4: 'learning' }), { level: 'one', seed: 4 });
  for (const li of Object.keys(gaps)) expect(gaps[Number(li)].length).toBeLessThanOrEqual(1);
});

test('level all: every learning and barred word, in order, and known words are left alone', () => {
  const gaps = chooseGaps(song, knowing({ 3: 'learning', 4: 'known' }), { level: 'all', seed: 1 });
  expect(gaps[1]).toEqual([0, 2]);
  expect(gaps[0]).toEqual([0, 2]);
});

test('level all: a fully known line has no gap', () => {
  expect(chooseGaps(song, knowing({ 8: 'known' }), { level: 'all', seed: 1 })[3]).toBeUndefined();
});

test('a repeat group gets the same gap in every line, for every seed', () => {
  for (let seed = 0; seed < 25; seed++) {
    const gaps = chooseGaps(song, knowing({}), { level: 'one', seed });
    expect(gaps[5]).toEqual(gaps[2]);
  }
});

test('deterministic by seed; the seed can change the choice', () => {
  const a = chooseGaps(song, knowing({}), { level: 'one', seed: 'x' });
  const b = chooseGaps(song, knowing({}), { level: 'one', seed: 'x' });
  expect(a).toEqual(b);
  const seen = new Set<string>();
  for (let seed = 0; seed < 40; seed++) seen.add(JSON.stringify(chooseGaps(song, knowing({}), { level: 'one', seed })));
  expect(seen.size).toBeGreaterThan(1);
});

test('rng is deterministic and in [0, 1)', () => {
  const a = rng('s');
  const b = rng('s');
  for (let n = 0; n < 50; n++) {
    const x = a();
    expect(x).toBe(b());
    expect(x).toBeGreaterThanOrEqual(0);
    expect(x).toBeLessThan(1);
  }
});

// ---- distractors and choices ----

test('distractors: 3 distinct surfaces, never the answer by wordId or surface', () => {
  const answer = song.lines[1].pieces[0];
  const d = distractors(song, answer, 7);
  expect(d).toHaveLength(3);
  expect(new Set(d).size).toBe(3);
  expect(d).not.toContain(answer.surface);
});

test('distractors skip a piece with the answer wordId even under another surface', () => {
  const tricky = song1([line(0, 1000, [w('あお', 1), w('アオ', 1), w('そら', 2), w('かぜ', 3), w('うみ', 4), w('はな', 5)])]);
  for (let seed = 0; seed < 30; seed++) {
    const d = distractors(tricky, tricky.lines[0].pieces[0], seed);
    expect(d).not.toContain('アオ');
    expect(d).not.toContain('あお');
    expect(d).toHaveLength(3);
  }
});

test('distractors prefer the same length', () => {
  const lenSong = song1([line(0, 1000, [w('あお', 1), w('そら', 2), w('かぜ', 3), w('うみ', 4), w('ひかりの', 5), w('はな', 6)])]);
  for (let seed = 0; seed < 20; seed++) {
    const d = distractors(lenSong, lenSong.lines[0].pieces[0], seed);
    expect(d).toHaveLength(3);
    expect(d.every((s) => s.length === 2)).toBe(true);
  }
});

test('distractors fall back to other lengths, and to fewer than 3 without crashing', () => {
  const small = song1([line(0, 1000, [w('あお', 1), w('ひかり', 2)])]);
  expect(distractors(small, small.lines[0].pieces[0], 1)).toEqual(['ひかり']);
  const alone = song1([line(0, 1000, [w('あお', 1)])]);
  expect(distractors(alone, alone.lines[0].pieces[0], 1)).toEqual([]);
  expect(distractors(song1([]), w('あお', 1), 1)).toEqual([]);
});

test('distractors ignore grammar, punct, unknown and non-Japanese lines', () => {
  const mixed = song1([
    line(0, 1000, [w('あお', 1), other('grammar', 'の'), other('punct', '、'), other('unknown', 'Wow'), w('そら', 2)]),
    { i: 1, tMs: 2000, text: 'x', jp: false, repeat: 1, firstIndex: 1, pieces: [w('くも', 3)] },
  ]);
  expect(distractors(mixed, mixed.lines[0].pieces[0], 1)).toEqual(['そら']);
});

test('distractors are deterministic by seed', () => {
  const answer = song.lines[1].pieces[0];
  expect(distractors(song, answer, 'a')).toEqual(distractors(song, answer, 'a'));
});

test('choicesFor: the answer once among up to 4, deterministic, shuffled by seed', () => {
  const answer = song.lines[1].pieces[0];
  const c = choicesFor(song, answer, 'k');
  expect(c).toHaveLength(4);
  expect(c.filter((x) => x.correct)).toHaveLength(1);
  expect(c.find((x) => x.correct)?.surface).toBe(answer.surface);
  expect(new Set(c.map((x) => x.surface)).size).toBe(4);
  expect(c).toEqual(choicesFor(song, answer, 'k'));
  const firsts = new Set<number>();
  for (let s = 0; s < 30; s++) firsts.add(choicesFor(song, answer, s).findIndex((x) => x.correct));
  expect(firsts.size).toBeGreaterThan(1);
});

test('lineEnd is the next timed line, or 6 s after the last', () => {
  expect(lineEnd(song, 0)).toBe(5000);
  expect(lineEnd(song, 6)).toBe(25000 + 6000);
  expect(lineEnd(song, 99)).toBeNull();
  expect(lineEnd(song, 7)).toBeNull();
});

// ---- scoring ----

test('judge: 40% Perfect, 75% Great, then Good; waiting is Good', () => {
  expect(judge(0, false)).toBe('perfect');
  expect(judge(0.4, false)).toBe('perfect');
  expect(judge(0.41, false)).toBe('great');
  expect(judge(0.75, false)).toBe('great');
  expect(judge(0.76, false)).toBe('good');
  expect(judge(2, false)).toBe('good');
  expect(judge(0.1, true)).toBe('good');
  expect(judge(NaN, false)).toBe('good');
});

test('multiplier steps at 10, 25 and 50', () => {
  expect([0, 9, 10, 24, 25, 49, 50, 500].map(multiplier)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
});

test('points are 300 / 200 / 100 times the multiplier', () => {
  expect(points('perfect', 1)).toBe(300);
  expect(points('great', 1)).toBe(200);
  expect(points('good', 1)).toBe(100);
  expect(points('perfect', 10)).toBe(600);
  expect(points('good', 50)).toBe(400);
});

test('a run: hits build the combo and score, a miss breaks the combo and keeps the best', () => {
  let run = newRun();
  for (let n = 0; n < 9; n++) run = recordHit(run, 'perfect').run;
  expect(run.score).toBe(2700);
  const tenth = recordHit(run, 'good'); // the 10th hit is x2
  expect(tenth.points).toBe(200);
  run = tenth.run;
  expect(run.combo).toBe(10);
  run = recordMiss(run);
  expect(run.combo).toBe(0);
  expect(run.maxCombo).toBe(10);
  expect(run.miss).toBe(1);
  const great = recordHit(run, 'great');
  expect(great.points).toBe(200);
  expect(great.run.combo).toBe(1);
  expect(() => recordHit(run, 'bogus' as unknown as Judgement)).toThrow();
});

test('the run is never changed in place', () => {
  const run = newRun();
  recordHit(run, 'perfect');
  recordMiss(run);
  recordEcho(run);
  expect(run).toEqual(newRun());
});

const mk = (perfect: number, great: number, good: number, miss: number): Run => ({ ...newRun(), perfect, great, good, miss });

test('accuracy and rank', () => {
  expect(accuracy(mk(0, 0, 0, 0))).toBe(0);
  expect(accuracy(mk(3, 0, 0, 1))).toBe(75);
  expect(rank(mk(5, 5, 0, 0))).toBe('S');
  expect(rank(mk(5, 5, 1, 0))).toBe('A');
  expect(rank(mk(9, 0, 0, 1))).toBe('A');
  expect(rank(mk(8, 0, 0, 2))).toBe('B');
  expect(rank(mk(3, 0, 0, 1))).toBe('B');
  expect(rank(mk(2, 0, 0, 1))).toBe('C');
  expect(rank(mk(0, 0, 0, 0))).toBe('C');
  expect(rank(mk(0, 0, 0, 4))).toBe('C');
});

test('hitFrequency climbs a pentatonic scale and stops after two octaves', () => {
  let last = 0;
  for (let c = 1; c <= 10; c++) {
    const f = hitFrequency(c);
    expect(f).toBeGreaterThan(last);
    last = f;
  }
  expect(hitFrequency(10)).toBe(hitFrequency(80));
  expect(hitFrequency(0)).toBe(hitFrequency(1));
});

test('isNewBest', () => {
  expect(isNewBest(100, 0)).toBe(true);
  expect(isNewBest(100, undefined)).toBe(true);
  expect(isNewBest(100, 100)).toBe(false);
  expect(isNewBest(0, 0)).toBe(false);
});

// ---- distractor rules: each with a positive and a negative ----

const wk = (surface: string, id: number): SongPiece => w(surface, id);
const poolSong = (...pieces: SongPiece[]): FeedSong => song1([line(0, 1000, pieces)]);

test('scriptOf: kanji, katakana, hiragana, other', () => {
  expect(scriptOf('空色')).toBe('kanji');
  expect(scriptOf('お空')).toBe('kanji');
  expect(scriptOf('ソラ')).toBe('kata');
  expect(scriptOf('コーヒー')).toBe('kata');
  expect(scriptOf('そら')).toBe('hira');
  expect(scriptOf('wow')).toBe('other');
  expect(isTiny('な')).toBe(true);
  expect(isTiny('はい')).toBe(true);
  expect(isTiny('ネ')).toBe(true);
  expect(isTiny('ひかり')).toBe(false);
  expect(isTiny('空')).toBe(false);
});

test('rule: never a single kana as a distractor, even when the answer is a tiny piece', () => {
  const s = poolSong(wk('ひかり', 1), wk('な', 2), wk('ね', 3), wk('くもり', 4), wk('あまやどり', 5), wk('ほしぞら', 6));
  for (let seed = 0; seed < 20; seed++) {
    const d = distractors(s, s.lines[0].pieces[0], seed);
    expect(d).toHaveLength(3);
    expect(d).not.toContain('な');
    expect(d).not.toContain('ね');
  }
  const tinyAnswer = poolSong(wk('はい', 1), wk('な', 2), wk('ねえ', 3), wk('くもり', 4), wk('そら', 5));
  expect(distractors(tinyAnswer, tinyAnswer.lines[0].pieces[0], 1)).not.toContain('な');
});

test('rule: a kana-only piece of 1-2 characters is a distractor only when the answer is one too', () => {
  const longAnswer = poolSong(wk('ひかり', 1), wk('はい', 2), wk('そら', 3), wk('ネコ', 4), wk('くもり', 5));
  for (let seed = 0; seed < 20; seed++) {
    expect(distractors(longAnswer, longAnswer.lines[0].pieces[0], seed)).toEqual(['くもり']);
  }
  const tinyAnswer = poolSong(wk('はい', 1), wk('そら', 2), wk('かぜ', 3), wk('くも', 4));
  expect(distractors(tinyAnswer, tinyAnswer.lines[0].pieces[0], 1).slice().sort()).toEqual(['かぜ', 'くも', 'そら']);
  const kanjiAnswer = poolSong(wk('空', 1), wk('はい', 2), wk('海', 3));
  expect(distractors(kanjiAnswer, kanjiAnswer.lines[0].pieces[0], 1)).toEqual(['海']);
});

test('rule: a kanji answer gets kanji-containing distractors first', () => {
  const s = poolSong(wk('夜空', 1), wk('ひかり', 2), wk('星空', 3), wk('くもり', 4), wk('青空', 5), wk('海風', 6), wk('あまやどり', 7));
  for (let seed = 0; seed < 20; seed++) {
    const d = distractors(s, s.lines[0].pieces[0], seed);
    expect(d).toHaveLength(3);
    expect(d.every((x) => scriptOf(x) === 'kanji')).toBe(true);
  }
});

test('rule: the same script is only a preference; other scripts fill in when it runs out', () => {
  const s = poolSong(wk('夜空', 1), wk('星空', 2), wk('ひかり', 3), wk('くもり', 4));
  const d = distractors(s, s.lines[0].pieces[0], 3);
  expect(d).toHaveLength(3);
  expect(d[0]).toBe('星空');
});

test('rule: a katakana answer gets katakana distractors first', () => {
  const s = poolSong(wk('ダンス', 1), wk('ひかり', 2), wk('ロック', 3), wk('夜空', 4), wk('パーティ', 5), wk('ステージ', 6));
  for (let seed = 0; seed < 20; seed++) {
    expect(distractors(s, s.lines[0].pieces[0], seed).every((x) => scriptOf(x) === 'kata')).toBe(true);
  }
});

test('rule: a hiragana answer does not get a katakana or kanji piece while hiragana ones remain', () => {
  const s = poolSong(wk('ひかり', 1), wk('ダンス', 2), wk('夜空', 3), wk('くもり', 4), wk('あまやどり', 5), wk('ゆうやけ', 6));
  for (let seed = 0; seed < 20; seed++) {
    expect(distractors(s, s.lines[0].pieces[0], seed).every((x) => scriptOf(x) === 'hira')).toBe(true);
  }
});

test('rule: within a script the nearer length comes first', () => {
  const s = poolSong(wk('夜空', 1), wk('星空', 2), wk('海風', 3), wk('夜明け前', 4), wk('星月夜の夢', 5), wk('空', 6));
  for (let seed = 0; seed < 20; seed++) {
    const d = distractors(s, s.lines[0].pieces[0], seed);
    expect(d.slice(0, 2).sort()).toEqual(['星空', '海風'].sort());
    expect(d).toHaveLength(3);
    expect(d[2]).not.toBe('星月夜の夢');
  }
});

test('rule: never a grammar, punct or unknown piece, nor the answer by surface or wordId', () => {
  const s = poolSong(
    wk('ひかり', 1),
    other('grammar', 'ところで'),
    other('punct', '…………'),
    other('unknown', 'Hello'),
    wk('ひかり', 2),
    wk('ヒカリ', 1),
    wk('くもり', 3),
  );
  for (let seed = 0; seed < 10; seed++) expect(distractors(s, s.lines[0].pieces[0], seed)).toEqual(['くもり']);
});

test('choicesFor with a song that has too few kana-safe words gives fewer than 4 and does not crash', () => {
  const s = poolSong(wk('ひかり', 1), wk('な', 2), wk('はい', 3));
  const c = choicesFor(s, s.lines[0].pieces[0], 1);
  expect(c).toHaveLength(1);
  expect(c[0].correct).toBe(true);
});

// ---- a missed word comes back ----

test('retryGaps: a later line holding a missed word gets it as its gap (level one)', () => {
  // line 5 repeats line 2 (くもり 6, あまやどり 7); the planned gap is piece 0, the missed word is piece 1
  expect(retryGaps(song, 5, [0], [7], 'one')).toEqual([1]);
  expect(retryGaps(song, 5, [0], { 7: true }, 'one')).toEqual([1]);
});

test('retryGaps: no missed word in the line leaves the plan alone', () => {
  expect(retryGaps(song, 5, [0], [3], 'one')).toEqual([0]);
  expect(retryGaps(song, 5, [0], [], 'one')).toEqual([0]);
  expect(retryGaps(song, 5, [0], null, 'one')).toEqual([0]);
  expect(retryGaps(song, 99, [0], [7], 'one')).toEqual([0]);
});

test('retryGaps: a planned gap that already is the missed word stays', () => {
  expect(retryGaps(song, 5, [1], [7], 'one')).toEqual([1]);
  expect(retryGaps(song, 5, [0], [6, 7], 'one')).toEqual([0]);
});

test('retryGaps: level all adds the missed word, keeps order and does not duplicate', () => {
  expect(retryGaps(song, 5, [0], [7], 'all')).toEqual([0, 1]);
  expect(retryGaps(song, 5, [0, 1], [7], 'all')).toEqual([0, 1]);
  expect(retryGaps(song, 5, [1], [6], 'all')).toEqual([0, 1]);
});

test('retryGaps: a missed word without a gloss is not brought back, and the input is not changed', () => {
  const noGloss = song1([line(0, 1000, [w('ひかり', 1, { gloss: null }), w('くもり', 2)])]);
  expect(retryGaps(noGloss, 0, [1], [1], 'one')).toEqual([1]);
  const plan = [0];
  retryGaps(song, 5, plan, [7], 'one');
  expect(plan).toEqual([0]);
});

// ---- learning helpers ----

test('shortGlossMax: first sense, cut with an ellipsis', () => {
  expect(shortGlossMax('light; ray', 16)).toBe('light');
  expect(shortGlossMax('to go (somewhere), to move', 16)).toBe('to go');
  expect(shortGlossMax('a very long meaning indeed', 10)).toBe('a very lo\u2026');
  expect(shortGlossMax(null, 10)).toBe('');
  expect(shortGlossMax('', 10)).toBe('');
});

test('readableShare: whole percent of Japanese lines that are open', () => {
  const none = readableShare(song, knowing({}));
  const all = readableShare(song, knowing({ 1: 'known', 2: 'known', 3: 'known', 4: 'known', 5: 'known', 6: 'known', 7: 'known', 8: 'known', 9: 'known' }));
  expect(all).toBe(100);
  expect(none).toBeLessThan(all);
  expect(readableShare(song, knowing({ 8: 'known' }))).toBeGreaterThan(none);
  expect(readableShare(song1([]), knowing({}))).toBe(0);
});

// ---- where "Wait for me" pauses, and the replay window ----

const timed = (...secs: number[]): FeedSong => song1(secs.map((t, i) => line(i, Math.round(t * 1000), [w('ひかり', i + 1)])));

test('pausePoint: the next line start plus a 0.3 s grace, so the whole line was sung', () => {
  const s = timed(0, 5, 10, 20);
  expect(pausePoint(s, 0)).toBe(5300);
  expect(pausePoint(s, 1)).toBe(10300);
  expect(pausePoint(s, 2)).toBe(20300);
});

test('pausePoint: the last line has no next line, so it ends 6 s after it starts, plus the grace', () => {
  expect(pausePoint(timed(0, 5, 10, 20), 3)).toBe(26300);
});

test('pausePoint: never pauses before the line has been fully sung (at or after its end)', () => {
  const s = timed(0, 5, 10, 20);
  for (let i = 0; i < 4; i++) expect(pausePoint(s, i) as number).toBeGreaterThanOrEqual(lineEnd(s, i) as number);
});

test('pausePoint: if the line after the next starts before the grace is over, pause just before it', () => {
  expect(pausePoint(timed(0, 5, 5.3, 12), 0)).toBe(5250);
  // and not when it starts later than the grace
  expect(pausePoint(timed(0, 5, 5.6, 12), 0)).toBe(5300);
});

test('pausePoint: never within the first 1.2 s after a line begins', () => {
  const s = timed(0, 0.5, 0.8, 4);
  // line 1 is 0.3 s long: end 0.8, grace 1.1, but 0.5 + 1.2 = 1.7
  expect(pausePoint(s, 1)).toBe(1700);
  for (let i = 0; i < 4; i++) expect(pausePoint(s, i) as number).toBeGreaterThanOrEqual((s.lines[i].tMs as number) + 1200);
});

test('pausePoint: no time, an unknown line or an empty song is null', () => {
  const s = song1([line(0, 1000, [w('ひかり', 1)]), line(1, null, [w('ひかり', 2)])]);
  expect(pausePoint(s, 1)).toBeNull();
  expect(pausePoint(s, 9)).toBeNull();
  expect(pausePoint(song1([]), 0)).toBeNull();
});

test('replayRange: the line with 0.6 s before and 0.3 s after it; never before 0', () => {
  const s = timed(0, 5, 10);
  expect(replayRange(s, 1)).toEqual({ fromMs: 4400, toMs: 10300 });
  expect(replayRange(s, 0)).toEqual({ fromMs: 0, toMs: 5300 });
  expect(replayRange(s, 7)).toBeNull();
});

test('choicesFor with a size: a review asks 3 choices, the answer once', () => {
  const answer = song.lines[1].pieces[0];
  const c = choicesFor(song, answer, 'r', 3);
  expect(c).toHaveLength(3);
  expect(c.filter((x) => x.correct)).toHaveLength(1);
  expect(choicesFor(song, answer, 'r')).toHaveLength(4);
  expect(choicesFor(song, answer, 'r', 1)).toHaveLength(1);
});

// ---- no gap on a tiny kana word ----

test('no gap on a kana-only word of 1-2 characters, in either level', () => {
  const s = song1([
    line(0, 1000, [w('な', 1), w('こと', 2), w('まま', 3), w('なる', 4), w('ひかり', 5)]),
    line(1, 5000, [w('な', 1), w('こと', 2)]),
    line(2, 9000, [w('ネ', 6), w('ダンス', 7)]),
  ]);
  const allKnown = { 1: 'known', 2: 'known', 3: 'known', 4: 'known', 5: 'known', 6: 'known', 7: 'known' } as const;
  for (const level of ['one', 'all'] as const) {
    for (const known of [{}, { 5: 'learning' }, allKnown] as Record<number, WordKnowledge>[]) {
      for (let seed = 0; seed < 10; seed++) {
        const gaps = chooseGaps(s, knowing(known), { level, seed });
        for (const [li, p] of allGapPieces(gaps)) expect(isTiny(s.lines[li].pieces[p].surface)).toBe(false);
      }
    }
  }
});

test('a line with only tiny kana words has no gap, even when they are learning, barred or clear', () => {
  const s = song1([line(0, 1000, [w('な', 1), w('こと', 2)])]);
  expect(chooseGaps(s, knowing({}), { level: 'one', seed: 1 })).toEqual({});
  expect(chooseGaps(s, knowing({ 1: 'learning' }), { level: 'all', seed: 1 })).toEqual({});
  expect(chooseGaps(s, knowing({ 1: 'known', 2: 'known' }), { level: 'one', seed: 1 })).toEqual({});
});

test('the longer word is gapped instead of a tiny one; a katakana word of 3 or more still counts', () => {
  const s = song1([line(0, 1000, [w('な', 1), w('ダンス', 2), w('こと', 3)])]);
  for (let seed = 0; seed < 10; seed++) expect(chooseGaps(s, knowing({}), { level: 'one', seed })[0]).toEqual([1]);
  expect(chooseGaps(s, knowing({}), { level: 'all', seed: 1 })[0]).toEqual([1]);
});

test('retryGaps never brings a tiny kana word back as a gap', () => {
  const s = song1([line(0, 1000, [w('な', 1), w('ひかり', 2)])]);
  expect(retryGaps(s, 0, [1], [1], 'one')).toEqual([1]);
  expect(retryGaps(s, 0, [1], [1], 'all')).toEqual([1]);
  expect(retryGaps(s, 0, [1], [2], 'one')).toEqual([1]);
});

// ---- Mix mode ----

test('mixTypes: the right count, deterministic, never the same type 3 times in a row, all types appear', () => {
  const a = mixTypes(60, 'seed-a');
  expect(a).toHaveLength(60);
  expect(a).toEqual(mixTypes(60, 'seed-a'));
  for (let n = 2; n < a.length; n++) expect(a[n] === a[n - 1] && a[n] === a[n - 2]).toBe(false);
  expect([...new Set(a)].sort()).toEqual(['listen', 'read']);
  expect(a).not.toEqual(mixTypes(60, 'seed-b'));
});

test('mixTypes: many seeds never break the 3-in-a-row rule; it rotates more often than it repeats', () => {
  let same = 0;
  let steps = 0;
  for (let s = 0; s < 40; s++) {
    const t = mixTypes(40, `s${s}`);
    for (let n = 1; n < t.length; n++) {
      steps++;
      if (t[n] === t[n - 1]) same++;
      if (n >= 2) expect(t[n] === t[n - 1] && t[n] === t[n - 2]).toBe(false);
    }
  }
  expect(same / steps).toBeLessThan(0.34);
});

test('mixTypes: an allowed list limits the types (no video: only Read)', () => {
  expect(new Set(mixTypes(30, 1, ['read']))).toEqual(new Set(['read']));
  expect(mixTypes(0, 1)).toEqual([]);
  expect(mixTypes(3, 1, ['listen'])).toEqual(['listen', 'listen', 'listen']);
});

// ---- Retry my misses ----

test('missedPlan: only missed and let-go gaps, per line, ascending; right gaps and clean lines are left out', () => {
  const plan = missedPlan({
    2: [
      { pi: 4, status: 'right' },
      { pi: 1, status: 'miss' },
    ],
    5: [{ pi: 0, status: 'right' }],
    7: [
      { pi: 3, status: 'late' },
      { pi: 0, status: 'miss' },
    ],
    9: [{ pi: 2, status: null }],
  });
  expect(plan).toEqual({ 2: [1], 7: [0, 3] });
  expect(missedPlan({})).toEqual({});
  expect(missedPlan(null)).toEqual({});
});

// ---- Echo ----

test('echoPieces: a word answered in an earlier line echoes in a later one, once per occurrence', () => {
  const l = line(5, 21000, [w('あおぞら', 1), other('grammar', 'の'), w('そらいろ', 2), w('あおぞら', 1)]);
  expect(echoPieces(l, 5, { 1: 2 }, [])).toEqual([0, 3]);
  expect(echoPieces(l, 5, { 2: 4 }, [])).toEqual([2]);
});

test('echoPieces: not the same line, not a later answer, not a gap of this line, not a tiny kana word, no grammar', () => {
  const l = line(5, 21000, [w('あおぞら', 1), w('な', 3), other('grammar', 'の'), w('そらいろ', 2)]);
  expect(echoPieces(l, 5, { 1: 5 }, [])).toEqual([]); // answered in this very line
  expect(echoPieces(l, 5, { 1: 6 }, [])).toEqual([]); // answered later
  expect(echoPieces(l, 5, { 1: 0 }, [0])).toEqual([]); // it is this line's own gap
  expect(echoPieces(l, 5, { 3: 0 }, [])).toEqual([]); // tiny kana word
  expect(echoPieces(l, 5, {}, [])).toEqual([]);
  expect(echoPieces(null, 5, { 1: 0 }, [])).toEqual([]);
});

test('recordEcho: +20 score, counted, the combo is not touched', () => {
  let run = newRun();
  run = recordHit(run, 'perfect').run;
  run = recordHit(run, 'perfect').run;
  const before = run.score;
  const echo = recordEcho(run);
  expect(echo.points).toBe(20);
  expect(echo.run.score).toBe(before + 20);
  expect(echo.run.combo).toBe(2);
  expect(echo.run.maxCombo).toBe(2);
  expect(echo.run.echo).toBe(1);
  expect(rank(echo.run)).toBe('S'); // echoes never change the rank or the accuracy
  expect(accuracy(echo.run)).toBe(100);
});

// ---- where a line wraps ----

test('wrapUnits: grammar and punctuation stay with the piece before; a leading one stands alone', () => {
  const pieces = [w('あおぞら', 1), other('grammar', 'を'), w('そらいろ', 2), other('punct', '、'), other('unknown', 'Wow'), other('grammar', 'の')];
  expect(wrapUnits(pieces)).toEqual([[0, 1], [2, 3], [4, 5]]);
  expect(wrapUnits([other('grammar', 'の'), w('ひかり', 3)])).toEqual([[0], [1]]);
  expect(wrapUnits([])).toEqual([]);
  expect(wrapUnits(null)).toEqual([]);
});

test('choicesFor: never offers a word printed elsewhere in the same line', () => {
  const pieces = [w('空', 201), w('海', 202), w('山', 203), w('川', 204), w('森', 205), w('星', 206)];
  const s = song1([line(0, 0, [pieces[0], other('grammar', 'と'), pieces[1]]), line(1, 5000, pieces.slice(2))]);
  for (let seed = 0; seed < 20; seed++) {
    const c = choicesFor(s, pieces[0], seed, 4, s.lines[0]);
    expect(c.some((x) => x.surface === '海')).toBe(false);
    expect(c.filter((x) => x.correct)).toHaveLength(1);
  }
});

// ---- a doubtful word ----

test('a doubtful word is never a gap, a retry gap or an echo, but may be a wrong choice', () => {
  const doubtful = w('あやふや', 20, { uncertain: true });
  const s = song1([line(0, 1000, [doubtful, w('はっきり', 21)]), line(1, 5000, [doubtful])]);
  for (const level of ['one', 'all'] as const) {
    for (const known of [{}, { 20: 'learning' }, { 20: 'known', 21: 'known' }] as Record<number, WordKnowledge>[]) {
      for (let seed = 0; seed < 8; seed++) {
        const gaps = chooseGaps(s, knowing(known), { level, seed });
        // every word known: only level one asks a clear word
        expect(gaps[0]).toEqual(level === 'all' && 21 in known && known[21] === 'known' ? undefined : [1]);
        expect(gaps[1]).toBeUndefined();
      }
    }
  }
  expect(retryGaps(s, 1, [], [20])).toEqual([]);
  expect(echoPieces(s.lines[1], 1, { 20: 0 })).toEqual([]);
  expect(choicesFor(s, w('はっきり', 21), 1).map((c) => c.wordId)).toContain(20);
});
