import { mulberry32 } from './reelsFeed';
import { songTitleOnly, videoBand, type Rect } from './reelsView';

/**
 * The clips of the reels (docs/songs.md 11.9): a TWICE or MISAMO song whose video is only its album cover plays over a
 * silent vertical clip of a member instead. The clips are YouTube Shorts, by id (`utils/fancams.ts`); which card
 * gets which one is decided here. Pure.
 */

export type Member = 'nayeon' | 'jeongyeon' | 'momo' | 'sana' | 'jihyo' | 'mina' | 'dahyun' | 'chaeyoung' | 'tzuyu';

/** What a card plays in place of its song's own picture. */
export interface ShownClip {
  id: string;
  /** A video kept on this phone (its uri), one of the learner's own; absent: `id` is a YouTube video. */
  file?: string;
  /** Its shape; absent: a vertical 9:16. */
  size?: { width: number; height: number };
  /** The learner has this own video fill the screen, its sides cut; absent: the whole picture. */
  fill?: true;
  /** The title of its song is printed at the top: it is darkened, for the clip also plays with other songs (`tall`: it stands lower). */
  titled?: true | 'tall';
}

/** A clip of the app's own list. */
export interface FootageClip extends ShownClip {
  /** Who is in it: a member, the three of MISAMO, or the group. */
  who: Member | 'misamo' | 'twice';
  /** The song it was filmed to: that song's lines get it first. */
  song?: string;
}

/** The heading over a member's clips. */
export const clipOwner = (who: FootageClip['who']): string => (who === 'misamo' || who === 'twice' ? who.toUpperCase() : who[0].toUpperCase() + who.slice(1));

/** The learner's favourites come up most: a turn is Sana's, Momo's or Mina's three times as often as another member's. */
const WEIGHT: Record<FootageClip['who'], number> = { sana: 3, momo: 3, mina: 3, misamo: 2, nayeon: 1, jeongyeon: 1, jihyo: 1, dahyun: 1, chaeyoung: 1, tzuyu: 1, twice: 1 };
const MISAMO: ReadonlySet<FootageClip['who']> = new Set(['sana', 'momo', 'mina', 'misamo']);

/** A clip does not come back within this many clips. */
const APART = 12;

const artistOf = (artist: string): string => artist.trim().toLowerCase();
/** Only these two artists have clips. */
export const hasFootage = (song: { artist: string }): boolean => ['twice', 'misamo'].includes(artistOf(song.artist));

export const titleKey = (artist: string, title: string): string => songTitleOnly(artist, title).toLowerCase().replace(/\(.*?\)/g, '').replace(/[^\p{L}\p{N}]/gu, '');

/**
 * One clip per card, in the cards' order; null for a card that has a picture of its own (`null` in `songs`). A clip filmed
 * to the card's song comes first, unless it was just on; else anyone's. The same seed gives the same clips, and a card's
 * clip never changes when cards are added after it. A MISAMO song has only its own three members.
 */
export function assignFootage(songs: readonly ({ artist: string; title: string } | null)[], clips: readonly FootageClip[], seed: number): (FootageClip | null)[] {
  const rand = mulberry32(seed);
  const out: (FootageClip | null)[] = [];
  songs.forEach((song) => {
    const [first, second, third] = [rand(), rand(), rand()];
    if (!song) {
      out.push(null);
      return;
    }
    const allowed = clips.filter((c) => artistOf(song.artist) !== 'misamo' || MISAMO.has(c.who));
    const near = new Set(out.filter((c) => c !== null).slice(-APART).map((c) => c.id));
    const last = new Set([out.findLast((c) => c !== null)?.who]);
    const fresh = allowed.filter((c) => !near.has(c.id));
    const pool = fresh.length > 0 ? fresh : allowed;
    if (pool.length === 0) {
      out.push(null);
      return;
    }
    const key = titleKey(song.artist, song.title);
    const own = pool.filter((c) => c.song && titleKey('', c.song) === key);
    if (own.length > 0) {
      out.push(own[Math.floor(first * own.length)]);
      return;
    }
    // Whose turn first, then which clip: someone with many clips does not come up more for it.
    const everyone = [...new Set(pool.map((c) => c.who))];
    const others = everyone.filter((who) => !last.has(who));
    const turn = others.length > 0 ? others : everyone;
    let left = second * turn.reduce((sum, who) => sum + WEIGHT[who], 0);
    const who = turn.find((w) => (left -= WEIGHT[w]) < 0) ?? turn[turn.length - 1];
    const theirs = pool.filter((c) => c.who === who);
    out.push(theirs[Math.floor(third * theirs.length)]);
  });
  return out;
}

/**
 * The clips the learner put on the cards' songs (`mine`, by card; none: null), in the cards' order. Theirs play in place of
 * anything else, one after another in a seeded order, so none comes twice running while its song has another. A card's clip
 * never changes when cards are added after it.
 */
export function assignOwn(mine: readonly (readonly ShownClip[] | null)[], seed: number): (ShownClip | null)[] {
  const turns = new Map<readonly ShownClip[], number>();
  return mine.map((clips) => {
    if (!clips?.length) return null;
    const turn = turns.get(clips) ?? (seed >>> 0) % clips.length;
    turns.set(clips, turn + 1);
    return clips[turn % clips.length];
  });
}

/** After this many clips that would not play, the cards show the album cover. */
export const MAX_FAILED = 5;

/** The clip a card really shows: the next one that is not broken when its own is (taken down, not allowed in apps). */
export function workingClip(clip: FootageClip | null, clips: readonly FootageClip[], failed: readonly string[]): FootageClip | null {
  if (!clip || failed.length >= MAX_FAILED) return null;
  if (!failed.includes(clip.id)) return clip;
  const at = clips.findIndex((c) => c.id === clip.id);
  const after = [...clips.slice(at + 1), ...clips.slice(0, Math.max(0, at))];
  return after.find((c) => c.who === clip.who && !failed.includes(c.id)) ?? after.find((c) => !failed.includes(c.id)) ?? null;
}

/**
 * The same among the learner's own clips of the song: another of theirs, never one of the app's. A video on the phone needs
 * no YouTube, so it plays on (offline) when the others cannot.
 */
export function workingOwn(clip: ShownClip, mine: readonly ShownClip[], failed: readonly string[]): ShownClip | null {
  const at = mine.findIndex((c) => c.id === clip.id);
  return [clip, ...mine.slice(at + 1), ...mine.slice(0, Math.max(0, at))].find((c) => !failed.includes(c.id) && (c.file !== undefined || failed.length < MAX_FAILED)) ?? null;
}

/** A Short's own vertical first picture (9:16); every clip of the list has one. */
export const clipPosterUrl = (id: string): string => `https://i.ytimg.com/vi/${id}/oardefault.jpg`;

/** The clip starts again this long before its end, so YouTube's end screen never shows. */
export const LOOP_LEAD_MS = 700;

/** Wider than this it is no vertical video, and stands where a music video does. */
const TALL_RATIO = 0.8;
const ratioOf = ({ size }: Pick<ShownClip, 'size'>): number => (size && size.width > 0 && size.height > 0 ? size.width / size.height : 9 / 16);
/** It takes the screen from the top down: a vertical video, or one that fills it. */
export const isTall = (clip: Pick<ShownClip, 'size' | 'fill'>): boolean => clip.fill === true || ratioOf(clip) <= TALL_RATIO;

/**
 * Where a clip stands: its whole picture, never cut and never wider than the screen, unless the learner has it `fill`. A
 * vertical one at the top, as wide as the screen lets its height be; any other where a music video is (`videoBand`), under `top`.
 */
export function clipFrame(screen: { width: number; height: number }, clip: Pick<ShownClip, 'size' | 'fill'> = {}, top = 0, on: 'line' | 'question' = 'line'): Rect {
  if (clip.fill) return { x: 0, y: 0, width: screen.width, height: screen.height };
  const ratio = ratioOf(clip);
  if (!isTall(clip)) return videoBand(screen, top, on, ratio);
  const width = Math.min(screen.width, Math.round(screen.height * ratio));
  return { x: Math.round((screen.width - width) / 2), y: 0, width, height: Math.min(screen.height, Math.round(width / ratio)) };
}
