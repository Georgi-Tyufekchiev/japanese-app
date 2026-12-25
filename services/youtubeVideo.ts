import type { VideoInfo } from '@/utils/videoSong';
import { isYouTubeId } from '@/utils/youtubeId';
import { videoFromOembed, videoFromPage } from '@/utils/youtubePage';

/**
 * What a pasted YouTube link is (docs/songs.md 17): one request for its page, made when the learner searches with a link.
 * The page gives the length, which tells the versions of a song apart; when it says nothing (a consent page) YouTube's
 * oEmbed still gives the title and the channel. No key, no cookies kept, nothing about the learner.
 */

export const YOUTUBE_TIMEOUT_MS = 10_000;

export type VideoErrorCode = 'offline' | 'timeout' | 'not-found';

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
async function read<T>(url: string, body: (response: Response) => Promise<T>, { fetchFn = fetch, timeoutMs = YOUTUBE_TIMEOUT_MS }: VideoOptions): Promise<T | null> {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  try {
    const response = await fetchFn(url, { signal: controller.signal, credentials: 'omit' });
    return response.ok ? await body(response) : null;
  } catch (error) {
    if (timedOut) throw new VideoError('timeout');
    if (error instanceof SyntaxError) return null; // an answer that is not JSON
    throw new VideoError('offline');
  } finally {
    clearTimeout(timer);
  }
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
