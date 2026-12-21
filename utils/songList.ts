/**
 * A pasted list of songs (docs/songs.md 14): lines like `TWICE - Fanfare` or `Fanfare`, each optionally followed by a
 * YouTube link. Pure: the parsing and the pick of the best LRCLIB result for a line; the searching is the screen's.
 */
import { hasJapanese } from './songLines';
import { parseYouTubeId } from './youtubeId';

/** What a list entry is matched against (an LRCLIB search result has all of it). */
export interface MatchCandidate {
  title: string;
  artist: string;
  album: string;
  hasSynced: boolean;
  instrumental: boolean;
}

export const DEFAULT_ARTIST = 'TWICE';

export interface ListEntry {
  artist: string;
  title: string;
  videoId: string | null;
}

const LINK = /(?:https?:\/\/|(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/)\S+/i;
/** A list number or bullet at the start of a line: `1.`, `2)`, `-`, `•`. */
const LEADING = /^\s*(?:\d{1,3}\s*[.)]\s+|[-*•]\s+)/;
const DASH = /\s[-–—]\s/;

/**
 * The entries of a pasted list. A line with no artist takes the last artist given above it (TWICE at first); a line that
 * is only a link gives the video to the line above it when that has none.
 */
export function parseSongList(text: string, defaultArtist: string = DEFAULT_ARTIST): ListEntry[] {
  const entries: ListEntry[] = [];
  let artist = defaultArtist;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    let line = raw.trim();
    if (!line) continue;
    let videoId: string | null = null;
    const link = LINK.exec(line);
    if (link) {
      videoId = parseYouTubeId(link[0].replace(/[),.;]+$/, ''));
      line = (line.slice(0, link.index) + line.slice(link.index + link[0].length)).trim();
    }
    line = line.replace(LEADING, '').replace(/[\s,;:–—-]+$/, '').trim();
    if (!line) {
      const last = entries[entries.length - 1];
      if (videoId && last && !last.videoId) last.videoId = videoId;
      continue;
    }
    const split = DASH.exec(line);
    let title = line;
    if (split) {
      const before = line.slice(0, split.index).trim();
      const after = line.slice(split.index + split[0].length).trim();
      if (before && after) {
        artist = before;
        title = after;
      }
    }
    entries.push({ artist, title, videoId });
  }
  return entries;
}

const norm = (text: string): string => text.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, '');

/**
 * The best LRCLIB result for a list entry, or null. The title must hold the entry's title; then a synced result beats an
 * unsynced one, the same artist beats another, and a Japanese-script title or album (the Japanese version) beats a
 * Korean or English one. LRCLIB's own order breaks the ties.
 */
export function pickBestMatch<T extends MatchCandidate>(results: readonly T[], entry: ListEntry): T | null {
  const wantTitle = norm(entry.title);
  const wantArtist = norm(entry.artist);
  if (!wantTitle) return null;
  let best: T | null = null;
  let bestScore = -1;
  for (const result of results) {
    if (result.instrumental) continue;
    if (!norm(result.title).includes(wantTitle)) continue;
    let score = 0;
    if (result.hasSynced) score += 8;
    if (wantArtist && norm(result.artist).includes(wantArtist)) score += 4;
    if (hasJapanese(result.title) || hasJapanese(result.album) || /japan|jp/i.test(`${result.title} ${result.album}`)) score += 2;
    if (norm(result.title) === wantTitle) score += 1;
    if (score > bestScore) {
      best = result;
      bestScore = score;
    }
  }
  return best;
}
