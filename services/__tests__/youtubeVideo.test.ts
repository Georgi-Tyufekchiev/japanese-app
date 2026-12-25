import { readYouTubeVideo, VideoError } from '../youtubeVideo';

const ID = 'dQw4w9WgXcQ';
// Invented; as the page writes it: another video's details and an overlay come first, and strings hold braces and quotes.
const page = `<html><script>var a = "\\x22videoDetails\\x22:{"; {"videoDetails":{"playerOverlayVideoDetailsRenderer":{"title":{}}}}</script>
<script>var b = {"videoDetails":{"videoId":"aaaaaaaaaaa","title":"Another","lengthSeconds":"10","author":"Someone"}};
var ytInitialPlayerResponse = {"videoDetails":{"videoId":"${ID}","title":"Test Band「月の\\"歌}」","lengthSeconds":"201","thumbnail":{"thumbnails":[{"url":"u"}]},"author":"Test Band","musicVideoType":"MUSIC_VIDEO_TYPE_OMV"},"other":1};</script></html>`;
const oembed = { title: 'Test Band - Moon', author_name: 'Test Band' };

const net = (answers: { page?: string | number | Error; oembed?: unknown }) => {
  const calls: string[] = [];
  const fetchFn = (async (url: string) => {
    calls.push(url);
    const a = url.includes('/oembed') ? answers.oembed : answers.page;
    if (a instanceof Error) throw a;
    if (typeof a === 'number') return { ok: false, status: a };
    return { ok: true, status: 200, text: async () => a, json: async () => a };
  }) as unknown as typeof fetch;
  return { calls, fetchFn };
};
const code = async (promise: Promise<unknown>) => ((await promise.catch((e: unknown) => e)) as VideoError).code;

describe('readYouTubeVideo', () => {
  it("reads the page's own video, with its length, in one request", async () => {
    const { calls, fetchFn } = net({ page });
    expect(await readYouTubeVideo(ID, { fetchFn })).toEqual({ title: 'Test Band「月の"歌}」', author: 'Test Band', lengthSeconds: 201, category: '', musicVideoType: 'MUSIC_VIDEO_TYPE_OMV' });
    expect(calls).toEqual([`https://www.youtube.com/watch?v=${ID}`]);
  });

  it.each([['a consent page', '<html>Before you continue</html>'], ['cut off', page.slice(0, -120)], ['refused', 429]])('%s: the title and channel from oEmbed, no length', async (_name, answer) => {
    expect(await readYouTubeVideo(ID, { fetchFn: net({ page: answer, oembed }).fetchFn })).toMatchObject({ title: 'Test Band - Moon', author: 'Test Band', lengthSeconds: 0 });
  });

  it('says what went wrong', async () => {
    expect(await code(readYouTubeVideo(ID, { fetchFn: net({ page: 404, oembed: 404 }).fetchFn }))).toBe('not-found');
    expect(await code(readYouTubeVideo('nope', { fetchFn: net({ page }).fetchFn }))).toBe('not-found');
    expect(await code(readYouTubeVideo(ID, { fetchFn: net({ page: new TypeError('Network request failed') }).fetchFn }))).toBe('offline');
    const slow = ((_url: string, init: RequestInit) => new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(new Error('Aborted'))))) as unknown as typeof fetch;
    expect(await code(readYouTubeVideo(ID, { fetchFn: slow, timeoutMs: 5 }))).toBe('timeout');
  });
});
