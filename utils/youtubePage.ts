import type { VideoInfo } from './videoSong';

/** What a YouTube watch page and YouTube's oEmbed answer say about a video. Pure; the fetches are `services/youtubeVideo.ts`. */

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The JSON object that starts at `from` (a `{`): to its own closing brace, those inside strings left out. */
function objectAt(source: string, from: number): unknown {
  let depth = 0;
  let quoted = false;
  for (let i = from; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '\\') i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try {
        return JSON.parse(source.slice(from, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** The video of a watch page's player response, or null: a consent page, or a video that is gone, has none. */
export function videoFromPage(html: string, videoId: string): VideoInfo | null {
  const mark = '"videoDetails":';
  for (let at = html.indexOf(mark); at >= 0; at = html.indexOf(mark, at + mark.length)) {
    const from = at + mark.length;
    if (html[from] !== '{') continue;
    const details = record(objectAt(html, from));
    // The page's other videos, and its own overlay, have details too.
    if (details?.videoId !== videoId || !str(details.title)) continue;
    const seconds = Number(details.lengthSeconds);
    return {
      title: str(details.title),
      author: str(details.author),
      lengthSeconds: Number.isFinite(seconds) && seconds > 0 ? seconds : 0,
      category: '',
      musicVideoType: str(details.musicVideoType),
    };
  }
  return null;
}

/** The video of an oEmbed answer: its title and channel; the length is not in it. */
export function videoFromOembed(json: unknown): VideoInfo | null {
  const answer = record(json);
  const title = str(answer?.title);
  return title ? { title, author: str(answer?.author_name), lengthSeconds: 0, category: '', musicVideoType: '' } : null;
}

/** The same answer for a video that plays behind a song: its title and shape; no shape is a 16:9 one. */
export function clipFromOembed(json: unknown): { title: string; width: number; height: number } | null {
  const answer = record(json);
  const title = str(answer?.title);
  const [width, height] = [Number(answer?.width), Number(answer?.height)];
  return title ? { title, ...(width > 0 && height > 0 ? { width, height } : { width: 16, height: 9 }) } : null;
}
