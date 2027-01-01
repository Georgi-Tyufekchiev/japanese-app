import type { LyricsActions } from '../../lyrics/actions';
import { parseLrc } from '../../lyrics/lrc';
import { fileProblem, parseLyricsFile, searchCorrected } from '../../lyrics/manual';
import { offsetApplies, type MemoryPatch, type SongMemory } from '../../lyrics/memory';
import type { SongStatus } from '../../lyrics/status';
import type { SongInfo } from '../../lyrics/store';
import type { LyricsTiming, ParsedLyrics } from '../../lyrics/types';
import { SubtitleError } from '../../subtitles/types';
import { LrclibUnreachable, UNREACHABLE_NOTE, type LrclibLyrics, type SongQuery } from '../lrclib';

/**
 * One song's lyrics, whatever the site (docs/pc-reader.md 4.6): what is on screen and how good it is, the LRCLIB
 * lookup, and what the learner can change (a corrected search, a file of their own, the timing), remembered per song.
 * The site decides when to ask and what else it has (Apple's own lyrics, a video's captions). No browser API here.
 */
export interface SongDeps {
  show(parsed: ParsedLyrics, song: SongInfo, isCurrent: () => boolean, offsetMs: number): void;
  clear(): void;
  setStatus(status: SongStatus): void;
  lrclib(query: SongQuery, fresh?: boolean): Promise<LrclibLyrics | null>;
  /** What the learner set for this song before. */
  memory: { get(key: string): Promise<SongMemory>; set(key: string, patch: MemoryPatch): void };
  /** The learner's own search and file are available for the song now (null: none is). */
  offerChanges(offer: Required<LyricsActions> | null): void;
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface SongTrack {
  /** The key the learner's choices are kept under, `site:id`. */
  key: string;
  durationMs: number;
  /** The names shown whatever was searched (a music site knows its songs; a video's names are the query's). */
  names?: { title: string; artist: string };
}

interface Names {
  title: string;
  artist: string;
}

export interface Found {
  parsed: ParsedLyrics;
  query: SongQuery;
  id?: number;
}

export type AppleKind = 'syllable-localized' | 'syllable' | 'lines';

/** Lyrics the learner chose (a search they corrected, a file of their own) beat every other source. */
export const MANUAL_RANK = 10;

/**
 * Which lyrics are better: Apple's word timing, with romaji, first; Apple's line timing; LRCLIB's synced lyrics
 * (word-timed ones above line-timed); and lyrics with no times last. A better source replaces a worse one that is
 * already on screen, never the other way round.
 */
export function lyricsRank(source: 'apple' | 'lrclib', timing: LyricsTiming, apple?: AppleKind): number {
  if (timing === 'None') return source === 'apple' ? 1 : 0;
  if (source === 'apple') return timing === 'Word' ? (apple === 'syllable-localized' ? 5 : 4) : 3;
  return timing === 'Word' ? 3 : 2;
}

const problem = (e: unknown) => (e instanceof LrclibUnreachable ? UNREACHABLE_NOTE : fileProblem(e));

export function createSongSession(deps: SongDeps) {
  let track: SongTrack | null = null;
  let rank = -1;
  let remembered: Promise<SongMemory> = Promise.resolve({});
  /** The query (and record) of the LRCLIB lyrics on screen; null for any other lyrics. */
  let shown: { query: SongQuery; id?: number } | null = null;
  /** Counts the changes of what is on screen, so a late answer can see it was overtaken. */
  let showing = 0;

  const offsetOf = async () => (await remembered).offsetMs ?? 0;

  /** Puts lyrics on screen when they are better than what is there. */
  function present(of: SongTrack, parsed: ParsedLyrics, source: 'apple' | 'lrclib' | 'file', better: number, names: Names, offsetMs = 0, from?: { query: SongQuery; id?: number }): boolean {
    if (track !== of || better <= rank || parsed.lines.length === 0) return false;
    rank = better;
    const mine = ++showing;
    shown = source === 'lrclib' && from ? from : null;
    const { title, artist } = of.names ?? names;
    // Still these lyrics: a read of the ones before must not write its lines into them.
    deps.show(parsed, { title, artist, source, ...(shown?.id ? { lrclibId: shown.id } : {}) }, () => track === of && showing === mine, offsetApplies(source) ? offsetMs : 0);
    deps.setStatus({ kind: 'shown' });
    return true;
  }

  /** The first of the readings LRCLIB has lyrics for; what was wrong with them, or with asking, when there is none. */
  async function lookup(of: SongTrack, queries: readonly SongQuery[]): Promise<Found | { error: string; offline?: boolean } | null> {
    let error: string | null = null;
    for (const query of queries) {
      let found: LrclibLyrics | null = null;
      try {
        found = await deps.lrclib(query);
      } catch (e) {
        if (e instanceof LrclibUnreachable) return track === of ? { error: UNREACHABLE_NOTE, offline: true } : null;
        found = null;
      }
      if (track !== of) return null;
      if (!found) continue;
      try {
        const parsed = parseLrc(found.lrc, query.durationMs || undefined);
        if (parsed.lines.length > 0) return { parsed, query, id: found.id };
      } catch (e) {
        error = e instanceof SubtitleError ? e.message : 'These lyrics could not be read.';
      }
    }
    return error ? { error } : null;
  }

  /** Looks a song up and shows what is found; the status says when there is nothing. */
  async function find(of: SongTrack, queries: readonly SongQuery[], offsetMs: number, none: SongStatus): Promise<void> {
    const found = await lookup(of, queries);
    if (track !== of || rank >= MANUAL_RANK) return;
    if (!found || 'error' in found) {
      // Out of reach: "Try again" asks the same once more (nothing was kept).
      const retry = () => {
        if (track !== of) return;
        deps.setStatus({ kind: 'waiting' });
        void find(of, queries, offsetMs, none);
      };
      if (rank < 0) deps.setStatus(found ? { kind: 'error', message: found.error, ...(found.offline ? { retry } : {}) } : none);
      return;
    }
    const { query, parsed, id } = found;
    present(of, parsed, 'lrclib', lyricsRank('lrclib', parsed.timing), query, offsetMs, { query, id });
  }

  /** Hands the panel the learner's own search, file and timing for this song; `guess` fills the search. */
  function offer(of: SongTrack, guess: { artist: string; title: string }): void {
    deps.offerChanges({
      guess,
      search: async (artist, title) => {
        const query: SongQuery = { artist, title, durationMs: of.durationMs };
        let result: Awaited<ReturnType<typeof searchCorrected>>;
        try {
          result = await searchCorrected(query, deps.lrclib);
        } catch (e) {
          return problem(e);
        }
        if (track !== of) return null;
        if (!result || result.parsed.lines.length === 0) return `No synced lyrics for ${title}${artist ? ` · ${artist}` : ''}. Check the spelling.`;
        deps.memory.set(of.key, { fix: { artist, title }, lrc: null });
        rank = -1;
        present(of, result.parsed, 'lrclib', MANUAL_RANK, query, await offsetOf(), { query, id: result.id });
        return null;
      },
      file: async (text) => {
        let parsed: ParsedLyrics;
        try {
          parsed = parseLyricsFile(text, of.durationMs || undefined);
        } catch (e) {
          return fileProblem(e);
        }
        if (track !== of) return null;
        deps.memory.set(of.key, { lrc: text });
        rank = -1;
        present(of, parsed, 'file', MANUAL_RANK, guess, await offsetOf());
        return null;
      },
      offset: (ms) => deps.memory.set(of.key, { offsetMs: ms === 0 ? null : ms }),
      identify: async () => {
        if (track !== of || !shown || shown.id) return 'Nothing to look up again.';
        const { query } = shown;
        const before = showing;
        let result: Awaited<ReturnType<typeof searchCorrected>>;
        try {
          result = await searchCorrected(query, (q) => deps.lrclib(q, true));
        } catch (e) {
          return problem(e);
        }
        // Read now, not at the start: the timing may have been changed since.
        const { offsetMs = 0 } = await deps.memory.get(of.key);
        // Another song, a file, better lyrics or a new search since the click: this answer is for lyrics that are gone.
        if (track !== of || showing !== before) return null;
        if (!result || result.parsed.lines.length === 0) return 'LRCLIB didn’t find these lyrics. Try again later.';
        // A corrected search stays the learner's choice; an automatic one can still give way to a better source.
        const better = rank === MANUAL_RANK ? MANUAL_RANK : lyricsRank('lrclib', result.parsed.timing);
        rank = -1;
        present(of, result.parsed, 'lrclib', better, query, offsetMs, { query, id: result.id });
        return null;
      },
    });
  }

  return {
    /**
     * A different song (null: none): everything of the one before goes. Resolves with what was kept for it. `keep`
     * leaves the screen as it is, for a video whose own subtitle track is already on it.
     */
    open(next: SongTrack | null, keep = false): Promise<SongMemory> {
      track = next;
      if (!keep) deps.clear();
      rank = -1;
      shown = null;
      showing++;
      deps.offerChanges(null);
      remembered = next ? deps.memory.get(next.key) : Promise.resolve({});
      return remembered;
    },
    isOpen: (of: SongTrack) => track === of,
    hasLyrics: () => rank >= 0,
    present,
    find,
    offer,
    /** A file the learner gave this song before; true when it is on screen. */
    useKeptFile(of: SongTrack, mem: SongMemory, names: Names): boolean {
      if (!mem.lrc) return false;
      try {
        return present(of, parseLyricsFile(mem.lrc, of.durationMs || undefined), 'file', MANUAL_RANK, names, mem.offsetMs ?? 0);
      } catch {
        // A stored file that no longer reads is just not used.
        return false;
      }
    },
  };
}
