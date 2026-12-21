/* Tests for c-gaps.js. Invented lines only, never real lyrics. Run: npm run proto:songs-test */
const test = require('node:test');
const assert = require('node:assert/strict');
const G = require('./c-gaps.js');

function w(surface, wordId, extra) {
  return Object.assign(
    { surface, reading: null, kind: 'word', wordId, gloss: 'gloss ' + wordId, sung: null, furigana: [{ text: surface, reading: null }] },
    extra || {},
  );
}
function other(kind, surface) {
  return { surface, reading: null, kind, wordId: null, gloss: null, sung: null, furigana: [{ text: surface, reading: null }] };
}
function line(i, t, pieces, extra) {
  return Object.assign(
    { i, t, text: pieces.map((p) => p.surface).join(''), jp: true, repeat: 1, firstIndex: i, pieces },
    extra || {},
  );
}
function knowing(map) {
  return (id) => map[id] || 'new';
}

// Invented words: ids 1-9 (none is a tiny kana piece, so the distractor rules leave them all to choose from).
const song = {
  slug: 'invented',
  durationSec: 60,
  lines: [
    line(0, 1, [w('あおぞら', 1), other('grammar', 'の'), w('そらいろ', 2), other('punct', '、'), other('unknown', 'Wow')]),
    line(1, 5, [w('ひかり', 3), w('ゆうやけ', 4), w('うみなり', 5)]),
    line(2, 9, [w('くもり', 6), w('あまやどり', 7)]),
    line(3, 13, [w('はなびら', 8)]),
    line(4, 17, [other('unknown', 'Yeah'), other('grammar', 'を')]),
    line(5, 21, [w('くもり', 6), w('あまやどり', 7)], { firstIndex: 2, repeat: 2 }),
    { i: 6, t: 25, text: 'plain english', jp: false, repeat: 1, firstIndex: 6, pieces: [] },
    line(7, null, [w('ほしぞら', 9)]),
  ],
};

function allGapPieces(gaps) {
  const out = [];
  for (const k of Object.keys(gaps)) for (const p of gaps[k]) out.push([Number(k), p]);
  return out;
}

test('level one prefers a learning piece over a barred one', () => {
  const k = knowing({ 3: 'learning' });
  const gaps = G.chooseGaps(song, k, { level: 'one', seed: 1 });
  assert.deepEqual(gaps[1], [0]);
});

test('level one: a barred piece in a near line beats a barred piece in a locked line', () => {
  // line 2 has barred 6 and 7 (locked); line 3 has only 8 (near). Each line still gets its own single gap.
  const k = knowing({});
  const gaps = G.chooseGaps(song, k, { level: 'one', seed: 2 });
  assert.equal(gaps[3].length, 1);
  assert.equal(song.lines[3].pieces[gaps[3][0]].wordId, 8);
  assert.equal(gaps[2].length, 1);
});

test('level one: with only known words a clear word with a gloss still plays', () => {
  const k = knowing({ 1: 'known', 2: 'known' });
  const gaps = G.chooseGaps(song, k, { level: 'one', seed: 3 });
  assert.equal(gaps[0].length, 1);
  const piece = song.lines[0].pieces[gaps[0][0]];
  assert.equal(piece.kind, 'word');
  assert.ok(piece.gloss);
});

test('level one: a clear word without a gloss is not used', () => {
  const noGloss = { lines: [line(0, 1, [w('あお', 1, { gloss: null })])] };
  const gaps = G.chooseGaps(noGloss, knowing({ 1: 'known' }), { level: 'one', seed: 1 });
  assert.deepEqual(gaps, {});
});

test('never a grammar, punct or unknown piece, in either level', () => {
  for (const level of ['one', 'all']) {
    for (const known of [{}, { 1: 'known', 2: 'known', 3: 'known', 4: 'known', 5: 'known', 6: 'known', 7: 'known', 8: 'known' }]) {
      const gaps = G.chooseGaps(song, knowing(known), { level, seed: 5 });
      for (const [li, p] of allGapPieces(gaps)) {
        const piece = song.lines[li].pieces[p];
        assert.equal(piece.kind, 'word');
        assert.notEqual(piece.wordId, null);
      }
    }
  }
});

test('a line with no word pieces, a plain line and a line with no time have no gaps', () => {
  const gaps = G.chooseGaps(song, knowing({}), { level: 'all', seed: 1 });
  assert.equal(gaps[4], undefined);
  assert.equal(gaps[6], undefined);
  assert.equal(gaps[7], undefined);
});

test('level one gives at most one gap per line', () => {
  const gaps = G.chooseGaps(song, knowing({ 3: 'learning', 4: 'learning' }), { level: 'one', seed: 4 });
  for (const li of Object.keys(gaps)) assert.ok(gaps[li].length <= 1);
});

test('level all: every learning and barred word, in order, and known words are left alone', () => {
  const gaps = G.chooseGaps(song, knowing({ 3: 'learning', 4: 'known' }), { level: 'all', seed: 1 });
  assert.deepEqual(gaps[1], [0, 2]);
  assert.deepEqual(gaps[0], [0, 2]);
});

test('level all: a fully known line has no gap', () => {
  const gaps = G.chooseGaps(song, knowing({ 8: 'known' }), { level: 'all', seed: 1 });
  assert.equal(gaps[3], undefined);
});

test('a repeat group gets the same gap in every line, for every seed', () => {
  for (let seed = 0; seed < 25; seed++) {
    const gaps = G.chooseGaps(song, knowing({}), { level: 'one', seed });
    assert.deepEqual(gaps[5], gaps[2]);
  }
});

test('deterministic by seed; the seed can change the choice', () => {
  const a = G.chooseGaps(song, knowing({}), { level: 'one', seed: 'x' });
  const b = G.chooseGaps(song, knowing({}), { level: 'one', seed: 'x' });
  assert.deepEqual(a, b);
  const seen = new Set();
  for (let seed = 0; seed < 40; seed++) seen.add(JSON.stringify(G.chooseGaps(song, knowing({}), { level: 'one', seed })));
  assert.ok(seen.size > 1);
});

test('rng is deterministic and in [0, 1)', () => {
  const a = G.rng('s');
  const b = G.rng('s');
  for (let n = 0; n < 50; n++) {
    const x = a();
    assert.equal(x, b());
    assert.ok(x >= 0 && x < 1);
  }
});

test('distractors: 3 distinct surfaces, never the answer by wordId or surface', () => {
  const answer = song.lines[1].pieces[0];
  const d = G.distractors(song, answer, 7);
  assert.equal(d.length, 3);
  assert.equal(new Set(d).size, 3);
  assert.ok(!d.includes(answer.surface));
});

test('distractors skip a piece with the answer wordId even under another surface', () => {
  const tricky = {
    lines: [
      line(0, 1, [w('あお', 1), w('アオ', 1), w('そら', 2), w('かぜ', 3), w('うみ', 4), w('はな', 5)]),
    ],
  };
  for (let seed = 0; seed < 30; seed++) {
    const d = G.distractors(tricky, tricky.lines[0].pieces[0], seed);
    assert.ok(!d.includes('アオ'));
    assert.ok(!d.includes('あお'));
    assert.equal(d.length, 3);
  }
});

test('distractors prefer the same length', () => {
  const lenSong = {
    lines: [line(0, 1, [w('あお', 1), w('そら', 2), w('かぜ', 3), w('うみ', 4), w('ひかりの', 5), w('はな', 6)])],
  };
  for (let seed = 0; seed < 20; seed++) {
    const d = G.distractors(lenSong, lenSong.lines[0].pieces[0], seed);
    assert.equal(d.length, 3);
    assert.ok(d.every((s) => s.length === 2));
  }
});

test('distractors fall back to other lengths, and to fewer than 3 without crashing', () => {
  const small = { lines: [line(0, 1, [w('あお', 1), w('ひかり', 2)])] };
  assert.deepEqual(G.distractors(small, small.lines[0].pieces[0], 1), ['ひかり']);
  const alone = { lines: [line(0, 1, [w('あお', 1)])] };
  assert.deepEqual(G.distractors(alone, alone.lines[0].pieces[0], 1), []);
  const none = { lines: [] };
  assert.deepEqual(G.distractors(none, w('あお', 1), 1), []);
});

test('distractors ignore grammar, punct, unknown and non-Japanese lines', () => {
  const mixed = {
    lines: [
      line(0, 1, [w('あお', 1), other('grammar', 'の'), other('punct', '、'), other('unknown', 'Wow'), w('そら', 2)]),
      { i: 1, t: 2, text: 'x', jp: false, repeat: 1, firstIndex: 1, pieces: [w('くも', 3)] },
    ],
  };
  assert.deepEqual(G.distractors(mixed, mixed.lines[0].pieces[0], 1), ['そら']);
});

test('distractors are deterministic by seed', () => {
  const answer = song.lines[1].pieces[0];
  assert.deepEqual(G.distractors(song, answer, 'a'), G.distractors(song, answer, 'a'));
});

test('choicesFor: the answer once among up to 4, deterministic, shuffled by seed', () => {
  const answer = song.lines[1].pieces[0];
  const c = G.choicesFor(song, answer, 'k');
  assert.equal(c.length, 4);
  assert.equal(c.filter((x) => x.correct).length, 1);
  assert.equal(c.find((x) => x.correct).surface, answer.surface);
  assert.equal(new Set(c.map((x) => x.surface)).size, 4);
  assert.deepEqual(c, G.choicesFor(song, answer, 'k'));
  const firsts = new Set();
  for (let s = 0; s < 30; s++) firsts.add(G.choicesFor(song, answer, s).findIndex((x) => x.correct));
  assert.ok(firsts.size > 1);
});

test('lineEnd is the next timed line, or 6 s after the last', () => {
  assert.equal(G.lineEnd(song, 0), 5);
  assert.equal(G.lineEnd(song, 6), 25 + 6);
  assert.equal(G.lineEnd(song, 99), null);
  assert.equal(G.lineEnd(song, 7), null);
});

test('judge: 40% Perfect, 75% Great, then Good; waiting is Good', () => {
  assert.equal(G.judge(0, false), 'perfect');
  assert.equal(G.judge(0.4, false), 'perfect');
  assert.equal(G.judge(0.41, false), 'great');
  assert.equal(G.judge(0.75, false), 'great');
  assert.equal(G.judge(0.76, false), 'good');
  assert.equal(G.judge(2, false), 'good');
  assert.equal(G.judge(0.1, true), 'good');
  assert.equal(G.judge(NaN, false), 'good');
});

test('multiplier steps at 10, 25 and 50', () => {
  assert.equal(G.multiplier(0), 1);
  assert.equal(G.multiplier(9), 1);
  assert.equal(G.multiplier(10), 2);
  assert.equal(G.multiplier(24), 2);
  assert.equal(G.multiplier(25), 3);
  assert.equal(G.multiplier(49), 3);
  assert.equal(G.multiplier(50), 4);
  assert.equal(G.multiplier(500), 4);
});

test('points are 300 / 200 / 100 times the multiplier', () => {
  assert.equal(G.points('perfect', 1), 300);
  assert.equal(G.points('great', 1), 200);
  assert.equal(G.points('good', 1), 100);
  assert.equal(G.points('perfect', 10), 600);
  assert.equal(G.points('good', 50), 400);
});

test('a run: hits build the combo and score, a miss breaks the combo and keeps the best', () => {
  const run = G.newRun();
  for (let n = 0; n < 9; n++) G.recordHit(run, 'perfect');
  assert.equal(run.score, 2700);
  assert.equal(G.recordHit(run, 'good'), 200); // the 10th hit is x2
  assert.equal(run.combo, 10);
  G.recordMiss(run);
  assert.equal(run.combo, 0);
  assert.equal(run.maxCombo, 10);
  assert.equal(run.miss, 1);
  assert.equal(G.recordHit(run, 'great'), 200);
  assert.equal(run.combo, 1);
  assert.throws(() => G.recordHit(run, 'bogus'));
});

test('accuracy and rank', () => {
  const mk = (perfect, great, good, miss) => ({ score: 0, combo: 0, maxCombo: 0, perfect, great, good, miss });
  assert.equal(G.accuracy(mk(0, 0, 0, 0)), 0);
  assert.equal(G.accuracy(mk(3, 0, 0, 1)), 75);
  assert.equal(G.rank(mk(5, 5, 0, 0)), 'S');
  assert.equal(G.rank(mk(5, 5, 1, 0)), 'A');
  assert.equal(G.rank(mk(9, 0, 0, 1)), 'A');
  assert.equal(G.rank(mk(8, 0, 0, 2)), 'B');
  assert.equal(G.rank(mk(3, 0, 0, 1)), 'B');
  assert.equal(G.rank(mk(2, 0, 0, 1)), 'C');
  assert.equal(G.rank(mk(0, 0, 0, 0)), 'C');
  assert.equal(G.rank(mk(0, 0, 0, 4)), 'C');
});

test('hitFrequency climbs a pentatonic scale and stops after two octaves', () => {
  let last = 0;
  for (let c = 1; c <= 10; c++) {
    const f = G.hitFrequency(c);
    assert.ok(f > last);
    last = f;
  }
  assert.equal(G.hitFrequency(10), G.hitFrequency(80));
  assert.equal(G.hitFrequency(0), G.hitFrequency(1));
});

test('isNewBest', () => {
  assert.equal(G.isNewBest(100, 0), true);
  assert.equal(G.isNewBest(100, undefined), true);
  assert.equal(G.isNewBest(100, 100), false);
  assert.equal(G.isNewBest(0, 0), false);
});

// ---- distractor rules: each with a positive and a negative ----

const wk = (surface, id) => w(surface, id);
const poolSong = (...pieces) => ({ lines: [line(0, 1, pieces)] });

test('scriptOf: kanji, katakana, hiragana, other', () => {
  assert.equal(G.scriptOf('空色'), 'kanji');
  assert.equal(G.scriptOf('お空'), 'kanji');
  assert.equal(G.scriptOf('ソラ'), 'kata');
  assert.equal(G.scriptOf('コーヒー'), 'kata');
  assert.equal(G.scriptOf('そら'), 'hira');
  assert.equal(G.scriptOf('wow'), 'other');
  assert.equal(G.isTiny('な'), true);
  assert.equal(G.isTiny('はい'), true);
  assert.equal(G.isTiny('ネ'), true);
  assert.equal(G.isTiny('ひかり'), false);
  assert.equal(G.isTiny('空'), false);
});

test('rule: never a single kana as a distractor, even when the answer is a tiny piece', () => {
  const s = poolSong(wk('ひかり', 1), wk('な', 2), wk('ね', 3), wk('くもり', 4), wk('あまやどり', 5), wk('ほしぞら', 6));
  for (let seed = 0; seed < 20; seed++) {
    const d = G.distractors(s, s.lines[0].pieces[0], seed);
    assert.equal(d.length, 3);
    assert.ok(!d.includes('な') && !d.includes('ね'));
  }
  const tinyAnswer = poolSong(wk('はい', 1), wk('な', 2), wk('ねえ', 3), wk('くもり', 4), wk('そら', 5));
  const d = G.distractors(tinyAnswer, tinyAnswer.lines[0].pieces[0], 1);
  assert.ok(!d.includes('な'));
});

test('rule: a kana-only piece of 1-2 characters is a distractor only when the answer is one too', () => {
  const longAnswer = poolSong(wk('ひかり', 1), wk('はい', 2), wk('そら', 3), wk('ネコ', 4), wk('くもり', 5));
  for (let seed = 0; seed < 20; seed++) {
    const d = G.distractors(longAnswer, longAnswer.lines[0].pieces[0], seed);
    assert.deepEqual(d, ['くもり']);
  }
  const tinyAnswer = poolSong(wk('はい', 1), wk('そら', 2), wk('かぜ', 3), wk('くも', 4));
  const d = G.distractors(tinyAnswer, tinyAnswer.lines[0].pieces[0], 1);
  assert.deepEqual(d.slice().sort(), ['かぜ', 'くも', 'そら']);
  const kanjiAnswer = poolSong(wk('空', 1), wk('はい', 2), wk('海', 3));
  assert.deepEqual(G.distractors(kanjiAnswer, kanjiAnswer.lines[0].pieces[0], 1), ['海']);
});

test('rule: a kanji answer gets kanji-containing distractors first', () => {
  const s = poolSong(wk('夜空', 1), wk('ひかり', 2), wk('星空', 3), wk('くもり', 4), wk('青空', 5), wk('海風', 6), wk('あまやどり', 7));
  for (let seed = 0; seed < 20; seed++) {
    const d = G.distractors(s, s.lines[0].pieces[0], seed);
    assert.equal(d.length, 3);
    assert.ok(d.every((x) => G.scriptOf(x) === 'kanji'));
  }
});

test('rule: the same script is only a preference; other scripts fill in when it runs out', () => {
  const s = poolSong(wk('夜空', 1), wk('星空', 2), wk('ひかり', 3), wk('くもり', 4));
  const d = G.distractors(s, s.lines[0].pieces[0], 3);
  assert.equal(d.length, 3);
  assert.equal(d[0], '星空');
});

test('rule: a katakana answer gets katakana distractors first', () => {
  const s = poolSong(wk('ダンス', 1), wk('ひかり', 2), wk('ロック', 3), wk('夜空', 4), wk('パーティ', 5), wk('ステージ', 6));
  for (let seed = 0; seed < 20; seed++) {
    const d = G.distractors(s, s.lines[0].pieces[0], seed);
    assert.ok(d.every((x) => G.scriptOf(x) === 'kata'));
  }
});

test('rule: a hiragana answer does not get a katakana or kanji piece while hiragana ones remain', () => {
  const s = poolSong(wk('ひかり', 1), wk('ダンス', 2), wk('夜空', 3), wk('くもり', 4), wk('あまやどり', 5), wk('ゆうやけ', 6));
  for (let seed = 0; seed < 20; seed++) {
    const d = G.distractors(s, s.lines[0].pieces[0], seed);
    assert.ok(d.every((x) => G.scriptOf(x) === 'hira'));
  }
});

test('rule: within a script the nearer length comes first', () => {
  const s = poolSong(wk('夜空', 1), wk('星空', 2), wk('海風', 3), wk('夜明け前', 4), wk('星月夜の夢', 5), wk('空', 6));
  for (let seed = 0; seed < 20; seed++) {
    const d = G.distractors(s, s.lines[0].pieces[0], seed);
    assert.deepEqual(d.slice(0, 2).sort(), ['星空', '海風'].sort());
    assert.ok(d.length === 3 && d[2] !== '星月夜の夢');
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
  for (let seed = 0; seed < 10; seed++) assert.deepEqual(G.distractors(s, s.lines[0].pieces[0], seed), ['くもり']);
});

test('choicesFor with a song that has too few kana-safe words gives fewer than 4 and does not crash', () => {
  const s = poolSong(wk('ひかり', 1), wk('な', 2), wk('はい', 3));
  const c = G.choicesFor(s, s.lines[0].pieces[0], 1);
  assert.equal(c.length, 1);
  assert.equal(c[0].correct, true);
});

// ---- a missed word comes back ----

test('retryGaps: a later line holding a missed word gets it as its gap (level one)', () => {
  // line 5 repeats line 2 (くもり 6, あまやどり 7); the planned gap is piece 0, the missed word is piece 1
  assert.deepEqual(G.retryGaps(song, 5, [0], [7], 'one'), [1]);
  assert.deepEqual(G.retryGaps(song, 5, [0], { 7: true }, 'one'), [1]);
});

test('retryGaps: no missed word in the line leaves the plan alone', () => {
  assert.deepEqual(G.retryGaps(song, 5, [0], [3], 'one'), [0]);
  assert.deepEqual(G.retryGaps(song, 5, [0], [], 'one'), [0]);
  assert.deepEqual(G.retryGaps(song, 5, [0], null, 'one'), [0]);
  assert.deepEqual(G.retryGaps(song, 99, [0], [7], 'one'), [0]);
});

test('retryGaps: a planned gap that already is the missed word stays', () => {
  assert.deepEqual(G.retryGaps(song, 5, [1], [7], 'one'), [1]);
  assert.deepEqual(G.retryGaps(song, 5, [0], [6, 7], 'one'), [0]);
});

test('retryGaps: level all adds the missed word, keeps order and does not duplicate', () => {
  assert.deepEqual(G.retryGaps(song, 5, [0], [7], 'all'), [0, 1]);
  assert.deepEqual(G.retryGaps(song, 5, [0, 1], [7], 'all'), [0, 1]);
  assert.deepEqual(G.retryGaps(song, 5, [1], [6], 'all'), [0, 1]);
});

test('retryGaps: a missed word without a gloss is not brought back, and the input is not changed', () => {
  const noGloss = { lines: [line(0, 1, [w('ひかり', 1, { gloss: null }), w('くもり', 2)])] };
  assert.deepEqual(G.retryGaps(noGloss, 0, [1], [1], 'one'), [1]);
  const plan = [0];
  G.retryGaps(song, 5, plan, [7], 'one');
  assert.deepEqual(plan, [0]);
});

// ---- learning helpers ----

test('shortGloss: first sense, cut with an ellipsis', () => {
  assert.equal(G.shortGloss('light; ray', 16), 'light');
  assert.equal(G.shortGloss('to go (somewhere), to move', 16), 'to go');
  assert.equal(G.shortGloss('a very long meaning indeed', 10), 'a very lo\u2026');
  assert.equal(G.shortGloss(null, 10), '');
  assert.equal(G.shortGloss('', 10), '');
});

test('readableShare: whole percent of Japanese lines that are open', () => {
  // timed Japanese lines with pieces: 0, 1, 2, 3, 5, 7 (line 4 has no word pieces, so it is open, line 6 is plain)
  const none = G.readableShare(song, knowing({}));
  const all = G.readableShare(song, knowing({ 1: 'known', 2: 'known', 3: 'known', 4: 'known', 5: 'known', 6: 'known', 7: 'known', 8: 'known', 9: 'known' }));
  assert.equal(all, 100);
  assert.ok(none < all);
  assert.ok(G.readableShare(song, knowing({ 8: 'known' })) > none);
  assert.equal(G.readableShare({ lines: [] }, knowing({})), 0);
});

// ---- where "Wait for me" pauses, and the replay window ----

const timed = (...ts) => ({ lines: ts.map((t, i) => line(i, t, [w('ひかり', i + 1)])) });

test('pausePoint: the next line start plus a 0.5 s grace, so the whole line was sung', () => {
  const s = timed(0, 5, 10, 20);
  assert.equal(G.pausePoint(s, 0), 5.5);
  assert.equal(G.pausePoint(s, 1), 10.5);
  assert.equal(G.pausePoint(s, 2), 20.5);
});

test('pausePoint: the last line has no next line, so it ends 6 s after it starts, plus the grace', () => {
  const s = timed(0, 5, 10, 20);
  assert.equal(G.pausePoint(s, 3), 26.5);
});

test('pausePoint: never pauses before the line has been fully sung (at or after its end)', () => {
  const s = timed(0, 5, 10, 20);
  for (let i = 0; i < 4; i++) assert.ok(G.pausePoint(s, i) >= G.lineEnd(s, i));
});

test('pausePoint: if the line after the next starts before the grace is over, pause just before it', () => {
  const s = timed(0, 5, 5.3, 12);
  assert.ok(Math.abs(G.pausePoint(s, 0) - 5.25) < 1e-9);
  // and not when it starts later than the grace
  const later = timed(0, 5, 5.6, 12);
  assert.equal(G.pausePoint(later, 0), 5.5);
});

test('pausePoint: never within the first 1.2 s after a line begins', () => {
  const s = timed(0, 0.5, 0.8, 4);
  // line 1 is 0.3 s long: end 0.8, grace 1.3, but 0.5 + 1.2 = 1.7
  assert.ok(Math.abs(G.pausePoint(s, 1) - 1.7) < 1e-9);
  for (let i = 0; i < 4; i++) assert.ok(G.pausePoint(s, i) >= s.lines[i].t + 1.2 - 1e-9);
});

test('pausePoint: no time, an unknown line or an empty song is null', () => {
  const s = { lines: [line(0, 1, [w('ひかり', 1)]), line(1, null, [w('ひかり', 2)])] };
  assert.equal(G.pausePoint(s, 1), null);
  assert.equal(G.pausePoint(s, 9), null);
  assert.equal(G.pausePoint({ lines: [] }, 0), null);
});

test('replayRange: from 0.4 s before the line to the pause point; never before 0', () => {
  const s = timed(0, 5, 10);
  assert.deepEqual(G.replayRange(s, 1), { from: 4.6, to: 10.5 });
  assert.deepEqual(G.replayRange(s, 0), { from: 0, to: 5.5 });
  assert.equal(G.replayRange(s, 7), null);
});

test('choicesFor with a size: a review asks 3 choices, the answer once', () => {
  const answer = song.lines[1].pieces[0];
  const c = G.choicesFor(song, answer, 'r', 3);
  assert.equal(c.length, 3);
  assert.equal(c.filter((x) => x.correct).length, 1);
  assert.equal(G.choicesFor(song, answer, 'r').length, 4);
  assert.equal(G.choicesFor(song, answer, 'r', 1).length, 1);
});

// ---- no gap on a tiny kana word ----

test('no gap on a kana-only word of 1-2 characters, in either level', () => {
  const s = {
    lines: [
      line(0, 1, [w('な', 1), w('こと', 2), w('まま', 3), w('なる', 4), w('ひかり', 5)]),
      line(1, 5, [w('な', 1), w('こと', 2)]),
      line(2, 9, [w('ネ', 6), w('ダンス', 7)]),
    ],
  };
  for (const level of ['one', 'all']) {
    for (const known of [{}, { 5: 'learning' }, { 1: 'known', 2: 'known', 3: 'known', 4: 'known', 5: 'known', 6: 'known', 7: 'known' }]) {
      for (let seed = 0; seed < 10; seed++) {
        const gaps = G.chooseGaps(s, knowing(known), { level, seed });
        for (const [li, p] of allGapPieces(gaps)) assert.equal(G.isTiny(s.lines[li].pieces[p].surface), false);
      }
    }
  }
});

test('a line with only tiny kana words has no gap, even when they are learning, barred or clear', () => {
  const s = { lines: [line(0, 1, [w('な', 1), w('こと', 2)])] };
  assert.deepEqual(G.chooseGaps(s, knowing({}), { level: 'one', seed: 1 }), {});
  assert.deepEqual(G.chooseGaps(s, knowing({ 1: 'learning' }), { level: 'all', seed: 1 }), {});
  assert.deepEqual(G.chooseGaps(s, knowing({ 1: 'known', 2: 'known' }), { level: 'one', seed: 1 }), {});
});

test('the longer word is gapped instead of a tiny one; a katakana word of 3 or more still counts', () => {
  const s = { lines: [line(0, 1, [w('な', 1), w('ダンス', 2), w('こと', 3)])] };
  for (let seed = 0; seed < 10; seed++) assert.deepEqual(G.chooseGaps(s, knowing({}), { level: 'one', seed })[0], [1]);
  assert.deepEqual(G.chooseGaps(s, knowing({}), { level: 'all', seed: 1 })[0], [1]);
});

test('retryGaps never brings a tiny kana word back as a gap', () => {
  const s = { lines: [line(0, 1, [w('な', 1), w('ひかり', 2)])] };
  assert.deepEqual(G.retryGaps(s, 0, [1], [1], 'one'), [1]);
  assert.deepEqual(G.retryGaps(s, 0, [1], [1], 'all'), [1]);
  assert.deepEqual(G.retryGaps(s, 0, [1], [2], 'one'), [1]);
});

// ---- Mix mode ----

test('mixTypes: the right count, deterministic, never the same type 3 times in a row, all types appear', () => {
  const a = G.mixTypes(60, 'seed-a');
  assert.equal(a.length, 60);
  assert.deepEqual(a, G.mixTypes(60, 'seed-a'));
  for (let n = 2; n < a.length; n++) assert.ok(!(a[n] === a[n - 1] && a[n] === a[n - 2]), 'three in a row at ' + n);
  assert.deepEqual([...new Set(a)].sort(), ['listen', 'meaning', 'read']);
  assert.notDeepEqual(a, G.mixTypes(60, 'seed-b'));
});

test('mixTypes: many seeds never break the 3-in-a-row rule; it rotates more often than it repeats', () => {
  let same = 0;
  let steps = 0;
  for (let s = 0; s < 40; s++) {
    const t = G.mixTypes(40, 's' + s);
    for (let n = 1; n < t.length; n++) {
      steps++;
      if (t[n] === t[n - 1]) same++;
      if (n >= 2) assert.ok(!(t[n] === t[n - 1] && t[n] === t[n - 2]));
    }
  }
  assert.ok(same / steps < 0.34, 'repeats ' + same + ' of ' + steps);
});

test('mixTypes: an allowed list limits the types (no video: Read and Meaning), the rule still holds', () => {
  const t = G.mixTypes(30, 1, ['read', 'meaning']);
  assert.ok(t.every((x) => x === 'read' || x === 'meaning'));
  for (let n = 2; n < t.length; n++) assert.ok(!(t[n] === t[n - 1] && t[n] === t[n - 2]));
  assert.deepEqual(G.mixTypes(0, 1), []);
  assert.deepEqual(G.mixTypes(3, 1, ['listen']), ['listen', 'listen', 'listen']);
});

// ---- Retry my misses ----

test('missedPlan: only missed and let-go gaps, per line, ascending; right gaps and clean lines are left out', () => {
  const plan = G.missedPlan({
    2: [{ pi: 4, status: 'right' }, { pi: 1, status: 'miss' }],
    5: [{ pi: 0, status: 'right' }],
    7: [{ pi: 3, status: 'late' }, { pi: 0, status: 'miss' }],
    9: [{ pi: 2, status: null }],
  });
  assert.deepEqual(plan, { 2: [1], 7: [0, 3] });
  assert.deepEqual(G.missedPlan({}), {});
  assert.deepEqual(G.missedPlan(null), {});
});

// ---- Echo ----

test('echoPieces: a word answered in an earlier line echoes in a later one, once per occurrence', () => {
  const l = line(5, 21, [w('あおぞら', 1), other('grammar', 'の'), w('そらいろ', 2), w('あおぞら', 1)]);
  assert.deepEqual(G.echoPieces(l, 5, { 1: 2 }, []), [0, 3]);
  assert.deepEqual(G.echoPieces(l, 5, { 2: 4 }, []), [2]);
});

test('echoPieces: not the same line, not a later answer, not a gap of this line, not a tiny kana word, no grammar', () => {
  const l = line(5, 21, [w('あおぞら', 1), w('な', 3), other('grammar', 'の'), w('そらいろ', 2)]);
  assert.deepEqual(G.echoPieces(l, 5, { 1: 5 }, []), []); // answered in this very line
  assert.deepEqual(G.echoPieces(l, 5, { 1: 6 }, []), []); // answered later
  assert.deepEqual(G.echoPieces(l, 5, { 1: 0 }, [0]), []); // it is this line's own gap
  assert.deepEqual(G.echoPieces(l, 5, { 3: 0 }, []), []); // tiny kana word
  assert.deepEqual(G.echoPieces(l, 5, {}, []), []);
  assert.deepEqual(G.echoPieces(null, 5, { 1: 0 }, []), []);
});

test('recordEcho: +20 score, counted, the combo is not touched', () => {
  const run = G.newRun();
  G.recordHit(run, 'perfect');
  G.recordHit(run, 'perfect');
  const before = run.score;
  assert.equal(G.recordEcho(run), 20);
  assert.equal(run.score, before + 20);
  assert.equal(run.combo, 2);
  assert.equal(run.maxCombo, 2);
  assert.equal(run.echo, 1);
  assert.equal(G.rank(run), 'S'); // echoes never change the rank or the accuracy
  assert.equal(G.accuracy(run), 100);
});

// ---- where a line wraps ----

test('wrapUnits: grammar and punctuation stay with the piece before; a leading one stands alone', () => {
  const pieces = [w('あおぞら', 1), other('grammar', 'を'), w('そらいろ', 2), other('punct', '、'), other('unknown', 'Wow'), other('grammar', 'の')];
  assert.deepEqual(G.wrapUnits(pieces), [[0, 1], [2, 3], [4, 5]]);
  assert.deepEqual(G.wrapUnits([other('grammar', 'の'), w('ひかり', 3)]), [[0], [1]]);
  assert.deepEqual(G.wrapUnits([]), []);
  assert.deepEqual(G.wrapUnits(null), []);
});

test('choicesFor: never offers a word printed elsewhere in the same line', () => {
  const pieces = [w('空', 201), w('海', 202), w('山', 203), w('川', 204), w('森', 205), w('星', 206)];
  const s = { lines: [line(0, 0, [pieces[0], other('grammar', 'と'), pieces[1]]), line(1, 5, pieces.slice(2))] };
  for (let seed = 0; seed < 20; seed++) {
    const c = G.choicesFor(s, pieces[0], seed, 4, s.lines[0]);
    assert.ok(!c.some((x) => x.surface === '海'), 'seed ' + seed);
    assert.equal(c.filter((x) => x.correct).length, 1);
  }
});
