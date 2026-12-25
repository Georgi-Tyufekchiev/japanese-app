import { loadListed } from '@/components/songs/LoadState';
import { getReelsCues, getReelsFurigana, getReelsTranslation, getSongSaveTo } from '@/services/db/deviceState';
import { getGrammarSettings } from '@/services/db/grammarSettings';
import { myWordIdsAmong } from '@/services/db/myWords';
import { getCustomList } from '@/services/db/queries';
import { getSongSavedWords } from '@/services/db/savedLines';
import { getSongHints } from '@/services/db/songHints';
import { loadReelSong, type ReelSong } from '@/services/db/songImport';
import { getGroupSeen, getRecentKeys, getWordQuiz, listSongs, songListName, type SaveDestination } from '@/services/db/songs';
import { getWordCosts, withFittingGlosses } from '@/services/db/songGlosses';
import { getSongTranslation, type SongTranslation } from '@/services/db/songTranslations';
import { getWordKnowledge } from '@/services/db/wordStates';
import { correctStarterNames, loadStarter } from '@/services/songStarter';
import { isHumanTranslation } from '@/utils/learningEvidence';
import { parseCues, type CueState } from '@/utils/reelsCues';
import type { FeedSong, WordKnowledge } from '@/utils/reelsFeed';
import { songPhrases } from '@/utils/reelsPhrases';
import { startSession, type FeedSession } from '@/utils/reelsSession';
import { startLineAt, startLineByIndex, startSessionOn } from '@/utils/reelsStart';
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
  /** Which of the learning words are in My words (the Words sheet lists those). */
  mine: Set<number>;
  furigana: boolean;
  /** wordId -> the key of the line an earlier session saved it from (for the Words sheet only). */
  savedLineKeys: Readonly<Record<number, string>>;
  session: FeedSession;
  /** Each song's line translation (by the song's slug); songs without one are left out. */
  translations: ReadonlyMap<string, SongTranslation>;
  /** Each song's PC English by line (by slug), shown only (utils/songEnglish.ts): no question or phrase is made with it. */
  hints: ReadonlyMap<string, Readonly<Record<number, string>>>;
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

/** Where each word was saved from, among these songs' phrases; none when the saved lines cannot be read. */
async function loadSavedLineKeys(songs: readonly ReelSong[], phrases: readonly FeedSong[]): Promise<Record<number, string>> {
  const keys: Record<number, string> = {};
  try {
    const lineKeys = new Map<string, Map<string, string>>();
    songs.forEach((song, n) => {
      const title = songListName(song);
      const byText = lineKeys.get(title) ?? new Map<string, string>();
      for (const line of phrases[n].lines) if (!byText.has(line.text)) byText.set(line.text, `${song.slug}:${line.firstIndex ?? line.i}`);
      lineKeys.set(title, byText);
    });
    for (const saved of await getSongSavedWords([...lineKeys.keys()])) {
      const key = lineKeys.get(saved.sourceTitle)?.get(saved.text);
      if (key) keys[saved.wordId] ??= key;
    }
  } catch {
    return {};
  }
  return keys;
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

export const learningIds = (knowledge: ReadonlyMap<number, WordKnowledge>): number[] => [...knowledge].filter(([, k]) => k === 'learning').map(([id]) => id);
/** Reels ask what a word means; catching words by ear is the gap game's (docs/songs.md 13.2). */
export const NO_HEARING: string[] = [];
/** The songs whose clips can play (a video and timed lyrics). */
export const videoSlugs = (songs: readonly ReelSong[]): string[] => songs.filter((s) => s.videoId && s.synced).map((s) => s.slug);

/** Of those, the ones with more to see than the album cover: most of the starter list's videos are album recordings. */
const movingSlugs = (songs: readonly ReelSong[]): string[] => songs.filter((s) => s.videoId && s.synced && !songArt(loadStarter(), s).still).map((s) => s.slug);

const hasOtherSongs = async (songId: number): Promise<boolean> => (await listSongs()).some((s) => s.id !== songId);

/** The songs (one, or all of them mixed), what the learner knows of their words, and the first cards. Throws when they cannot be read. */
export async function loadBoot(songId: number | undefined, at?: number, line?: number): Promise<Loaded> {
  await correctStarterNames();
  let songs: ReelSong[];
  if (songId !== undefined) {
    const one = await loadReelSong(songId);
    if (!one) return { status: (await hasOtherSongs(songId)) ? 'gone' : 'none' };
    songs = [one];
  } else {
    songs = await loadListed(await listSongs());
    if (songs.length === 0) return { status: 'none' };
  }
  const [knowledge, furigana, translations, hints, showTranslation, lesson, saveTo] = await Promise.all([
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
  if (session.cards.length === 0) return { status: 'noLines', others: songId !== undefined && (await hasOtherSongs(songId)) };
  const savedLineKeys = await loadSavedLineKeys(songs, phrases);
  return { status: 'ready', boot: { songs, phrases, knowledge, cues, mine, furigana, savedLineKeys, session, translations, hints, showTranslation, lesson, saveTo } };
}
