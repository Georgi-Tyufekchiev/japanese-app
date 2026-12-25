import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { songKey, contextKey, validatePack, meaningAllowed, displayEnglish } from './offline-policy.mjs';
const lines = ['静かな音楽を聞く', '青い空', '静かな音楽を聞く'];
const profile = 'a'.repeat(64);
const local = { source: 'lrclib:1', lines, dictionary: 'd1', parser: 'p1', profiles: new Set([profile]) };
const row = { index: 0, context: contextKey(lines, 0), english: 'Listen to quiet music.', withhold: false };
const pack = { schema: 1, song: songKey(local.source, lines), profile, dictionary: 'd1', parser: 'p1', rows: [row] };
const read = (changed) => validatePack(JSON.stringify({ ...pack, ...changed }), local);
const hint = read({}).get(0);
const evidence = { baselineAllowed: true, exactVersion: true, conflict: false, labelMatchesSense: true, sourceReviewed: true };
test('same lyric in distinct contexts is not interchangeable', () => {
  assert.notEqual(contextKey(lines, 0), contextKey(lines, 2));
  assert.notEqual(pack.song, songKey(local.source, [...lines, 'new']));
  assert.notEqual(pack.song, songKey('lrclib:2', lines));
  assert.equal(songKey('s', ['か\u3099']), songKey('s', ['が']));
});
test('a repeated import has the same result and leaves inputs alone', () => {
  assert.deepEqual(read({}), read({}));
  assert.equal(lines.length, 3);
});
test('no grading authority from models or the wire', () => {
  assert.equal(meaningAllowed(evidence, hint), true);
  assert.equal(meaningAllowed(evidence, { ...hint, withhold: true }), false);
  for (const change of [
    { baselineAllowed: false },
    { sourceReviewed: false },
    { labelMatchesSense: false },
    { exactVersion: false },
    { conflict: true },
  ]) {
    assert.equal(meaningAllowed({ ...evidence, ...change }, hint), false);
  }
  assert.equal(meaningAllowed({}, hint), false);
});
test('human wins, all machine outputs marked, absent English allowed', () => {
  assert.equal(displayEnglish('Human', hint, 'other').source, 'human');
  assert.equal(displayEnglish(null, hint, 'other').mark, '✦');
  assert.equal(displayEnglish(null, null, 'other').mark, '✦');
  assert.equal(displayEnglish(null, null, null), null);
});
test('reject stale, oversized, forged, reordered or partially invalid input as one unit', () => {
  for (const bad of [
    { schema: 2 },
    { profile: 'x' },
    { parser: 'old' },
    { dictionary: 'old' },
    { song: 'bad' },
    { approved: true },
    { rows: [] },
    { rows: [row, row] },
  ]) {
    assert.throws(() => read(bad));
  }
  for (const change of [
    { index: 2 },
    { index: -1 },
    { index: 0.5 },
    { context: 'old' },
    { quiz: true },
    { withhold: 'false' },
    { english: 'a'.repeat(201) },
    { english: '<b>hi</b>' },
    { english: 'hi\u202e' },
    { english: 'English with 語' },
  ]) {
    assert.throws(() => read({ rows: [{ ...row, ...change }] }));
  }
  assert.throws(() => read({ rows: [row, { ...row, index: 1, context: contextKey(lines, 1), approved: true }] }));
  assert.throws(() => validatePack(' '.repeat(512 * 1024 + 1), local));
});
test('the shared vectors, which the reader checks its browser hashes against', () => {
  const { songs } = JSON.parse(readFileSync(new URL('./offline-vectors.json', import.meta.url), 'utf8'));
  assert.ok(songs.length >= 3);
  for (const s of songs) {
    assert.equal(songKey(s.source, s.lines), s.song, s.name);
    assert.deepEqual(s.lines.map((_, i) => contextKey(s.lines, i)), s.contexts, s.name);
  }
});
