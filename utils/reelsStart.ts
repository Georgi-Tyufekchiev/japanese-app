import { clipSpan, lineSpan, type FeedCard, type FeedLine, type LineCard } from './reelsFeed';
import type { FeedSession } from './reelsSession';
import { offsetAt, type SongOffset } from './songTiming';

/**
 * Where a Reels session starts when it is opened from a saved line (the Lyric of the day, `/reels?songId=N&at=ms`).
 *
 * `at` is the time kept with a saved line (`saveSongWord`, from `savedSpan` in `useClipPlayer`): for a song with a video the
 * start of the line's clip on the VIDEO clock (the line's time minus the lead-in, plus the song's offset); for a song
 * without a video the line's own time on the LYRIC clock. `savedStartMs` makes the same number from the lines.
 */

/** A saved time may be off by this much (the offset is stored in tenths of a second, the lead-in is fixed). */
const SLACK_MS = 500;

/** The time Reels would keep for line `i`: the clip's start on the video clock (`offset` set), else the line's time. */
export function savedStartMs(lines: readonly FeedLine[], i: number, offset: SongOffset | number | null): number | null {
  if (offset !== null) {
    const ms = typeof offset === 'number' ? offset : offsetAt(offset, lines[i]?.tMs ?? 0);
    return clipSpan(lines, i, ms)?.startMs ?? null;
  }
  return lineSpan(lines, i)?.startMs ?? null;
}

/**
 * The line a saved time `at` points to: of the first lines of the song's groups (the lines that have a card), the one
 * whose saved time is the latest at or before `at` (500 ms of slack after it); the earliest of equal ones. null when no
 * line has a time at or before it.
 */
export function startLineAt(lines: readonly FeedLine[], at: number, offset: SongOffset | number | null): FeedLine | null {
  let best: FeedLine | null = null;
  let bestMs = -Infinity;
  lines.forEach((line, n) => {
    const idx = typeof line.i === 'number' ? line.i : n;
    if (!line.jp || (typeof line.firstIndex === 'number' ? line.firstIndex : idx) !== idx) return;
    const ms = savedStartMs(lines, n, offset);
    if (ms === null || ms > at + SLACK_MS) return;
    if (ms > bestMs) {
      best = line;
      bestMs = ms;
    }
  });
  return best;
}

/**
 * The line with the number `index` (`SongLine.i`, from `/reels?songId=N&line=i`), or the first line of its group (the
 * line that has the card). null when the song has no such line or it has no Japanese.
 */
export function startLineByIndex(lines: readonly FeedLine[], index: number): FeedLine | null {
  const at = (i: number): FeedLine | undefined => lines.find((l, n) => {
    const first = typeof l.i === 'number' ? l.i : n;
    return first <= i && i <= (l.until ?? first);
  });
  const line = at(index);
  if (!line) return null;
  const first = typeof line.firstIndex === 'number' ? (at(line.firstIndex) ?? line) : line;
  return first.jp ? first : null;
}

/**
 * The session starting on `line`: its line card moves to the front when the feed already has one, else a new one is put
 * there. The feed keeps going from where it was.
 */
export function startSessionOn(session: FeedSession, slug: string, line: FeedLine): FeedSession {
  const key = `${slug}:${typeof line.firstIndex === 'number' ? line.firstIndex : line.i}`;
  const same = (c: FeedCard): boolean => c.type === 'line' && c.key === key;
  const found = session.cards.find(same);
  const card: LineCard = found?.type === 'line' ? found : { type: 'line', slug, line, key };
  return { ...session, cards: [card, ...session.cards.filter((c) => !same(c))] };
}
