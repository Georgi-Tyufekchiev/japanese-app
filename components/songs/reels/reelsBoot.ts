import { loadListed } from '@/components/songs/LoadState';
import { getReelsCues, getReelsFurigana, getReelsTranslation, getSongSaveTo } from '@/services/db/deviceState';
import { getGrammarSettings } from '@/services/db/grammarSettings';
import { myWordIdsAmong } from '@/services/db/myWords';
import { getLikedLines } from '@/services/db/likedLines';
import { getCustomList } from '@/services/db/queries';
import { getSongHints } from '@/services/db/songHints';
import { loadReelSong, type ReelSong } from '@/services/db/songImport';
import { getGroupSeen, getRecentKeys, getWordQuiz, listSongs, type SaveDestination, type Song } from '@/services/db/songs';
import { getWordCosts, withFittingGlosses } from '@/services/db/songGlosses';
import { getSongTranslation, type SongTranslation } from '@/services/db/songTranslations';
import { getWordKnowledge } from '@/services/db/wordStates';
import { loadShownClips } from '@/services/clipFiles';
import { getHiddenClips } from '@/services/db/songClips';
import { correctStarterNames, loadStarter } from '@/services/songStarter';
import type { ShownClip } from '@/utils/footage';
import { isHumanTranslation } from '@/utils/learningEvidence';
import { parseCues, type CueState } from '@/utils/reelsCues';
import type { FeedSong, LineCard, WordKnowledge } from '@/utils/reelsFeed';
import { songPhrases } from '@/utils/reelsPhrases';
import { startSession, type FeedSession } from '@/utils/reelsSession';
import { startLineAt, startLineByIndex, startSessionOn } from '@/utils/reelsStart';
import { savedLineIndex, songsOfSavedLine } from '@/utils/savedLineReels';
import type { LikedLine } from '@/utils/savedLines';
import { songArt } from '@/utils/songStarter';

import type { TranslationCredit } from './BreakdownSheet';

// What the reels read before the first card shows.

export interface Boot {
  songs: ReelSong[];
  /** The songs as the feed takes them: whole phrases instead of the file's lines. */
  phrases: FeedSong[];
  knowledge: Map<number, WordKnowledge>;
  /** The first-time cues still to come. */
  cues: CueState;
  furigana: boolean;
  session: FeedSession;
  /** In the reels of the liked lines: all their cards, in the order they go round. */
  liked?: readonly LineCard[];
  /** Each song's line translation (by the song's slug); songs without one are left out. */
  translations: ReadonlyMap<string, SongTranslation>;
  /** Each song's PC English by line (by slug), shown only (utils/songEnglish.ts): no question or phrase is made with it. */
  hints: ReadonlyMap<string, Readonly<Record<number, string>>>;
  /** The videos the learner put on songs, by the song's id, and the app's clips they turned off. */
  clips: ReadonlyMap<number, readonly ShownClip[]>;
  hiddenClips: ReadonlySet<string>;
  /** The rail's EN switch as the learner left it. */
  showTranslation: boolean;
  /** The lesson of the learner's course (Lessons): grammar past it is new. */
  lesson: number | null;
  /** Where Save puts a word, and its name (null for the song's list). */
  saveTo: Destination;
}

export interface Destination {
  to: SaveDestination;
  name: string | null;
}

const SONG_LIST: Destination = { to: 'song', name: null };

/** The remembered destination; a list deleted since is the song's list again. */
async function loadDestination(): Promise<Destination> {
  const to = await getSongSaveTo();
  if (to === 'mine') return { to, name: 'My words' };
  if (typeof to !== 'number') return SONG_LIST;
  const list = await getCustomList(to);
  return list ? { to, name: list.name } : SONG_LIST;
}

const SOURCE_LABEL = { lyricstranslate: 'LyricsTranslate', ccl: 'Color Coded Lyrics', paste: 'pasted', machine: 'Apple (machine)' } as const;

/** The credit in the breakdown: "Translation: LyricsTranslate", a link when the page is known. */
export const creditOf = (t: SongTranslation): TranslationCredit => ({ label: `Translation: ${SOURCE_LABEL[t.source]}`, url: t.url });

/** The translations of the songs, one query each; a failure to read one only leaves that song without. */
async function loadTranslations(songs: readonly ReelSong[]): Promise<Map<string, SongTranslation>> {
  const found = await Promise.all(songs.map((s) => getSongTranslation(s.songId).catch(() => null)));
  const map = new Map<string, SongTranslation>();
  songs.forEach((s, n) => {
    const t = found[n];
    if (t && Object.keys(t.lines).length > 0) map.set(s.slug, t);
  });
  return map;
}

/** The songs' PC English, read the same way. */
async function loadHints(songs: readonly ReelSong[]): Promise<Map<string, Readonly<Record<number, string>>>> {
  const found = await Promise.all(songs.map((s) => getSongHints(s.songId).catch(() => null)));
  const map = new Map<string, Readonly<Record<number, string>>>();
  songs.forEach((s, n) => {
    const hints = found[n];
    if (hints) map.set(s.slug, hints.lines);
  });
  return map;
}

export type Loaded =
  | { status: 'loading' }
  | { status: 'failed' }
  /** No songs at all. */
  | { status: 'none' }
  /** The song asked for no longer exists; there are others. */
  | { status: 'gone' }
  /** Nothing to study; `others`: one song was asked for and there are more. */
  | { status: 'noLines'; others: boolean }
  | { status: 'ready'; boot: Boot };

export function wordIdsOf(songs: readonly ReelSong[]): number[] {
  const ids = new Set<number>();
  for (const song of songs) {
    for (const line of song.lines) {
      for (const piece of line.pieces) {
        if (piece.wordId != null) ids.add(piece.wordId);
        for (const option of piece.options ?? []) ids.add(option.wordId);
      }
    }
  }
  return [...ids];
}

const learningIds = (knowledge: ReadonlyMap<number, WordKnowledge>): number[] => [...knowledge].filter(([, k]) => k === 'learning').map(([id]) => id);
/** Reels ask what a word means; catching words by ear is the gap game's (docs/songs.md 13.2). */
export const NO_HEARING: string[] = [];
/** The songs whose clips can play (a video and timed lyrics). */
export const videoSlugs = (songs: readonly ReelSong[]): string[] => songs.filter((s) => s.videoId && s.synced).map((s) => s.slug);

/** Of those, the ones with more to see than the album cover: most of the starter list's videos are album recordings. */
const movingSlugs = (songs: readonly ReelSong[]): string[] => songs.filter((s) => s.videoId && s.synced && !songArt(loadStarter(), s).still).map((s) => s.slug);

const hasOtherSongs = async (songId: number): Promise<boolean> => (await listSongs()).some((s) => s.id !== songId);

/** The line cards of the liked lines that can still be found, in the order given; a line is found as a saved one is. */
function likedCards(liked: readonly LikedLine[], listed: readonly Song[], songs: readonly ReelSong[], phrases: readonly FeedSong[]): { likedKey: string; card: LineCard }[] {
  return liked.flatMap((saved) => {
    for (const { id } of songsOfSavedLine(saved, listed)) {
      const n = songs.findIndex((s) => s.songId === id);
      if (n < 0) continue;
      const song = songs[n];
      const own = phrases[n].lines;
      const offset = song.videoId ? { baseMs: song.offsetMs ?? 0, marks: song.offsetMarks ?? [] } : null;
      const i = savedLineIndex(saved, song.lines, own, offset);
      const line = i === null ? null : startLineByIndex(own, i);
      if (line) return [{ likedKey: saved.key, card: { type: 'line' as const, slug: song.slug, line, key: `${song.slug}:${line.firstIndex ?? line.i}` } }];
    }
    return [];
  });
}

/** The songs (one, or all of them mixed), what the learner knows of their words, and the first cards. Throws when they cannot be read. */
export async function loadBoot(songId: number | undefined, at?: number, line?: number, ofLiked?: { from?: string }): Promise<Loaded> {
  await correctStarterNames();
  let songs: ReelSong[];
  let liked: LikedLine[] = [];
  let listed: Song[] = [];
  if (ofLiked) {
    [liked, listed] = await Promise.all([getLikedLines(), listSongs()]);
    const wanted = new Set(liked.flatMap((l) => songsOfSavedLine(l, listed).map((s) => s.id)));
    songs = await loadListed(listed.filter((s) => wanted.has(s.id)));
    if (songs.length === 0) return { status: 'noLines', others: listed.length > 0 };
  } else if (songId !== undefined) {
    const one = await loadReelSong(songId);
    if (!one) return { status: (await hasOtherSongs(songId)) ? 'gone' : 'none' };
    songs = [one];
  } else {
    songs = await loadListed(await listSongs());
    if (songs.length === 0) return { status: 'none' };
  }
  const [knowledge, furigana, translations, hints, showTranslation, lesson, saveTo, clips, hiddenClips] = await Promise.all([
    getWordKnowledge(wordIdsOf(songs)),
    getReelsFurigana(),
    loadTranslations(songs),
    loadHints(songs),
    getReelsTranslation().catch(() => true),
    getGrammarSettings().then(
      (s) => s.lesson,
      () => null,
    ),
    loadDestination().catch(() => SONG_LIST),
    loadShownClips().catch(() => new Map<number, ShownClip[]>()),
    getHiddenClips().catch(() => new Set<string>()),
  ]);
  const mine = await myWordIdsAmong(learningIds(knowledge));
  // What the earlier sessions remember (docs/songs.md 13.1); a failure to read it never blocks the reels.
  const [lastKeys, groupSeen, wordQuiz, costs, storedCues] = await Promise.all([
    getRecentKeys().catch(() => [] as string[]),
    getGroupSeen().catch(() => new Map<string, number>()),
    getWordQuiz().catch(() => new Map<number, { result: 'right' | 'wrong'; at: number }>()),
    getWordCosts(wordIdsOf(songs)),
    getReelsCues().catch(() => null),
  ]);
  const cues = parseCues(storedCues, mine.size > 0 || wordQuiz.size > 0);
  // Only human translations can guide word meanings or identify a sentence across lines.
  const humanLines = (song: ReelSong) => {
    const translation = translations.get(song.slug);
    return isHumanTranslation(translation) ? translation?.lines : undefined;
  };
  songs = await withFittingGlosses(songs, humanLines);
  const phrases = songs.map((song) => ({ slug: song.slug, lines: songPhrases(song.lines, humanLines(song)) }));
  let session = startSession(phrases, { knowledge, video: videoSlugs(songs), moving: movingSlugs(songs), hearing: NO_HEARING, savedFrom: {}, lastKeys, groupSeen, wordQuiz, reach: { costs, lesson } }, Date.now());
  // Opened from a saved line (the Lyric of the day): start on that line.
  const opened = songId !== undefined && (at !== undefined || line !== undefined) ? songs[0] : undefined;
  const own = phrases[0].lines;
  // The line number first (the saved time needs an offset that may only be known once the video plays), then the time.
  const start = !opened ? null : ((line !== undefined ? startLineByIndex(own, line) : null) ?? (at !== undefined ? startLineAt(own, at, opened.videoId ? { baseMs: opened.offsetMs ?? 0, marks: opened.offsetMarks ?? [] } : null) : null));
  if (opened && start) session = startSessionOn(session, opened.slug, start);
  let round: LineCard[] | undefined;
  if (ofLiked) {
    const found = likedCards(liked, listed, songs, phrases);
    round = found.map((f) => f.card);
    const first = Math.max(0, found.findIndex((f) => f.likedKey === ofLiked.from));
    session = { ...session, cards: round.slice(first) };
  }
  if (session.cards.length === 0) return { status: 'noLines', others: ofLiked ? true : songId !== undefined && (await hasOtherSongs(songId)) };
  return { status: 'ready', boot: { songs, phrases, knowledge, cues, furigana, session, liked: round, translations, hints, showTranslation, lesson, saveTo, clips, hiddenClips } };
}
