/**
 * Getting a song's line translation (docs/songs.md 14): LyricsTranslate first, Color Coded Lyrics as the fallback, or a
 * pasted page. Each one's pairs are fitted to the song's lines (`alignTranslation`) and kept in `song_translations`.
 * The learner's request starts every fetch; nothing about the learner is sent.
 */
import { alignTranslation, parsePastedTranslation, pairsFromColumns, type Alignment, type AlignSongLine, type LinePair, type PasteShape } from '../utils/lyricTranslation';
import { getSong, type Song } from './db/songs';
import { loadReelSong } from './db/songImport';
import { setSongTranslation, type TranslationSource } from './db/songTranslations';
import { findCclCandidates, getCclPost, type CclOptions } from './ccl';
import { findLyricsTranslateSongs, getLyricsTranslatePage, getTranslationLinks } from './lyricstranslate';
import { SourceError, type SourceErrorCode } from './lyricSources';

export type FetchSource = 'lyricstranslate' | 'ccl';

/** `ref` picks a page: a LyricsTranslate translation page address, or a Color Coded Lyrics post id. */
export interface TranslationChoice {
  source: FetchSource;
  ref?: string | number;
}

export type TranslationResult =
  | { status: 'ok'; source: TranslationSource; matched: number; total: number; url: string | null; title: string | null; shape?: PasteShape }
  | { status: 'no-song' | 'no-match' | Exclude<SourceErrorCode, 'not-found'> };

/** A page is good enough to stop looking when this share of the song's Japanese lines got a translation. */
const GOOD_SHARE = 0.5;

interface Found {
  source: FetchSource;
  url: string | null;
  title: string | null;
  alignment: Alignment;
}

interface Loaded {
  song: Song;
  lines: AlignSongLine[];
  preferJapanese: boolean;
}

async function load(songId: number): Promise<Loaded | null> {
  const song = await getSong(songId);
  const reel = song ? await loadReelSong(songId) : null;
  if (!song || !reel) return null;
  const lines: AlignSongLine[] = reel.lines.map((l) => ({ i: l.i, text: l.text, jp: l.jp, firstIndex: l.firstIndex }));
  const japanese = lines.filter((l) => l.jp).length;
  return { song, lines, preferJapanese: lines.length > 0 && japanese / lines.length >= 0.5 };
}

const share = (f: Found): number => (f.alignment.total === 0 ? 0 : f.alignment.matched / f.alignment.total);

function fit(loaded: Loaded, pairs: readonly LinePair[], source: FetchSource, url: string | null, title: string | null): Found {
  return { source, url, title, alignment: alignTranslation(loaded.lines, pairs) };
}

async function tryLyricsTranslate(loaded: Loaded, ref: string | number | undefined, options: CclOptions): Promise<Found> {
  if (ref !== undefined) {
    const page = await getLyricsTranslatePage(String(ref), options);
    return fit(loaded, page.pairs, 'lyricstranslate', page.url, page.translator ?? 'LyricsTranslate');
  }
  const songs = (await findLyricsTranslateSongs(loaded.song.artist, loaded.song.title, loaded.preferJapanese, options)).slice(0, 2);
  if (songs.length === 0) throw new SourceError('not-found');
  let best: Found | null = null;
  let failure: unknown = new SourceError('not-found');
  for (const song of songs) {
    try {
      const links = await getTranslationLinks(song.url, options);
      const page = await getLyricsTranslatePage(links[0].url, options);
      const found = fit(loaded, page.pairs, 'lyricstranslate', page.url, page.translator ?? 'LyricsTranslate');
      if (!best || found.alignment.matched > best.alignment.matched) best = found;
      if (share(found) >= GOOD_SHARE) break;
    } catch (error) {
      failure = error;
      if (error instanceof SourceError && (error.code === 'offline' || error.code === 'timeout')) throw error;
    }
  }
  if (best) return best;
  throw failure;
}

async function tryCcl(loaded: Loaded, ref: string | number | undefined, options: CclOptions): Promise<Found> {
  const ids =
    ref !== undefined
      ? [Number(ref)]
      : (await findCclCandidates(loaded.song.artist, loaded.song.title, loaded.preferJapanese, options)).slice(0, 3).map((c) => c.id);
  if (ids.length === 0) throw new SourceError('not-found');
  let best: Found | null = null;
  let failure: unknown = new SourceError('not-found');
  for (const id of ids) {
    try {
      const page = await getCclPost(id, options);
      const found = fit(loaded, pairsFromColumns(page.columns), 'ccl', page.link || null, page.title || null);
      if (!best || found.alignment.matched > best.alignment.matched) best = found;
      if (share(found) >= GOOD_SHARE) break;
    } catch (error) {
      failure = error;
      if (error instanceof SourceError && (error.code === 'offline' || error.code === 'timeout')) throw error;
    }
  }
  if (best) return best;
  throw failure;
}

async function store(songId: number, source: TranslationSource, url: string | null, title: string | null, alignment: Alignment): Promise<void> {
  await setSongTranslation({ songId, source, url, title, lines: alignment.byLine, matched: alignment.matched, total: alignment.total });
}

const errorStatus = (error: unknown): Exclude<SourceErrorCode, 'not-found'> | 'no-match' => {
  if (error instanceof SourceError) return error.code === 'not-found' ? 'no-match' : error.code;
  return 'bad-response';
};

/**
 * Finds and stores the translation of a song. Without a `choice` LyricsTranslate is tried first and Color Coded Lyrics
 * when that finds nothing good (the better of the two is kept); a `choice` uses that source only, and its `ref` that
 * one page (another English version, or the other site).
 */
export async function fetchTranslationForSong(songId: number, choice?: TranslationChoice, options: CclOptions = {}): Promise<TranslationResult> {
  const loaded = await load(songId);
  if (!loaded) return { status: 'no-song' };
  const order: FetchSource[] = choice ? [choice.source] : ['lyricstranslate', 'ccl'];
  let best: Found | null = null;
  let failure: unknown = null;
  for (const source of order) {
    try {
      const found = source === 'lyricstranslate' ? await tryLyricsTranslate(loaded, choice?.ref, options) : await tryCcl(loaded, choice?.ref, options);
      if (!best || found.alignment.matched > best.alignment.matched) best = found;
      if (share(found) >= GOOD_SHARE) break;
    } catch (error) {
      failure = error;
      if (error instanceof SourceError && error.code === 'offline') break;
    }
  }
  if (!best || best.alignment.matched === 0) {
    // A source that answered with a page that matches no line is a miss, not "no translation" of the song.
    return { status: best ? 'no-match' : failure ? errorStatus(failure) : 'no-match' };
  }
  await store(songId, best.source, best.url, best.title, best.alignment);
  return { status: 'ok', source: best.source, matched: best.alignment.matched, total: best.alignment.total, url: best.url, title: best.title };
}

/** The pages the learner can pick between for a song: English versions on LyricsTranslate, posts on Color Coded Lyrics. */
export interface TranslationOptions {
  lyricstranslate: { label: string; ref: string }[];
  ccl: { label: string; ref: number }[];
}

export async function listTranslationOptions(songId: number, options: CclOptions = {}): Promise<TranslationOptions> {
  const loaded = await load(songId);
  const result: TranslationOptions = { lyricstranslate: [], ccl: [] };
  if (!loaded) return result;
  try {
    const [song] = await findLyricsTranslateSongs(loaded.song.artist, loaded.song.title, loaded.preferJapanese, options);
    if (song) result.lyricstranslate = (await getTranslationLinks(song.url, options)).map((l) => ({ label: l.label, ref: l.url }));
  } catch {
    // the site does not know the song, or is out of reach: no options from it
  }
  try {
    const candidates = await findCclCandidates(loaded.song.artist, loaded.song.title, loaded.preferJapanese, options);
    result.ccl = candidates.slice(0, 3).map((c) => ({ label: c.title, ref: c.id }));
  } catch {
    // same
  }
  return result;
}

/** A page the learner pasted (any site): the same aligner pairs it to the song's lines. */
export async function pasteTranslationForSong(songId: number, text: string): Promise<TranslationResult> {
  const loaded = await load(songId);
  if (!loaded) return { status: 'no-song' };
  const { pairs, shape } = parsePastedTranslation(text);
  if (pairs.length === 0) return { status: 'no-translation' };
  const alignment = alignTranslation(loaded.lines, pairs);
  if (alignment.matched === 0) return { status: 'no-match' };
  await store(songId, 'paste', null, null, alignment);
  return { status: 'ok', source: 'paste', matched: alignment.matched, total: alignment.total, url: null, title: null, shape };
}
