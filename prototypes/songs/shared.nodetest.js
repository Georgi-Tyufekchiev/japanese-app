// Run: node --test prototypes/songs/   Fake storage; invented data only.
const test = require('node:test');
const assert = require('node:assert/strict');
const Shared = require('./shared.js');

function fakeStorage(initial = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => (k in data ? data[k] : null),
    setItem: (k, v) => { data[k] = String(v); },
    removeItem: (k) => { delete data[k]; },
  };
}

test.beforeEach(() => {
  Shared.useStorage(fakeStorage());
  globalThis.KNOWN = { 1: 'known', 2: 'learning' };
});

test.after(() => {
  delete globalThis.KNOWN;
});

test('STORE_KEY', () => {
  assert.equal(Shared.STORE_KEY, 'songsproto.v1');
});

test('knowledge: KNOWN fills in, absent is new', () => {
  const k = Shared.knowledge();
  assert.equal(k(1), 'known');
  assert.equal(k(2), 'learning');
  assert.equal(k(99), 'new');
});

test('taps override KNOWN, both ways', () => {
  Shared.setTap(1, 'new');
  Shared.setTap(99, 'known');
  Shared.setTap(2, 'known');
  const k = Shared.knowledge();
  assert.equal(k(1), 'new');
  assert.equal(k(99), 'known');
  assert.equal(k(2), 'known');
  assert.deepEqual(Shared.taps(), { 1: 'new', 99: 'known', 2: 'known' });
});

test('knowledge is a snapshot: call again after a change', () => {
  const before = Shared.knowledge();
  Shared.setTap(50, 'learning');
  assert.equal(before(50), 'new');
  assert.equal(Shared.knowledge()(50), 'learning');
});

test('setTap rejects a bad state and writes nothing', () => {
  assert.throws(() => Shared.setTap(5, 'mastered'));
  assert.deepEqual(Shared.taps(), {});
});

test('reset clears the taps and falls back to KNOWN', () => {
  Shared.setTap(1, 'new');
  Shared.reset();
  assert.deepEqual(Shared.taps(), {});
  assert.equal(Shared.knowledge()(1), 'known');
});

test('taps: corrupt or foreign storage is treated as empty; bad states are dropped', () => {
  Shared.useStorage(fakeStorage({ [Shared.STORE_KEY]: '{not json' }));
  assert.deepEqual(Shared.taps(), {});
  Shared.useStorage(fakeStorage({ [Shared.STORE_KEY]: JSON.stringify({ 7: 'known', 8: 'bogus' }) }));
  assert.deepEqual(Shared.taps(), { 7: 'known' });
});

test('with no KNOWN at all, everything is new', () => {
  delete globalThis.KNOWN;
  assert.equal(Shared.knowledge()(1), 'new');
});

test('onChange fires on setTap and reset, stops after unsubscribe', () => {
  let n = 0;
  const off = Shared.onChange(() => { n++; });
  Shared.setTap(3, 'known');
  Shared.reset();
  assert.equal(n, 2);
  off();
  Shared.setTap(3, 'known');
  assert.equal(n, 2);
});

test('onChange fires for the storage event of another tab, only for our key', () => {
  let n = 0;
  const off = Shared.onChange(() => { n++; });
  Shared.handleStorageEvent({ key: Shared.STORE_KEY });
  Shared.handleStorageEvent({ key: null });
  assert.equal(n, 2);
  Shared.handleStorageEvent({ key: 'something.else' });
  assert.equal(n, 2);
  off();
});

test('a throwing listener does not stop the others', () => {
  let ran = false;
  const a = Shared.onChange(() => { throw new Error('boom'); });
  const b = Shared.onChange(() => { ran = true; });
  Shared.setTap(4, 'known');
  assert.ok(ran);
  a();
  b();
});

test('furiganaHtml escapes < and & and quotes', () => {
  const piece = { surface: 'a<b&c', furigana: [{ text: '<x>', reading: 'r&r' }, { text: '"q"', reading: null }] };
  const html = Shared.furiganaHtml(piece, true);
  assert.equal(html, '<ruby>&lt;x&gt;<rt>r&amp;r</rt></ruby>&quot;q&quot;');
  assert.ok(!html.includes('<x>'));
  const plain = Shared.furiganaHtml({ surface: 'a<b&c', furigana: [] }, true);
  assert.equal(plain, 'a&lt;b&amp;c');
});

test('furiganaHtml: hidden furigana leaves no ruby; no reading means no ruby', () => {
  const piece = { surface: 'xy', furigana: [{ text: 'x', reading: 'ex' }, { text: 'y', reading: null }] };
  assert.equal(Shared.furiganaHtml(piece, false), 'xy');
  assert.equal(Shared.furiganaHtml(piece, true), '<ruby>x<rt>ex</rt></ruby>y');
});

test('escapeHtml: null and numbers', () => {
  assert.equal(Shared.escapeHtml(null), '');
  assert.equal(Shared.escapeHtml(5), '5');
});

test('COLORS and BASE_CSS: app palette, no gradients, shadows or glows; reduced motion rule', () => {
  assert.equal(Shared.COLORS['--paper'], '#F7F3EC');
  assert.equal(Shared.COLORS['--ink'], '#22201C');
  assert.equal(Shared.COLORS_DARK['--paper'], '#14120F');
  assert.match(Shared.BASE_CSS, /--paper:#F7F3EC/);
  assert.match(Shared.BASE_CSS, /:focus-visible/);
  assert.match(Shared.BASE_CSS, /prefers-reduced-motion:reduce/);
  assert.match(Shared.BASE_CSS, /Mincho/);
  assert.ok(!/gradient|shadow|glow/i.test(Shared.BASE_CSS));
});

test('prefersReducedMotion is false without matchMedia', () => {
  assert.equal(Shared.prefersReducedMotion(), false);
});

test('loadSong: resolves a song already on the page; rejects a bad name', async () => {
  globalThis.SONGS = { demo: { slug: 'demo' } };
  assert.deepEqual(await Shared.loadSong('demo'), { slug: 'demo' });
  await assert.rejects(Shared.loadSong('../x'));
  delete globalThis.SONGS;
});
