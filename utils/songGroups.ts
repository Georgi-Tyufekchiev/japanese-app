import { songTitleOnly } from './reelsView';
import type { StarterList } from './songStarter';

/**
 * The learner's songs by album, for the lists of the Songs tab (docs/songs.md 15). The albums are the starter list's
 * (`assets/songs-starter.json`); a song that is on none of them goes under its artist. Pure.
 */

export interface GroupableSong {
  /** Not every list has it: the names find the album too. */
  lrclibId?: number;
  artist: string;
  title: string;
  videoId: string | null;
}

export interface GroupedSong<T> {
  song: T;
  /** Its number on the album; null: not on a known album. */
  n: number | null;
}

export interface SongGroup<T> {
  key: string;
  /** The album, else the artist, else "Other songs". */
  title: string;
  /** The album's artist; null under an artist's own name. */
  artist: string | null;
  year: number | null;
  /** The video whose thumbnail stands for the group. */
  coverId: string | null;
  songs: GroupedSong<T>[];
}

const fold = (text: string): string => text.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").trim();
const nameKey = (artist: string, title: string): string => `${fold(artist)}|${fold(songTitleOnly(artist, title))}`;

/** The song, its artist or its album has every word of the search in it. */
function matches(words: readonly string[], song: GroupableSong, album: string): boolean {
  const text = fold(`${song.title} ${song.artist} ${album}`);
  return words.every((word) => text.includes(word));
}

/**
 * Artists in alphabetical order; under each its albums, the newest first, then the songs of no known album. An album keeps
 * its own order. A song on two albums stands on the first. `query` keeps the songs it finds.
 */
export function groupSongs<T extends GroupableSong>(songs: readonly T[], list: StarterList, query = ''): SongGroup<T>[] {
  const places = new Map<number | string, { album: number; n: number }>();
  list.albums.forEach((album, at) => {
    for (const track of album.tracks) {
      const place = { album: at, n: track.n };
      if (track.lrclibId !== null && !places.has(track.lrclibId)) places.set(track.lrclibId, place);
      const name = nameKey(track.artist, track.title);
      if (!places.has(name)) places.set(name, place);
    }
  });
  const words = fold(query).split(/\s+/).filter(Boolean);
  const groups = new Map<string, SongGroup<T> & { by: string }>();
  for (const song of songs) {
    const place = (song.lrclibId === undefined ? undefined : places.get(song.lrclibId)) ?? places.get(nameKey(song.artist, song.title));
    const album = place ? list.albums[place.album] : null;
    if (!matches(words, song, album?.title ?? '')) continue;
    const by = album ? album.tracks[0].artist : song.artist.trim();
    const key = album ? `album:${by}:${album.title}` : `artist:${fold(by)}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        by,
        title: album?.title ?? (by || 'Other songs'),
        artist: album ? by : null,
        year: album?.year ?? null,
        coverId: album?.tracks.find((t) => t.videoKind === 'audio' && t.videoId)?.videoId ?? null,
        songs: [],
      };
      groups.set(key, group);
    }
    group.coverId ??= song.videoId;
    group.songs.push({ song, n: place?.n ?? null });
  }
  const last = '\uffff';
  return [...groups.values()]
    .sort((a, b) => fold(a.by || last).localeCompare(fold(b.by || last)) || (b.year ?? (b.artist ? 0 : -1)) - (a.year ?? (a.artist ? 0 : -1)))
    .map(({ by: _by, ...group }) => ({ ...group, songs: group.artist ? [...group.songs].sort((a, b) => (a.n ?? 0) - (b.n ?? 0)) : group.songs }));
}
