/**
 * Song line translations (docs/songs.md 14): the device-local table, and fetching / pasting into it with the sites
 * mocked. Invented lines and pages only. Against the built dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

const LRC = '[00:01.00]月が出た\n[00:05.00]海へ行こう\n[00:09.00]風の歌\n[00:13.00]月が出た';
const NEW_SONG = { lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', durationSec: 20, synced: true, lrc: LRC };

const SITE = 'https://lyricstranslate.com';
const LT_ARTIST = '<a href="/en/test-band-blue-moon-road-lyrics.html">Blue Moon Road</a>';
const LT_SONG = '<a href="/en/blue-moon-road-test-band.html-1">English</a><a href="/en/blue-moon-road-test-band.html-2">#2</a>';
const ll = (key, text) => `<div class="ll-${key}">${text}</div>`;
const LT_PAGE = (en) =>
  ['1-1', '1-2', '2-1'].map((k, n) => ll(k, ['月が出た', '海へ行こう', '風の歌'][n])).join('') + ['1-1', '1-2', '2-1'].map((k, n) => ll(k, en[n])).join('');

const CCL_POST = `<table><tr><th>Romanization</th><th>Japanese</th><th>Translation</th></tr><tr><td><p><span>x</span></p></td>
  <td><p><span>月が出た<br>海へ行こう</span></p><p><span>風の歌</span></p></td>
  <td><p><span>CCL moon<br>CCL sea</span></p><p><span>CCL wind</span></p></td></tr></table>`;

function installFetch(routes) {
  global.fetch = jest.fn(async (url) => {
    const hit = Object.entries(routes).find(([k]) => url === k || (k.endsWith('*') && url.startsWith(k.slice(0, -1))));
    if (!hit) return { status: 404, ok: false, text: async () => '', json: async () => ({}) };
    const body = hit[1];
    return { status: 200, ok: true, text: async () => (typeof body === 'string' ? body : ''), json: async () => body };
  });
}

describeIfBuilt('song translations', () => {
  const store = require('../songTranslations');
  const songs = require('../songs');
  const helper = require('../../songTranslation');
  const ccl = require('../../ccl');
  const lt = require('../../lyricstranslate');
  const realFetch = global.fetch;

  beforeEach(() => {
    mockDb = createNodeDatabase();
    ccl.clearCclCache();
    lt.clearLyricsTranslateCache();
    lt.setLyricsTranslateGap(0);
  });
  afterAll(() => {
    global.fetch = realFetch;
  });

  it('stores, reads, replaces and deletes a translation; songsWithTranslation lists the songs', async () => {
    expect(await store.getSongTranslation(1)).toBeNull();
    expect([...(await store.songsWithTranslation())]).toEqual([]);
    const at = new Date(2026, 11, 21, 12);
    await store.setSongTranslation({ songId: 1, source: 'ccl', url: 'https://example.test/p', title: 'T', lines: new Map([[0, 'a'], [3, 'b']]), matched: 2, total: 4 }, at);
    expect(await store.getSongTranslation(1)).toEqual({ songId: 1, source: 'ccl', url: 'https://example.test/p', title: 'T', lines: { 0: 'a', 3: 'b' }, matched: 2, total: 4, fetchedAt: at.toISOString() });
    await store.setSongTranslation({ songId: 1, source: 'paste', lines: { 1: 'c' }, matched: 1, total: 4 }, at);
    expect(await store.getSongTranslation(1)).toMatchObject({ source: 'paste', url: null, title: null, lines: { 1: 'c' } });
    await store.setSongTranslation({ songId: 2, source: 'lyricstranslate', lines: {}, matched: 0, total: 0 }, at);
    expect([...(await store.songsWithTranslation())].sort()).toEqual([1, 2]);
    await store.deleteSongTranslation(1);
    expect(await store.getSongTranslation(1)).toBeNull();
    expect([...(await store.songsWithTranslation())]).toEqual([2]);
  });

  it('does not show a row an older aligner wrote, but keeps it; a machine one stays', async () => {
    await mockDb.execAsync(
      'CREATE TABLE song_translations (song_id INTEGER PRIMARY KEY, source TEXT NOT NULL, url TEXT, title TEXT, lines_json TEXT NOT NULL, matched INTEGER NOT NULL, total INTEGER NOT NULL, fetched_at TEXT NOT NULL)',
    );
    for (const [id, source] of [[1, 'paste'], [2, 'machine']]) {
      await mockDb.runAsync('INSERT INTO song_translations VALUES (?, ?, NULL, NULL, ?, 1, 1, ?)', id, source, '{"0":"a"}', '2026-01-01');
    }
    expect(await store.getSongTranslation(1)).toBeNull();
    expect(await store.getSongTranslation(1, { includeStale: true })).toMatchObject({ source: 'paste', lines: {}, stale: true });
    expect(await store.getSongTranslation(2)).toMatchObject({ lines: { 0: 'a' } });
    expect([...(await store.songsWithTranslation())]).toEqual([2]);
  });

  it('keeps a machine translation as its own source, listed by songsWithMachineTranslation', async () => {
    await store.setSongTranslation({ songId: 1, source: 'machine', title: 'Apple Translation', lines: { 0: 'a' }, matched: 1, total: 1 });
    await store.setSongTranslation({ songId: 2, source: 'ccl', lines: { 0: 'a' }, matched: 1, total: 1 });
    expect(await store.getSongTranslation(1)).toMatchObject({ source: 'machine', url: null, title: 'Apple Translation' });
    expect([...(await store.songsWithMachineTranslation())]).toEqual([1]);
    // a human translation replaces it
    await store.setSongTranslation({ songId: 1, source: 'lyricstranslate', lines: { 0: 'b' }, matched: 1, total: 1 });
    expect([...(await store.songsWithMachineTranslation())]).toEqual([]);
  });

  it('lists the fetched songs an older aligner left lines out of, still shown meanwhile', async () => {
    await store.setSongTranslation({ songId: 1, source: 'ccl', lines: { 0: 'a' }, matched: 1, total: 2 });
    await store.setSongTranslation({ songId: 2, source: 'lyricstranslate', lines: { 0: 'a' }, matched: 1, total: 1 });
    await store.setSongTranslation({ songId: 3, source: 'paste', lines: { 0: 'a' }, matched: 1, total: 2 });
    expect([...(await store.songsWithGaps())]).toEqual([]);
    await mockDb.execAsync('UPDATE song_translations SET aligned = 2');
    expect([...(await store.songsWithGaps())]).toEqual([1]);
    expect(await store.getSongTranslation(1)).toMatchObject({ lines: { 0: 'a' } });
  });

  it('is not part of a backup or a sync: no tombstones are written', async () => {
    await store.setSongTranslation({ songId: 1, source: 'paste', lines: { 0: 'a' }, matched: 1, total: 1 });
    await store.deleteSongTranslation(1);
    expect(await mockDb.getAllAsync('SELECT * FROM sync_tombstones')).toEqual([]);
  });

  it('fetches from LyricsTranslate first and stores the pairs against the song lines (repeats share)', async () => {
    const id = await songs.addSong(NEW_SONG);
    installFetch({
      [`${SITE}/en/test-band-lyrics.html`]: LT_ARTIST,
      [`${SITE}/en/test-band-blue-moon-road-lyrics.html`]: LT_SONG,
      [`${SITE}/en/blue-moon-road-test-band.html-1`]: LT_PAGE(['LT moon', 'LT sea', 'LT wind']),
    });
    const result = await helper.fetchTranslationForSong(id);
    expect(result).toMatchObject({ status: 'ok', source: 'lyricstranslate', matched: 4, total: 4, url: `${SITE}/en/blue-moon-road-test-band.html-1` });
    const saved = await store.getSongTranslation(id);
    expect(saved.lines).toEqual({ 0: 'LT moon', 1: 'LT sea', 2: 'LT wind', 3: 'LT moon' });
    expect(global.fetch.mock.calls.every(([url]) => !url.includes('colorcodedlyrics'))).toBe(true);
  });

  it('falls back to Color Coded Lyrics when LyricsTranslate does not know the song, and can be told which source and page', async () => {
    const id = await songs.addSong(NEW_SONG);
    installFetch({
      'https://colorcodedlyrics.com/wp-json/wp/v2/categories?*': [{ id: 40, count: 1, name: 'Test Band (テスト)' }],
      'https://colorcodedlyrics.com/wp-json/wp/v2/posts?*': [{ id: 77, link: 'https://example.test/ccl', title: { rendered: 'Test Band &#8211; Blue Moon Road' } }],
      'https://colorcodedlyrics.com/wp-json/wp/v2/posts/77?*': { link: 'https://example.test/ccl', title: { rendered: 'Test Band &#8211; Blue Moon Road' }, content: { rendered: CCL_POST } },
    });
    const result = await helper.fetchTranslationForSong(id);
    expect(result).toMatchObject({ status: 'ok', source: 'ccl', matched: 4, total: 4, url: 'https://example.test/ccl' });
    expect((await store.getSongTranslation(id)).lines[3]).toBe('CCL moon');

    // an explicit LyricsTranslate page replaces it
    installFetch({ 'https://example.test/lt': LT_PAGE(['B moon', 'B sea', 'B wind']) });
    const other = await helper.fetchTranslationForSong(id, { source: 'lyricstranslate', ref: 'https://example.test/lt' });
    expect(other).toMatchObject({ status: 'ok', source: 'lyricstranslate', matched: 4 });
    expect((await store.getSongTranslation(id)).lines[1]).toBe('B sea');
  });

  it('reports what went wrong without storing anything', async () => {
    const id = await songs.addSong(NEW_SONG);
    expect(await helper.fetchTranslationForSong(999)).toEqual({ status: 'no-song' });
    installFetch({});
    expect((await helper.fetchTranslationForSong(id)).status).toBe('no-match');
    global.fetch = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    ccl.clearCclCache();
    lt.clearLyricsTranslateCache();
    expect(await helper.fetchTranslationForSong(id)).toEqual({ status: 'offline' });
    expect(await store.getSongTranslation(id)).toBeNull();
  });

  it('a page that matches no line of the song is a miss, not stored', async () => {
    const id = await songs.addSong(NEW_SONG);
    installFetch({ 'https://example.test/lt': ll('1-1', '全然違う言葉') + ll('1-1', 'Something else') });
    expect(await helper.fetchTranslationForSong(id, { source: 'lyricstranslate', ref: 'https://example.test/lt' })).toEqual({ status: 'no-match' });
    expect(await store.getSongTranslation(id)).toBeNull();
  });

  it('pastes a translation (source paste, no url)', async () => {
    const id = await songs.addSong(NEW_SONG);
    const text = '月が出た\n海へ行こう\n風の歌\n\nPaste moon\nPaste sea\nPaste wind\n';
    const result = await helper.pasteTranslationForSong(id, text);
    expect(result).toMatchObject({ status: 'ok', source: 'paste', matched: 4, total: 4, url: null, shape: 'blocks' });
    expect((await store.getSongTranslation(id)).lines).toEqual({ 0: 'Paste moon', 1: 'Paste sea', 2: 'Paste wind', 3: 'Paste moon' });
    expect(await helper.pasteTranslationForSong(id, 'only english here')).toEqual({ status: 'no-translation' });
    expect(await helper.pasteTranslationForSong(id, '全然違う言葉\nSomething else')).toEqual({ status: 'no-match' });
  });

  it('takes a pasted link with one fetch, and says why it cannot', async () => {
    const id = await songs.addSong(NEW_SONG);
    installFetch({
      'https://colorcodedlyrics.com/wp-json/wp/v2/posts?slug=blue-moon&*': [{ link: 'https://example.test/ccl', title: { rendered: 'T' }, content: { rendered: CCL_POST } }],
    });
    expect(await helper.linkTranslationForSong(id, 'https://colorcodedlyrics.com/2023/05/blue-moon/')).toMatchObject({ status: 'ok', source: 'ccl', matched: 4 });
    expect(global.fetch).toHaveBeenCalledTimes(1);
    expect((await helper.linkTranslationForSong(id, 'https://example.test/x')).status).toBe('bad-link');
    expect((await helper.linkTranslationForSong(id, 'https://lyricstranslate.com/en/gone-song')).status).toBe('no-page');
  });

  it('deleting a song takes its translation with it, and only its own', async () => {
    const id = await songs.addSong(NEW_SONG);
    const other = await songs.addSong({ ...NEW_SONG, lrclibId: 4243, title: 'Second' });
    await store.setSongTranslation({ songId: id, source: 'paste', lines: { 0: 'a' }, matched: 1, total: 1 });
    await store.setSongTranslation({ songId: other, source: 'paste', lines: { 0: 'b' }, matched: 1, total: 1 });
    await songs.deleteSong(id);
    expect(await store.getSongTranslation(id)).toBeNull();
    expect([...(await store.songsWithTranslation())]).toEqual([other]);
  });

  it('remembers the EN switch of the reels on this device, on until turned off', async () => {
    const state = require('../deviceState');
    expect(await state.getReelsTranslation()).toBe(true);
    await state.setReelsTranslation(false);
    expect(await state.getReelsTranslation()).toBe(false);
    await state.setReelsTranslation(true);
    expect(await state.getReelsTranslation()).toBe(true);
  });

  it('remembers the first-time cues of the reels on this device', async () => {
    const state = require('../deviceState');
    expect(await state.getReelsCues()).toBeNull();
    await state.setReelsCues('{"tap":3}');
    expect(await state.getReelsCues()).toBe('{"tap":3}');
  });
});
