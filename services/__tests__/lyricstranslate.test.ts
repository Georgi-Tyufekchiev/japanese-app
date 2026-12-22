import { artistSlug, clearLyricsTranslateCache, findLyricsTranslateSongs, getLyricsTranslatePage, getTranslationLinks, LyricsTranslateError, setLyricsTranslateGap } from '../lyricstranslate';

// Invented pages only: no real lyric or translation is used anywhere.

const code = async (promise: Promise<unknown>) => ((await promise.catch((e) => e)) as LyricsTranslateError).code;

const route = (table: Record<string, { status?: number; body: string }>): typeof fetch =>
  jest.fn(async (url: string) => {
    const key = Object.keys(table).find((k) => url === k);
    if (!key) return { status: 404, ok: false, text: async () => '' };
    const { status = 200, body } = table[key];
    return { status, ok: status >= 200 && status < 300, text: async () => body };
  }) as unknown as typeof fetch;

const SITE = 'https://lyricstranslate.com';
const ARTIST_1 = `<a href="/en/test-band-blue-moon-road-lyrics.html">Blue Moon Road</a><a href="/en/test-band-lyrics.html?page=1" rel="next">next</a>`;
const ARTIST_2 = `<a href="/en/test-band-blue-moon-road-japanese-version-lyrics.html">Blue Moon Road (Japanese Version)</a>`;
const SONG = `<a href="/en/blue-moon-road-test-band.html-1">English</a><a href="/en/blue-moon-road-test-band.html-2">#2</a><a href="/en/x-fr.html">French</a>`;
const TRANSLATION = `<div class="ll-1-1">月が出た</div><div class="ll-1-2">海へ行こう</div><div class="ll-1-1">The moon came out</div><div class="ll-1-2">To the sea</div>`;

beforeEach(() => {
  clearLyricsTranslateCache();
  setLyricsTranslateGap(0);
});

describe('LyricsTranslate client', () => {
  it('makes the artist address part', () => {
    expect(artistSlug('TWICE')).toBe('twice');
    expect(artistSlug('Test Band & Co.')).toBe('test-band-and-co');
    expect(artistSlug('Café Tacvba')).toBe('cafe-tacvba');
    expect(artistSlug('トゥワイス')).toBe('');
  });

  it('follows the artist pages and ranks the songs, the Japanese version first for a Japanese song', async () => {
    const fetchFn = route({
      [`${SITE}/en/test-band-lyrics.html`]: { body: ARTIST_1 },
      [`${SITE}/en/test-band-lyrics.html?page=1`]: { body: ARTIST_2 },
    });
    const japanese = await findLyricsTranslateSongs('Test Band', 'Blue Moon Road', true, { fetchFn });
    expect(japanese.map((s) => [s.url.split('/').pop(), s.japanese])).toEqual([
      ['test-band-blue-moon-road-japanese-version-lyrics.html', true],
      ['test-band-blue-moon-road-lyrics.html', false],
    ]);
    const original = await findLyricsTranslateSongs('Test Band', 'Blue Moon Road', false, { fetchFn });
    expect(original[0].japanese).toBe(false);
    expect(fetchFn).toHaveBeenCalledTimes(2); // cached after the first call
  });

  it('says not-found for an artist page that is missing or lists no songs', async () => {
    expect(await code(findLyricsTranslateSongs('Nobody', 'x', true, { fetchFn: route({}) }))).toBe('not-found');
    expect(await code(findLyricsTranslateSongs('Empty', 'x', true, { fetchFn: route({ [`${SITE}/en/empty-lyrics.html`]: { body: '<p>none</p>' } }) }))).toBe('not-found');
    expect(await code(findLyricsTranslateSongs('トゥワイス', 'x', true, { fetchFn: route({}) }))).toBe('not-found');
  });

  it('reads the English links of a song page and the pairs of a translation page', async () => {
    const fetchFn = route({ 'https://example.test/song': { body: SONG }, 'https://example.test/none': { body: '<p>x</p>' }, 'https://example.test/t': { body: TRANSLATION }, 'https://example.test/empty': { body: '<div>x</div>' } });
    expect((await getTranslationLinks('https://example.test/song', { fetchFn })).map((l) => l.label)).toEqual(['English', 'English #2']);
    expect(await code(getTranslationLinks('https://example.test/none', { fetchFn }))).toBe('no-translation');
    const page = await getLyricsTranslatePage('https://example.test/t', { fetchFn });
    expect(page.pairs).toEqual([{ jp: '月が出た', en: 'The moon came out' }, { jp: '海へ行こう', en: 'To the sea' }]);
    expect(await code(getLyricsTranslatePage('https://example.test/empty', { fetchFn }))).toBe('no-translation');
  });

  it('reads the song page for the Japanese once, whichever English version is asked', async () => {
    const song = `${SITE}/en/test-band-blue-moon-road-lyrics`;
    const english = (text: string) => `<a href="/en/test-band-lyrics.html">Test Band</a><a href="/en/test-band-blue-moon-road-lyrics">Blue Moon Road</a><div class="ll-0-1">${text}</div>`;
    const fetchFn = route({ [song]: { body: '<div class="ll-0-1">月が出た</div>' }, 'https://example.test/a': { body: english('The moon came out') }, 'https://example.test/b': { body: english('Moonrise') } });
    expect((await getLyricsTranslatePage('https://example.test/a', { fetchFn })).pairs).toEqual([{ jp: '月が出た', en: 'The moon came out' }]);
    expect((await getLyricsTranslatePage('https://example.test/b', { fetchFn })).pairs).toEqual([{ jp: '月が出た', en: 'Moonrise' }]);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('maps a refusal to bad-response and no network to offline', async () => {
    expect(await code(getLyricsTranslatePage('https://example.test/t', { fetchFn: route({ 'https://example.test/t': { status: 403, body: '' } }) }))).toBe('bad-response');
    expect(await code(getLyricsTranslatePage('https://example.test/t', { fetchFn: (async () => { throw new TypeError('x'); }) as typeof fetch }))).toBe('offline');
  });
});
