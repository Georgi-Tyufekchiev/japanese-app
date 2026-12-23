/**
 * The starter list of songs (`assets/songs-starter.json`, docs/songs.md 14): albums with their tracks and the ids that
 * find each song (its LRCLIB id, a video). Only names and ids, never lyrics. Pure: the file is read by
 * `services/songStarter.ts`; this reads whatever JSON it is given and keeps what is usable.
 */

export interface StarterTrack {
  n: number;
  artist: string;
  title: string;
  /** The LRCLIB id; null when LRCLIB has no lyrics for the song. */
  lrclibId: number | null;
  synced: boolean;
  /** When each line of LRCLIB's untimed lyrics is sung (ms), and last the end of the final one, for a song it only times in Latin letters. */
  lineTimes?: readonly number[];
  durationSec: number;
  videoId: string | null;
  videoKind: string | null;
  videoDurationSec: number;
  /** An earlier list's video of the song, which `videoId` replaced (null: it had none); not there when nothing changed. */
  wasVideoId?: string | null;
  /** The song's own page on LyricsTranslate (`/en/…-lyrics`), and how many English translations it listed. */
  ltPath: string | null;
  ltEnglish: number;
  cclPostId: number | null;
  alsoOn: string[];
  note: string;
}

export interface StarterAlbum {
  title: string;
  year: number | null;
  tracks: StarterTrack[];
}

export interface StarterList {
  version: number;
  albums: StarterAlbum[];
}

export const EMPTY_STARTER: StarterList = { version: 1, albums: [] };

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const idOrNull = (value: unknown): number | null => (typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null);

/** A song page's address on LyricsTranslate without the site; anything else is not one. */
const pagePath = (value: unknown): string | null => (/^\/en\/[a-z0-9-]+-lyrics(?:\.html)?$/i.test(str(value)) ? str(value) : null);

function readTrack(raw: unknown, position: number): StarterTrack | null {
  const r = record(raw);
  if (!r) return null;
  const title = str(r.title).trim();
  if (!title) return null;
  return {
    n: num(r.n) || position + 1,
    artist: str(r.artist).trim(),
    title,
    lrclibId: idOrNull(r.lrclibId),
    synced: r.synced === true,
    ...(Array.isArray(r.lineTimes) ? { lineTimes: r.lineTimes.map(num) } : null),
    durationSec: num(r.durationSec),
    videoId: str(r.videoId).trim() || null,
    videoKind: str(r.videoKind).trim() || null,
    videoDurationSec: num(r.videoDurationSec),
    ...('wasVideoId' in r ? { wasVideoId: str(r.wasVideoId).trim() || null } : null),
    ltPath: pagePath(r.ltPath),
    ltEnglish: num(r.ltEnglish),
    cclPostId: idOrNull(r.cclPostId),
    alsoOn: Array.isArray(r.alsoOn) ? r.alsoOn.filter((a): a is string => typeof a === 'string') : [],
    note: str(r.note),
  };
}

/** The starter list from its JSON; anything unusable (a missing file, a wrong shape) gives an empty list. */
export function readStarter(json: unknown): StarterList {
  const root = record(json);
  if (!root || !Array.isArray(root.albums)) return EMPTY_STARTER;
  const albums: StarterAlbum[] = [];
  for (const rawAlbum of root.albums) {
    const a = record(rawAlbum);
    if (!a || !Array.isArray(a.tracks)) continue;
    const title = str(a.title).trim();
    if (!title) continue;
    const tracks = a.tracks.map(readTrack).filter((t): t is StarterTrack => t !== null);
    if (tracks.length > 0) albums.push({ title, year: typeof a.year === 'number' ? a.year : null, tracks });
  }
  return { version: num(root.version) || 1, albums };
}

export type TrackState = 'new' | 'added' | 'no-lyrics';

/** A track the app can add (new), one already added (its LRCLIB id is among the songs), or one with no LRCLIB lyrics. */
export function trackState(track: StarterTrack, addedLrclibIds: ReadonlySet<number>): TrackState {
  if (track.lrclibId === null) return 'no-lyrics';
  return addedLrclibIds.has(track.lrclibId) ? 'added' : 'new';
}

/** How many tracks of the whole list can still be added. */
export function newTrackCount(list: StarterList, addedLrclibIds: ReadonlySet<number>): number {
  let count = 0;
  const seen = new Set<number>();
  for (const album of list.albums) {
    for (const track of album.tracks) {
      if (trackState(track, addedLrclibIds) !== 'new' || track.lrclibId === null || seen.has(track.lrclibId)) continue;
      seen.add(track.lrclibId);
      count += 1;
    }
  }
  return count;
}

/** What `addSongs` takes for one song to add. */
export interface AddItem {
  lrclibId: number;
  artist: string;
  title: string;
  videoId: string | null;
}

/** The tracks to add from the albums the learner ticked: the new ones, a song on two albums once. */
export function itemsFromAlbums(
  albums: readonly StarterAlbum[],
  picked: ReadonlySet<string>,
  addedLrclibIds: ReadonlySet<number>,
): AddItem[] {
  const items: AddItem[] = [];
  const seen = new Set<number>();
  for (const album of albums) {
    if (!picked.has(album.title)) continue;
    for (const track of album.tracks) {
      if (trackState(track, addedLrclibIds) !== 'new' || track.lrclibId === null || seen.has(track.lrclibId)) continue;
      seen.add(track.lrclibId);
      items.push({ lrclibId: track.lrclibId, artist: track.artist, title: track.title, videoId: track.videoId });
    }
  }
  return items;
}

/** LRCLIB tells artists apart with a number: "Twice (25)" is TWICE. A trailing " (NN)" is dropped from an artist name. */
export function cleanArtistName(artist: string): string {
  return artist.trim().replace(/\s*\(\d+\)$/, '').trim();
}

/** What the starter list calls each song, by its LRCLIB id (the first of two entries with one id wins). */
export function starterNames(list: StarterList): Map<number, { artist: string; title: string }> {
  const names = new Map<number, { artist: string; title: string }>();
  for (const album of list.albums) {
    for (const track of album.tracks) {
      if (track.lrclibId === null || names.has(track.lrclibId)) continue;
      names.set(track.lrclibId, { artist: track.artist, title: track.title });
    }
  }
  return names;
}

/**
 * The artist and title a stored song should have: the starter list's when it knows the song (empty fields left as they
 * are), else its artist without LRCLIB's " (NN)". Null when nothing changes.
 */
export function correctedNames(
  row: { artist: string; title: string },
  starter: { artist: string; title: string } | undefined,
): { artist: string; title: string } | null {
  const artist = starter?.artist.trim() || cleanArtistName(row.artist);
  const title = starter?.title.trim() || row.title;
  return artist === row.artist && title === row.title ? null : { artist, title };
}

/** The picture of a song in Reels. */
export interface SongArt {
  /** The YouTube video whose thumbnail is the album cover; null: none is known. */
  coverId: string | null;
  /** There is no moving picture to show: no video at all, or a video that is only the album cover with the sound. */
  still: boolean;
}

const nameKey = (artist: string, title: string): string => `${artist.trim().toLowerCase()}|${title.trim().toLowerCase()}`;

/**
 * What to show for a song: a real video plays full screen; an audio upload (`videoKind` "audio": a still of the album
 * cover) shows that cover; a song without a video takes the cover from an audio upload of its album.
 */
export function songArt(list: StarterList, song: { artist: string; title: string; videoId: string | null }): SongArt {
  const audioOf = (album: StarterAlbum) => album.tracks.find((t) => t.videoKind === 'audio' && t.videoId)?.videoId ?? null;
  if (song.videoId) {
    const audio = list.albums.some((album) => album.tracks.some((t) => t.videoId === song.videoId && t.videoKind === 'audio'));
    return audio ? { coverId: song.videoId, still: true } : { coverId: null, still: false };
  }
  const key = nameKey(song.artist, song.title);
  const album = list.albums.find((a) => a.tracks.some((t) => nameKey(t.artist, t.title) === key));
  return { coverId: album ? audioOf(album) : null, still: true };
}

/** Where a song's translation is known to be: its LyricsTranslate song page and its Color Coded Lyrics post. */
export interface KnownPages {
  ltPath: string | null;
  cclPostId: number | null;
}

/** The pages the starter list knows for a song, by its LRCLIB id, else by its artist and title (another LRCLIB entry of it). */
export function knownPages(list: StarterList, song: { lrclibId: number; artist: string; title: string }): KnownPages {
  const tracks = list.albums.flatMap((a) => a.tracks);
  const key = nameKey(cleanArtistName(song.artist), song.title);
  const track = tracks.find((t) => t.lrclibId === song.lrclibId) ?? tracks.find((t) => nameKey(t.artist, t.title) === key);
  return { ltPath: track?.ltPath ?? null, cclPostId: track?.cclPostId ?? null };
}

const stamp = (ms: number): string => `[${String(Math.floor(ms / 60000)).padStart(2, '0')}:${((ms % 60000) / 1000).toFixed(2).padStart(5, '0')}]`;

/**
 * Untimed lyrics with the starter list's times, as an LRC text; null when the list has none for the song, or the lyrics are
 * not the ones it timed (another number of lines).
 */
export function timedByStarter(list: StarterList, lrclibId: number, plain: string): string | null {
  const times = list.albums.flatMap((a) => a.tracks).find((t) => t.lrclibId === lrclibId)?.lineTimes;
  const lines = plain.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '');
  if (!times || times.length !== lines.length + 1) return null;
  return times.map((ms, n) => `${stamp(ms)}${lines[n] ?? ''}`).join('\n');
}

/** The songs whose video the list changed: `from` null is a song that had none. */
export function videoChanges(list: StarterList): { lrclibId: number | null; from: string | null; to: string }[] {
  return list.albums.flatMap((a) =>
    a.tracks.flatMap((t) => (t.wasVideoId !== undefined && t.videoId ? [{ lrclibId: t.lrclibId, from: t.wasVideoId, to: t.videoId }] : [])),
  );
}

/** Lyrics that stop this long before the song's stated end are timed to a shorter recording than the length says. */
const LONG_TAIL_SEC = 30;
const USUAL_TAIL_SEC = 12;

/**
 * How long the recording is that the song's lyrics are timed to, to compare with the video's length; 0: nothing to compare,
 * the starter list's own video fits. LRCLIB's length is what an uploader's file was, often a music video's with the album's
 * times in it (BDZ: 373 s, the last line at 179 s), so it is not believed when nothing is sung for the last half minute.
 */
export function timedLengthSec(list: StarterList, song: { videoId: string | null; durationSec: number; lines: readonly { tMs: number | null }[] }): number {
  const track = song.videoId ? list.albums.flatMap((a) => a.tracks).find((t) => t.videoId === song.videoId) : undefined;
  if (track && (track.videoKind === 'audio' || Math.abs(track.videoDurationSec - track.durationSec) < 1.5)) return 0;
  const last = Math.max(0, ...song.lines.map((l) => l.tMs ?? 0)) / 1000;
  return last > 0 && song.durationSec - last > LONG_TAIL_SEC ? Math.round(last + USUAL_TAIL_SEC) : song.durationSec;
}
