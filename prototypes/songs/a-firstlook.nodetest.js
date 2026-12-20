// Run by: npm run proto:songs-test. Invented lines only (never real lyrics).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const FL = require('./a-firstlook.js');

function word(wordId, surface, reading) {
  return { surface, reading: reading || null, kind: 'word', wordId, gloss: null, sung: null, furigana: [{ text: surface, reading: reading || null }] };
}
function other(kind, surface) {
  return { surface, reading: null, kind, wordId: null, gloss: null, sung: null, furigana: [] };
}
function line(i, pieces, jp) {
  return { i, t: i, text: pieces.map((p) => p.surface).join(''), jp: jp !== false, repeat: 1, firstIndex: i, pieces };
}

const song = {
  slug: 'invented',
  lines: [
    line(0, [word(10, 'aa', 'a'), other('grammar', 'no'), word(20, 'bb', 'b'), other('punct', ',')]),
    line(1, [word(20, 'bb', 'b'), word(30, 'cc', 'c'), other('unknown', 'Xyz')]),
    line(2, [word(40, 'dd', 'd')], false),
    line(3, [word(10, 'aa', 'a'), word(50, 'ee', 'e')]),
  ],
};

const none = () => 'new';

test('distinct words in order of first appearance', () => {
  assert.deepEqual(FL.firstLookWords(song, none).map((w) => w.wordId), [10, 20, 30, 50]);
});

test('known and learning words are left out', () => {
  const k = (id) => (id === 10 ? 'known' : id === 30 ? 'learning' : 'new');
  assert.deepEqual(FL.firstLookWords(song, k).map((w) => w.wordId), [20, 50]);
});

test('grammar, unknown, punct pieces and non-Japanese lines are never offered', () => {
  const ids = FL.firstLookWords(song, none).map((w) => w.wordId);
  assert.ok(!ids.includes(40));
  assert.equal(ids.length, 4);
});

test('everything known gives an empty list', () => {
  assert.deepEqual(FL.firstLookWords(song, () => 'known'), []);
});

test('a missing or empty song gives an empty list', () => {
  assert.deepEqual(FL.firstLookWords(null, none), []);
  assert.deepEqual(FL.firstLookWords({ lines: [] }, none), []);
});

test('no knowledge function means every word is new', () => {
  assert.equal(FL.firstLookWords(song).length, 4);
});

test('an entry carries surface, reading and furigana', () => {
  const w = FL.firstLookWords(song, none)[0];
  assert.equal(w.surface, 'aa');
  assert.equal(w.reading, 'a');
  assert.deepEqual(w.furigana, [{ text: 'aa', reading: 'a' }]);
});

test('toggle adds, removes, and does not change its input', () => {
  const a = {};
  const b = FL.toggle(a, 10);
  assert.deepEqual(a, {});
  assert.deepEqual(b, { 10: true });
  assert.deepEqual(FL.toggle(b, 10), {});
});

test('chosenIds follows list order and ignores ids not in the list', () => {
  const words = FL.firstLookWords(song, none);
  assert.deepEqual(FL.chosenIds(words, { 50: true, 10: true, 999: true }), [10, 50]);
  assert.deepEqual(FL.chosenIds(words, {}), []);
});

test('flagKey is per song', () => {
  assert.equal(FL.flagKey('x'), 'songsproto.v1.firstlook.x');
  assert.notEqual(FL.flagKey('x'), FL.flagKey('y'));
});

test('previewKnowledge makes chosen words known and leaves the rest alone', () => {
  const base = (id) => (id === 30 ? 'learning' : 'new');
  const k = FL.previewKnowledge(base, { 10: true, 30: true });
  assert.equal(k(10), 'known');
  assert.equal(k(30), 'known');
  assert.equal(k(20), 'new');
  assert.equal(FL.previewKnowledge(base, {})(30), 'learning');
  assert.equal(FL.previewKnowledge(null, {})(1), 'new');
});
