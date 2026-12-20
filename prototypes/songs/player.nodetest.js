const test = require('node:test');
const assert = require('node:assert/strict');
const SP = require('./player.js');

function fakeStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    _m: m,
  };
}

// invented song, invented timings
const song = {
  lines: [
    { t: 10 },
    { t: 14.5 },
    { t: null },
    { t: 14.5 },
    { t: 30 },
  ],
};

const ID = 'dQw4w9WgXcQ';

test('parseId: every URL form', () => {
  assert.equal(SP.parseId('https://www.youtube.com/watch?v=' + ID), ID);
  assert.equal(SP.parseId('https://www.youtube.com/watch?feature=share&v=' + ID + '&t=42s'), ID);
  assert.equal(SP.parseId('https://youtu.be/' + ID), ID);
  assert.equal(SP.parseId('https://youtu.be/' + ID + '?si=abc123&t=10'), ID);
  assert.equal(SP.parseId('https://www.youtube.com/embed/' + ID), ID);
  assert.equal(SP.parseId('https://www.youtube.com/shorts/' + ID + '?feature=share'), ID);
  assert.equal(SP.parseId('https://music.youtube.com/watch?v=' + ID + '&list=RDAMVM' + ID), ID);
  assert.equal(SP.parseId('youtube.com/watch?v=' + ID), ID);
  assert.equal(SP.parseId('  ' + ID + '  '), ID);
  assert.equal(SP.parseId(ID), ID);
});

test('parseId: junk gives null', () => {
  for (const bad of [
    '',
    '   ',
    null,
    undefined,
    42,
    'hello',
    'https://example.com/watch?v=' + ID,
    'https://www.youtube.com/watch',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/watch?x=' + ID,
    'https://youtu.be/',
    'https://www.youtube.com/embed/',
    ID + 'X',
    'abc def ghi',
  ]) {
    assert.equal(SP.parseId(bad), null, String(bad));
  }
});

test('video storage', () => {
  const st = fakeStorage();
  SP.useStorage(st);
  assert.equal(SP.videoFor('a'), null);
  SP.setVideoFor('a', ID);
  assert.equal(SP.videoFor('a'), ID);
  assert.equal(st.getItem('songsproto.v1.video.a'), ID);
  assert.equal(SP.videoFor('b'), null);
  SP.setVideoFor('a', null);
  assert.equal(SP.videoFor('a'), null);
  assert.equal(st._m.size, 0);
  st.setItem('songsproto.v1.video.c', 'not an id');
  assert.equal(SP.videoFor('c'), null);
});

test('offset storage: default, rounding, bad values', () => {
  const st = fakeStorage();
  SP.useStorage(st);
  assert.equal(SP.offset('a'), 0);
  assert.equal(SP.setOffset('a', 1.26), 1.3);
  assert.equal(SP.offset('a'), 1.3);
  assert.equal(st.getItem('songsproto.v1.offset.a'), '1.3');
  SP.setOffset('a', -0.5);
  assert.equal(SP.offset('a'), -0.5);
  assert.equal(SP.offset('b'), 0);
  st.setItem('songsproto.v1.offset.c', 'junk');
  assert.equal(SP.offset('c'), 0);
  SP.setOffset('d', NaN);
  assert.equal(SP.offset('d'), 0);
});

test('lyricTime and videoTime are inverses', () => {
  assert.equal(SP.lyricTime(20, 1.5), 18.5);
  assert.equal(SP.videoTime(18.5, 1.5), 20);
  assert.equal(SP.lyricTime(20, 0), 20);
  assert.equal(SP.lyricTime(5, -2), 7);
  assert.equal(SP.videoTime(SP.lyricTime(33.3, 0.7), 0.7), 33.3);
});

test('lineAt', () => {
  assert.equal(SP.lineAt(song, 5), -1);
  assert.equal(SP.lineAt(song, 9.99), -1);
  assert.equal(SP.lineAt(song, 10), 0);
  assert.equal(SP.lineAt(song, 12), 0);
  assert.equal(SP.lineAt(song, 14.5), 3); // last of equal times
  assert.equal(SP.lineAt(song, 20), 3); // null line never chosen
  assert.equal(SP.lineAt(song, 30), 4);
  assert.equal(SP.lineAt(song, 999), 4);
  assert.equal(SP.lineAt({ lines: [] }, 5), -1);
  assert.equal(SP.lineAt({ lines: [{ t: null }, { t: null }] }, 5), -1);
  assert.equal(SP.lineAt({}, 5), -1);
});

test('lineSpan', () => {
  assert.deepEqual(SP.lineSpan(song, 0), { start: 10, end: 14.5 });
  assert.deepEqual(SP.lineSpan(song, 1), { start: 14.5, end: 30 }); // equal t's and null skipped
  assert.deepEqual(SP.lineSpan(song, 3), { start: 14.5, end: 30 });
  assert.deepEqual(SP.lineSpan(song, 4), { start: 30, end: 36 }); // last line
  assert.equal(SP.lineSpan(song, 2), null);
  assert.equal(SP.lineSpan(song, 99), null);
});

test('clipSpan: lead, min and max', () => {
  const s = {
    lines: [{ t: 0.1 }, { t: 1 }, { t: 20 }, { t: 40 }, { t: 41 }, { t: 60 }],
  };
  // lead, floored at zero
  assert.deepEqual(SP.clipSpan(s, 0), { start: 0, end: 4 }); // span 0.1..1, min 4
  // short span extended to min
  const c1 = SP.clipSpan(s, 3);
  assert.equal(c1.start, 39.7);
  assert.equal(c1.end, 39.7 + 4);
  // long span cut to max
  const c2 = SP.clipSpan(s, 1);
  assert.equal(c2.start, 0.7);
  assert.equal(c2.end, 0.7 + 8);
  // in range stays
  const t = { lines: [{ t: 10 }, { t: 16 }] };
  const c3 = SP.clipSpan(t, 0);
  assert.equal(c3.start, 9.7);
  assert.equal(c3.end, 16);
  // options
  const c4 = SP.clipSpan(t, 0, { min: 1, max: 3, lead: 0 });
  assert.deepEqual(c4, { start: 10, end: 13 });
  // last line: start + 6 clamps inside min/max
  assert.deepEqual(SP.clipSpan({ lines: [{ t: 50 }] }, 0, { lead: 0 }), { start: 50, end: 56 });
  // null time
  assert.equal(SP.clipSpan(song, 2), null);
});

test('available is false in Node (no location)', () => {
  assert.equal(SP.available(), false);
});
