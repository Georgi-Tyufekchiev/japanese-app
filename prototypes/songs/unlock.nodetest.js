// Run: node --test prototypes/songs/   Invented words and ids only, never real lyrics.
const test = require('node:test');
const assert = require('node:assert/strict');
const Unlock = require('./unlock.js');

const word = (wordId, surface = 'w' + wordId) => ({
  surface, reading: 'r' + wordId, kind: 'word', wordId, gloss: 'g' + wordId, sung: null, furigana: [{ text: surface, reading: null }],
});
const grammar = (surface = 'ga') => ({ surface, reading: surface, kind: 'grammar', wordId: null, gloss: null, sung: null, furigana: [] });
const unknown = (surface = '??') => ({ surface, reading: null, kind: 'unknown', wordId: null, gloss: null, sung: null, furigana: [] });
const punct = () => ({ surface: '!', reading: null, kind: 'punct', wordId: null, gloss: null, sung: null, furigana: [] });
const line = (i, pieces, extra = {}) => ({ i, t: i, text: 'x', jp: true, repeat: 1, firstIndex: i, pieces, ...extra });
const know = (map) => (id) => map[id] || 'new';

test('pieceState: word kinds', () => {
  const k = know({ 1: 'known', 2: 'learning' });
  assert.equal(Unlock.pieceState(word(1), k), 'clear');
  assert.equal(Unlock.pieceState(word(2), k), 'learning');
  assert.equal(Unlock.pieceState(word(3), k), 'barred');
});

test('pieceState: grammar, punct, unknown and a word without an id are never barred', () => {
  const k = know({});
  assert.equal(Unlock.pieceState(grammar(), k), 'clear');
  assert.equal(Unlock.pieceState(punct(), k), 'clear');
  assert.equal(Unlock.pieceState(unknown(), k), 'clear');
  assert.equal(Unlock.pieceState({ ...word(5), wordId: null }, k), 'clear');
  // even a "learning" answer does not make a non-barrable piece learning
  assert.equal(Unlock.pieceState(grammar(), () => 'learning'), 'clear');
});

test('lineState: plain, open, near, locked', () => {
  const k = know({ 1: 'known', 2: 'learning' });
  assert.equal(Unlock.lineState(line(0, [word(9)], { jp: false }), k).state, 'plain');
  assert.equal(Unlock.lineState(line(0, [word(1), grammar(), word(2)]), k).state, 'open');
  const near = Unlock.lineState(line(0, [word(1), word(7), word(2)]), k);
  assert.equal(near.state, 'near');
  assert.deepEqual(near.barred, [1]);
  assert.deepEqual(near.learning, [2]);
  const locked = Unlock.lineState(line(0, [word(7), grammar(), word(8)]), k);
  assert.equal(locked.state, 'locked');
  assert.deepEqual(locked.barred, [0, 2]);
});

test('lineState: grammar-only and unknown-only lines are open; empty jp line is open', () => {
  const k = know({});
  assert.equal(Unlock.lineState(line(0, [grammar(), punct()]), k).state, 'open');
  assert.equal(Unlock.lineState(line(0, [unknown(), unknown()]), k).state, 'open');
  assert.equal(Unlock.lineState(line(0, []), k).state, 'open');
});

test('lineState: the same barred word twice is one word away (near), both pieces barred', () => {
  const s = Unlock.lineState(line(0, [word(7), grammar(), word(7)]), know({}));
  assert.equal(s.state, 'near');
  assert.deepEqual(s.barred, [0, 2]);
});

test('lineState: a missing knowledge answer counts as new', () => {
  assert.equal(Unlock.lineState(line(0, [word(7)]), () => undefined).state, 'near');
});

test('groupLines: repeats merge under the first line', () => {
  const song = { slug: 's', lines: [
    line(0, [word(1)]),
    line(1, [word(2)], { repeat: 3, firstIndex: 1 }),
    line(2, [word(3)]),
    line(3, [word(2)], { repeat: 3, firstIndex: 1 }),
    line(4, [word(2)], { repeat: 3, firstIndex: 1 }),
  ] };
  const groups = Unlock.groupLines(song);
  assert.deepEqual(groups.map((g) => g.firstIndex), [0, 1, 2]);
  assert.deepEqual(groups[1].indexes, [1, 3, 4]);
  assert.equal(groups[1].repeat, 3);
  assert.equal(groups[0].repeat, 1);
});

test('wordScores: a line repeated 3 times counts once with weight 3', () => {
  const song = { slug: 's', lines: [
    line(0, [word(2)], { repeat: 3, firstIndex: 0 }),
    line(1, [word(5)]),
    line(2, [word(2)], { repeat: 3, firstIndex: 0 }),
    line(3, [word(2)], { repeat: 3, firstIndex: 0 }),
  ] };
  const scores = Unlock.wordScores(song, know({}));
  const w2 = scores.find((s) => s.wordId === 2);
  assert.equal(w2.score, 3);
  assert.deepEqual(w2.barredIn, [0]);
  assert.deepEqual(w2.opensNow, [0]);
  assert.equal(scores.find((s) => s.wordId === 5).score, 1);
});

test('wordScores: a known or learning word is not listed', () => {
  const song = { slug: 's', lines: [line(0, [word(1), word(2), word(3)])] };
  const scores = Unlock.wordScores(song, know({ 1: 'known', 2: 'learning' }));
  assert.deepEqual(scores.map((s) => s.wordId), [3]);
});

test('wordScores: a plain line contributes nothing', () => {
  const song = { slug: 's', lines: [line(0, [word(1)], { jp: false })] };
  assert.deepEqual(Unlock.wordScores(song, know({})), []);
});

test('wordScores: a chorus one word away beats a verse line with three barred words', () => {
  const song = { slug: 's', lines: [
    line(0, [word(10), word(11), word(12)]),
    line(1, [word(20)], { repeat: 4, firstIndex: 1 }),
    line(2, [word(20)], { repeat: 4, firstIndex: 1 }),
    line(3, [word(20)], { repeat: 4, firstIndex: 1 }),
    line(4, [word(20)], { repeat: 4, firstIndex: 1 }),
  ] };
  const scores = Unlock.wordScores(song, know({}));
  assert.deepEqual(scores.map((s) => s.wordId), [20, 10, 11, 12]);
  assert.equal(scores[0].score, 4);
  assert.ok(Math.abs(scores[1].score - 1 / 3) < 1e-9);
});

test('wordScores: ties go to more opensNow, then lower wordId', () => {
  const song = { slug: 's', lines: [
    line(0, [word(30), word(31)]),       // 30 and 31: 0.5 each, opens none
    line(1, [word(40)]),                 // 40: 1, opens one
    line(2, [word(50)]),                 // 50: 1, opens one
    line(3, [word(60), word(61)]),       // 60 +0.5 -> 60 total 1 (with line 4), opens one (line 4)
    line(4, [word(60)], { }),
    line(5, [word(61)], { }),            // 61: 0.5 + 1 = 1.5
  ] };
  const scores = Unlock.wordScores(song, know({}));
  // 60 and 61 = 1.5 each (0.5 + 1) with one opening each: lower id first; 40 and 50 = 1; 30 and 31 = 0.5
  assert.deepEqual(scores.map((s) => s.wordId), [60, 61, 40, 50, 30, 31]);
});

test('wordScores: tie on score, more opensNow wins before wordId', () => {
  const song = { slug: 's', lines: [
    line(0, [word(2), word(3)]),         // 2: .5, 3: .5
    line(1, [word(9)]),                  // 9: 1, opens 1
    line(2, [word(1), word(8)]),         // 1: .5, 8: .5
    line(3, [word(1)], { repeat: 1 }),   // 1: +1 -> 1.5? make it exact below
  ] };
  const scores = Unlock.wordScores(song, know({}));
  // 1 = 0.5 + 1 = 1.5 (opens 1); 9 = 1 (opens 1); 2,3,8 = .5 (opens 0), so order 1, 9, 2, 3, 8
  assert.deepEqual(scores.map((s) => s.wordId), [1, 9, 2, 3, 8]);
  // equal score 1, but 7 opens two lines (one each as 0.5+... use separate check)
  const song2 = { slug: 's', lines: [
    line(0, [word(5)]),
    line(1, [word(6), word(7)]),         // 6: .5, 7: .5
    line(2, [word(6), word(7)]),         // same text but its own group: 6: 1.0, 7: 1.0 in total
  ] };
  const s2 = Unlock.wordScores(song2, know({}));
  // 5: 1 (opens 1); 6: 1 (opens 0); 7: 1 (opens 0): 5 first on opensNow, then 6, 7 by id
  assert.deepEqual(s2.map((s) => s.wordId), [5, 6, 7]);
});

test('opensNow: a word that is the only barred one in two groups lists both', () => {
  const song = { slug: 's', lines: [
    line(0, [word(1), word(2)]),
    line(1, [word(2), grammar()]),
    line(2, [word(2)], { repeat: 2, firstIndex: 2 }),
    line(3, [word(2)], { repeat: 2, firstIndex: 2 }),
  ] };
  const w2 = Unlock.wordScores(song, know({})).find((s) => s.wordId === 2);
  assert.deepEqual(w2.barredIn, [0, 1, 2]);
  assert.deepEqual(w2.opensNow, [1, 2]);
});

test('opensNow: a word in a 2-barred line lists none', () => {
  const song = { slug: 's', lines: [line(0, [word(1), word(2)])] };
  const scores = Unlock.wordScores(song, know({}));
  scores.forEach((s) => assert.deepEqual(s.opensNow, []));
});

test('opensNow: agrees with the line actually opening', () => {
  const song = { slug: 's', lines: [line(0, [word(1), word(2)]), line(1, [word(2)]), line(2, [word(1)])] };
  const before = song.lines.map((l) => Unlock.lineState(l, know({})));
  const after = song.lines.map((l) => Unlock.lineState(l, know({ 2: 'known' })));
  const claimed = Unlock.wordScores(song, know({})).find((s) => s.wordId === 2).opensNow;
  assert.deepEqual(Unlock.opened(before, after), claimed);
});

test('keyWords: merges the same word across two songs and remembers which', () => {
  const a = { slug: 'a', lines: [line(0, [word(1)], { repeat: 2, firstIndex: 0 }), line(1, [word(1)], { repeat: 2, firstIndex: 0 }), line(2, [word(3)])] };
  const b = { slug: 'b', lines: [line(0, [word(1)]), line(1, [word(4), word(5)])] };
  const out = Unlock.keyWords([a, b], know({}), {});
  assert.deepEqual(out.map((w) => w.wordId), [1, 3, 4, 5]);
  assert.equal(out[0].score, 3);
  assert.deepEqual(out[0].songs, ['a', 'b']);
  assert.deepEqual(out[0].opensNow, [{ slug: 'a', i: 0 }, { slug: 'b', i: 0 }]);
  assert.equal(out[2].score, 0.5);
});

test('keyWords: limit, empty input, and a known word dropping out', () => {
  const a = { slug: 'a', lines: [line(0, [word(1)]), line(1, [word(2)])] };
  assert.equal(Unlock.keyWords([a], know({}), { limit: 1 }).length, 1);
  assert.equal(Unlock.keyWords([a], know({}), { limit: 0 }).length, 0);
  assert.deepEqual(Unlock.keyWords([], know({}), {}), []);
  assert.deepEqual(Unlock.keyWords([a], know({ 1: 'known', 2: 'known' }), {}), []);
  // an object of songs works too
  assert.equal(Unlock.keyWords({ a }, know({}), {}).length, 2);
});

test('opened: only lines that newly became open', () => {
  const lines = [line(0, [word(1)]), line(1, [word(2), word(3)]), line(2, [grammar()]), line(3, [word(9)], { jp: false })];
  const before = lines.map((l) => Unlock.lineState(l, know({})));
  const after = lines.map((l) => Unlock.lineState(l, know({ 1: 'known', 2: 'known' })));
  // line 0 opens; line 1 still near; line 2 was already open; line 3 plain
  assert.deepEqual(Unlock.opened(before, after), [0]);
  assert.deepEqual(Unlock.opened(after, after), []);
  assert.deepEqual(Unlock.opened(before, before).filter((i) => i === 0), []);
});

test('opened: learning a word counts as clear, so the line opens', () => {
  const l = line(0, [word(1)]);
  const before = [Unlock.lineState(l, know({}))];
  const after = [Unlock.lineState(l, know({ 1: 'learning' }))];
  assert.deepEqual(Unlock.opened(before, after), [0]);
  assert.deepEqual(after[0].learning, [0]);
});
