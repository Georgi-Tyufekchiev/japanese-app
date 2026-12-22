import { clearCclCache, CclError, findArtistCategory, findCclCandidates, getCclPost, listArtistPosts, parsePosts, pickArtistCategory } from '../ccl';

// Invented pages only: no real lyric or translation is used anywhere.

const code = async (promise: Promise<unknown>) => ((await promise.catch((e) => e)) as CclError).code;

const route = (table: Record<string, { status?: number; body: unknown }>): jest.Mock =>
  jest.fn(async (url: string) => {
    const key = Object.keys(table).find((k) => url.includes(k));
    if (!key) throw new TypeError('no route');
    const { status = 200, body } = table[key];
    return { status, ok: status >= 200 && status < 300, json: async () => body, text: async () => String(body) };
  });

const asFetch = (mock: jest.Mock) => mock as unknown as typeof fetch;

const page = (n: number) => Array.from({ length: n }, (_, i) => ({ id: 1000 + i, link: `https://example.test/p${i}`, title: { rendered: `Test Band &#8211; Song ${i}` } }));

const POST_HTML = `<table><tr><th>Romanization</th><th>Japanese</th><th>Translation</th></tr><tr>
  <td><p><span>tsuki ga deta</span></p></td><td><p><span>月が出た</span></p></td><td><p><span>The moon came out</span></p></td></tr></table>`;

beforeEach(() => clearCclCache());

describe('Color Coded Lyrics client', () => {
  it('picks the category whose name holds the artist', () => {
    const json = [
      { id: 1, count: 2, name: 'Test Band Member (솔로)' },
      { id: 2, count: 317, name: 'Test Band (테스트/テストバンド)' },
      { id: 3, count: 9, name: 'Unrelated' },
    ];
    expect(pickArtistCategory(json, 'TEST BAND')?.id).toBe(2);
    expect(pickArtistCategory(json, 'Nobody')).toBeNull();
    expect(() => pickArtistCategory({}, 'x')).toThrow(CclError);
  });

  it('reads posts and skips malformed ones', () => {
    expect(parsePosts([{ id: 5, link: 'l', title: { rendered: 'T' } }, { id: 'x' }, null])).toEqual([{ id: 5, link: 'l', title: 'T' }]);
  });

  it('lists every page of posts once, and remembers them', async () => {
    const fetchFn = jest.fn(async (url: string) => {
      const p = Number(/[?&]page=(\d+)/.exec(url)?.[1]);
      const body = p === 1 ? page(100) : p === 2 ? page(30) : [];
      return { status: 200, ok: true, json: async () => body };
    });
    const posts = await listArtistPosts(7, { fetchFn: fetchFn as unknown as typeof fetch });
    expect(posts).toHaveLength(130);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    await listArtistPosts(7, { fetchFn: fetchFn as unknown as typeof fetch });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('finds candidates for a song through the artist category', async () => {
    const fetchFn = asFetch(
      route({
        'categories?search=': { body: [{ id: 40, count: 3, name: 'Test Band (テスト)' }] },
        'posts?search=': { body: [] },
        'posts?categories=40': { body: [{ id: 11, link: 'https://example.test/a', title: { rendered: 'Test Band &#8211; Song A' } }, { id: 12, link: 'https://example.test/b', title: { rendered: 'Test Band &#8211; Song A (Japanese Ver.)' } }] },
      }),
    );
    const found = await findCclCandidates('Test Band', 'Song A', true, { fetchFn });
    expect(found.map((c) => [c.id, c.japanese])).toEqual([[12, true], [11, false]]);
    expect(await findCclCandidates('Test Band', 'Not There', true, { fetchFn })).toEqual([]);
  });

  it('says not-found when the artist has no category', async () => {
    const fetchFn = asFetch(route({ 'categories?search=': { body: [] } }));
    expect(await code(findArtistCategory('Nobody', { fetchFn }))).toBe('not-found');
    expect(await code(findArtistCategory('  ', { fetchFn }))).toBe('not-found');
  });

  it('reads a post into columns, and says no-translation when it cannot pair', async () => {
    const ok = asFetch(route({ '/posts/9': { body: { link: 'https://example.test/s', title: { rendered: 'Test Band &#8211; Song' }, content: { rendered: POST_HTML } } } }));
    const post = await getCclPost(9, { fetchFn: ok });
    expect(post).toMatchObject({ link: 'https://example.test/s', title: 'Test Band – Song' });
    expect(post.columns.japanese).toEqual([['月が出た']]);
    const empty = asFetch(route({ '/posts/9': { body: { link: 'l', title: { rendered: 'T' }, content: { rendered: '<p>nothing</p>' } } } }));
    expect(await code(getCclPost(9, { fetchFn: empty }))).toBe('no-translation');
    const odd = asFetch(route({ '/posts/9': { body: { nonsense: true } } }));
    expect(await code(getCclPost(9, { fetchFn: odd }))).toBe('bad-response');
  });

  it('maps failures to codes', async () => {
    expect(await code(getCclPost(1, { fetchFn: asFetch(route({ '/posts/1': { status: 404, body: {} } })) }))).toBe('not-found');
    expect(await code(getCclPost(1, { fetchFn: asFetch(route({ '/posts/1': { status: 500, body: {} } })) }))).toBe('bad-response');
    expect(await code(getCclPost(1, { fetchFn: (async () => { throw new TypeError('Network request failed'); }) as typeof fetch }))).toBe('offline');
    const slow = ((_: string, init: { signal: AbortSignal }) =>
      new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))))) as unknown as typeof fetch;
    expect(await code(getCclPost(1, { fetchFn: slow, timeoutMs: 5 }))).toBe('timeout');
  });

  it('sends a generic client name and nothing else about the learner', async () => {
    const fetchFn = route({ '/posts/9': { body: { link: 'l', title: { rendered: 'T' }, content: { rendered: POST_HTML } } } });
    await getCclPost(9, { fetchFn: asFetch(fetchFn) });
    const init = fetchFn.mock.calls[0][1] as { headers: Record<string, string> };
    expect(Object.keys(init.headers).sort()).toEqual(['Accept', 'User-Agent']);
    expect(init.headers['User-Agent']).toBe('KanjiApp');
  });
});

describe('a song outside the artist category', () => {
  it('is found by the search, keeping only posts headed by the artist', async () => {
    const fetchFn = asFetch(
      route({
        'categories?search=': { body: [{ id: 40, count: 1, name: 'Test Band' }] },
        'posts?categories=40': { body: [{ id: 1, link: 'a', title: { rendered: 'Test Band &#8211; Other Song' } }] },
        'posts?search=': {
          body: [
            { id: 2, link: 'b', title: { rendered: 'Someone Else &#8211; Blue Moon' } },
            { id: 3, link: 'c', title: { rendered: 'Test Band &#8211; Blue Moon' } },
          ],
        },
      }),
    );
    expect((await findCclCandidates('Test Band', 'Blue Moon', true, { fetchFn })).map((c) => c.id)).toEqual([3]);
  });
});
