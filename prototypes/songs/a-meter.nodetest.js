// Run by: npm run proto:songs-test. Invented lines only (never real lyrics).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./a-meter.js');
const U = require('./unlock.js');

function word(wordId, surface) {
  return { surface, reading: surface, kind: 'word', wordId, gloss: 'g' + wordId, sung: null, furigana: [{ text: surface, reading: null }] };
}
function line(i, t, pieces, extra) {
  return Object.assign({ i, t, text: pieces.map((p) => p.surface).join(''), jp: true, repeat: 1, firstIndex: i, pieces }, extra || {});
}

// 0 verse (aa bb), 1 plain English, 2 verse (cc), 3-4 chorus x2 (dd) / (ee), 5-6 the chorus again, 7 verse (aa)
const song = {
  slug: 'inv',
  lines: [
    line(0, 10, [word(1, 'aa'), word(2, 'bb')]),
    line(1, 14, [], { jp: false, text: 'invented english' }),
    line(2, 18, [word(3, 'cc')]),
    line(3, 22, [word(4, 'dd')], { repeat: 2 }),
    line(4, 26, [word(5, 'ee')], { repeat: 2 }),
    line(5, 30, [word(4, 'dd')], { firstIndex: 3 }),
    line(6, 34, [word(5, 'ee')], { firstIndex: 4 }),
    line(7, 38, [word(1, 'aa')]),
  ],
};
const none = () => 'new';
const known = (ids) => (id) => (ids.includes(id) ? 'known' : 'new');

test('progress counts only Japanese lines', () => {
  const p = M.progress(song, none);
  assert.equal(p.total, 7);
  assert.equal(p.open, 0);
  assert.equal(p.toGo, 7);
  assert.equal(p.percent, 0);
});

test('progress rises as words are learned and reaches 100 only when all are open', () => {
  assert.equal(M.progress(song, known([4, 5])).open, 4);
  assert.equal(M.progress(song, known([4, 5])).percent, 57);
  assert.equal(M.progress(song, known([1, 2, 3, 4])).percent, 71);
  const all = M.progress(song, known([1, 2, 3, 4, 5]));
  assert.equal(all.percent, 100);
  assert.equal(all.toGo, 0);
});

test('a learning word counts as open', () => {
  assert.equal(M.progress(song, () => 'learning').percent, 100);
});

test('progress of an empty song is zero', () => {
  assert.deepEqual(M.progress({ lines: [] }, none), { total: 0, open: 0, toGo: 0, percent: 0 });
  assert.equal(M.progress(null, none).percent, 0);
});

test('milestonesCrossed only reports upward crossings', () => {
  assert.deepEqual(M.milestonesCrossed(0, 24), []);
  assert.deepEqual(M.milestonesCrossed(20, 30), [25]);
  assert.deepEqual(M.milestonesCrossed(20, 80), [25, 50, 75]);
  assert.deepEqual(M.milestonesCrossed(25, 25), []);
  assert.deepEqual(M.milestonesCrossed(90, 100), [100]);
  assert.deepEqual(M.milestonesCrossed(60, 40), []);
});

test('milestonesAtOrBelow and labels', () => {
  assert.deepEqual(M.milestonesAtOrBelow(50), [25, 50]);
  assert.deepEqual(M.milestonesAtOrBelow(10), []);
  assert.equal(M.milestoneLabel(50), 'Half the song');
  assert.equal(M.milestoneLabel(33), '');
});

test('chorus lines are the Japanese lines of groups repeated at least twice', () => {
  assert.deepEqual(M.chorusPositions(song), [3, 4, 5, 6]);
  assert.deepEqual(M.chorusPositions({ lines: [line(0, 1, [word(1, 'a')])] }), []);
});

test('chorusOpen needs every chorus line open', () => {
  assert.equal(M.chorusOpen(song, none), false);
  assert.equal(M.chorusOpen(song, known([4])), false);
  assert.equal(M.chorusOpen(song, known([4, 5])), true);
  assert.equal(M.chorusOpen({ lines: [line(0, 1, [])] }, none), false);
});

test('chorusClip runs from the first chorus line to the end of the first run, max 30 s', () => {
  const c = M.chorusClip(song);
  assert.equal(c.from, 3);
  assert.equal(c.to, 6);
  assert.ok(Math.abs(c.start - 21.7) < 1e-9);
  assert.ok(Math.abs(c.end - 38) < 1e-9); // the next line starts at 38
  const long = { lines: [line(0, 0, [], { repeat: 2 }), line(1, 100, [], { repeat: 2, firstIndex: 0 }), line(2, 200, [])] };
  const c2 = M.chorusClip(long);
  assert.ok(c2.end - c2.start <= 30 + 1e-9);
});

test('chorusClip is null without a chorus or without times', () => {
  assert.equal(M.chorusClip({ lines: [line(0, 1, [word(1, 'a')])] }), null);
  const untimed = { lines: [line(0, null, [], { repeat: 2 }), line(1, null, [], { firstIndex: 0 })] };
  assert.equal(M.chorusClip(untimed), null);
});

test('linesOpenedBy counts every copy of a repeated line', () => {
  const entry = U.wordScores(song, none).find((w) => w.wordId === 4);
  assert.deepEqual(entry.opensNow, [3]);
  assert.equal(M.linesOpenedBy(song, entry), 2);
  const aa = U.wordScores(song, none).find((w) => w.wordId === 3);
  assert.equal(M.linesOpenedBy(song, aa), 1);
  assert.equal(M.linesOpenedBy(song, null), 0);
  const two = U.wordScores(song, none).find((w) => w.wordId === 1);
  assert.equal(M.linesOpenedBy(song, two), 1); // line 0 has two barred words (no), line 7 is a single-word line (yes)
});

test('nextBest is the top scored word, null when nothing is barred', () => {
  const best = M.nextBest(song, none);
  assert.ok(best && (best.wordId === 4 || best.wordId === 5));
  assert.equal(M.nextBest(song, known([1, 2, 3, 4, 5])), null);
});

test('pitchFor climbs, then stays on the top note', () => {
  assert.ok(M.pitchFor(1) > M.pitchFor(0));
  assert.ok(M.pitchFor(4) > M.pitchFor(3));
  assert.ok(M.pitchFor(5) > M.pitchFor(4));
  assert.equal(M.pitchFor(14), M.pitchFor(500));
  assert.equal(M.pitchFor(-3), M.pitchFor(0));
  assert.ok(Math.abs(M.pitchFor(5) / M.pitchFor(0) - 2) < 1e-9);
});

test('cascadeDelays are 80 ms apart and capped', () => {
  assert.deepEqual(M.cascadeDelays(4), [0, 80, 160, 240]);
  assert.deepEqual(M.cascadeDelays(0), []);
  assert.equal(M.cascadeDelays(40)[39], 1200);
  assert.deepEqual(M.cascadeDelays(3, 100, 150), [0, 100, 150]);
});
