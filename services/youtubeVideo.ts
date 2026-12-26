import type { VideoInfo } from '@/utils/videoSong';
import { isYouTubeId } from '@/utils/youtubeId';
import { clipFromOembed, videoFromOembed, videoFromPage } from '@/utils/youtubePage';

/**
 * What a pasted YouTube link is (docs/songs.md 17): one request for its page, made when the learner searches with a link.
 * The page gives the length, which tells the versions of a song apart; when it says nothing (a consent page) YouTube's
 * oEmbed still gives the title and the channel. No key, no cookies kept, nothing about the learner.
 */

export const YOUTUBE_TIMEOUT_MS = 10_000;

export type VideoErrorCode = 'offline' | 'timeout' | 'not-found' | 'not-allowed';

export class VideoError extends Error {
  readonly code: VideoErrorCode;
  constructor(code: VideoErrorCode) {
    super(code);
    this.name = 'VideoError';
    this.code = code;
  }
}

interface VideoOptions {
  /** For tests; defaults to the global `fetch`. */
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

/** The body, or null when YouTube answers with an error. Throws `VideoError` for no network and for a slow one. */
const read = <T>(url: string, body: (response: Response) => Promise<T>, options: VideoOptions): Promise<T | null> =>
  send(url, async (response) => (response.ok ? body(response) : null), options);

async function send<T>(url: string, take: (response: Response) => Promise<T>, { fetchFn = fetch, timeoutMs = YOUTUBE_TIMEOUT_MS }: VideoOptions): Promise<T | null> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const response = await fetchFn(url, { signal: controller.signal, credentials: 'omit' });
    return await take(response);
  } catch (error) {
    if (timedOut) throw new VideoError('timeout');
    if (error instanceof VideoError) throw error;
    if (error instanceof SyntaxError) return null; // an answer that is not JSON
    throw new VideoError('offline');
  } finally {
    clearTimeout(timer);
  }
}

export interface ClipInfo {
  title: string;
  /** Its shape, not its real size. */
  width: number;
  height: number;
}

/**
 * A video to play behind a song (docs/songs.md 20): its title and shape, and whether it may play in an app at all, which
 * oEmbed refuses to answer for (401) otherwise. Asked for as a Short: only then does a vertical video say it is one.
 */
export async function readYouTubeClip(videoId: string, options: VideoOptions = {}): Promise<ClipInfo> {
  if (!isYouTubeId(videoId)) throw new VideoError('not-found');
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/shorts/${videoId}`)}`;
  const answer = await send(
    url,
    async (response) => {
      if (response.status === 401 || response.status === 403) throw new VideoError('not-allowed');
      return response.ok ? ((await response.json()) as unknown) : null;
    },
    options,
  );
  const clip = clipFromOembed(answer);
  if (!clip) throw new VideoError('not-found');
  return clip;
}

export async function readYouTubeVideo(videoId: string, options: VideoOptions = {}): Promise<VideoInfo> {
  if (!isYouTubeId(videoId)) throw new VideoError('not-found');
  const page = `https://www.youtube.com/watch?v=${videoId}`;
  // A page too slow to come is no reason to stop: the small answer may still.
  const html = await read(page, (r) => r.text(), options).catch((error: unknown) => {
    if (error instanceof VideoError && error.code === 'timeout') return null;
    throw error;
  });
  const video = html ? videoFromPage(html, videoId) : null;
  if (video) return video;
  const small = await read(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(page)}`, (r) => r.json() as Promise<unknown>, options);
  const named = videoFromOembed(small);
  if (!named) throw new VideoError('not-found');
  return named;
}
