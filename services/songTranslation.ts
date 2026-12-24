/**
 * Getting a song's line translation (docs/songs.md 14): LyricsTranslate first, Color Coded Lyrics as the fallback, or a
 * pasted page. Each one's pairs are fitted to the song's lines (`alignTranslation`) and kept in `song_translations`.
 * The learner's request starts every fetch; nothing about the learner is sent. A song with no human translation gets
 * Apple's on-device one instead when the phone has it (`source: 'machine'`, marked ✦); a human one found later replaces it.
 * Apple's needs no network, so Reels makes it by itself for a song that has none (`fillMissingEnglish`).
 */
import { alignTranslation, parsePastedTranslation, parseTranslationUrl, pairsFromColumns, type Alignment, type AlignSongLine, type LinePair, type PasteShape } from '../utils/lyricTranslation';
import { knownPages, type KnownPages } from '../utils/songStarter';
import { getSong, type Song } from './db/songs';
import { loadReelSong } from './db/songImport';
import { getSongTranslation, setSongTranslation, type SongTranslation, type TranslationSource } from './db/songTranslations';
import { findCclCandidates, getCclPost, getCclPostBySlug, type CclOptions } from './ccl';
import { findLyricsTranslateSongs, getLyricsTranslatePage, getTranslationLinks, songPageUrl } from './lyricstranslate';
import { SourceError, type SourceErrorCode } from './lyricSources';
import { loadStarter } from './songStarter';
import { machineTranslate, machineTranslationAvailability, machineTranslationModel } from '../modules/kanji-translate/src';

export type FetchSource = 'lyricstranslate' | 'ccl' | 'machine';

/** `ref` picks a page: a LyricsTranslate translation page address, or a Color Coded Lyrics post id. */
export interface TranslationChoice {
  source: FetchSource;
  ref?: string | number;
}

export type TranslationResult =
  | { status: 'ok'; source: TranslationSource; matched: number; total: number; url: string | null; title: string | null; shape?: PasteShape }
  | { status: 'no-song' | 'no-match' | Exclude<SourceErrorCode, 'not-found'> }
  /** A pasted link: not one of the two sites' https pages, a page that is not there, or a Color Coded Lyrics error. */
  | { status: 'bad-link' | 'no-page' | 'site-error' }
  /** No human translation, and Apple's Japanese and English are not on the phone yet (Settings, to download them). */
  | { status: 'machine-not-downloaded' }
  /** Machine translation was asked for and cannot be done here (iOS before 26, or it failed). */
  | { status: 'machine-unavailable' };

/** The statuses of a human lookup that found nothing (so a machine translation may stand in), not a failure to reach the site. */
const NOTHING_FOUND: readonly string[] = ['no-match', 'no-translation'];

/** A page is good enough to stop looking when this share of the song's Japanese lines got a translation. */
const GOOD_SHARE = 0.5;
/** With less than this from the first site the other one is asked too, and the better of the two is kept. */
const NEARLY_ALL = 0.9;
/** Of one song page at most this many English versions are read when the first ones don't fit. */
const MAX_VERSIONS = 3;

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
  /** The starter list's own pages for the song: read first, so a title that is written differently on a site is no miss. */
  known: KnownPages;
}

async function load(songId: number): Promise<Loaded | null> {
  const song = await getSong(songId);
  const reel = song ? await loadReelSong(songId) : null;
  if (!song || !reel) return null;
  const lines: AlignSongLine[] = reel.lines.map((l) => ({ i: l.i, text: l.text, jp: l.jp, firstIndex: l.firstIndex }));
  const japanese = lines.filter((l) => l.jp).length;
  return { song, lines, preferJapanese: lines.length > 0 && japanese / lines.length >= 0.5, known: knownPages(loadStarter(), song) };
}

const share = (f: Found): number => (f.alignment.total === 0 ? 0 : f.alignment.matched / f.alignment.total);

function fit(loaded: Loaded, pairs: readonly LinePair[], source: FetchSource, url: string | null, title: string | null): Found {
  return { source, url, title, alignment: alignTranslation(loaded.lines, pairs) };
}

const isUnreachable = (error: unknown): boolean => error instanceof SourceError && error.code !== 'not-found' && error.code !== 'no-translation';

/**
 * The page that fits the song best, read one after another until one is good enough. A site that is out of reach or
 * turning requests away is not asked for the next one.
 */
async function bestOf<T>(pages: readonly T[], read: (page: T) => Promise<Found>): Promise<Found> {
  let best: Found | null = null;
  let failure: unknown = new SourceError('not-found');
  for (const page of pages) {
    try {
      const found = await read(page);
      if (!best || found.alignment.matched > best.alignment.matched) best = found;
      if (share(found) >= GOOD_SHARE) break;
    } catch (error) {
      failure = error;
      if (isUnreachable(error)) break;
    }
  }
  if (best) return best;
  throw failure;
}

/** The page the starter list knows, and the site's own list of songs only when that one is gone or does not fit. */
async function bestPage<T>(known: T | null, search: () => Promise<T[]>, read: (page: T) => Promise<Found>): Promise<Found> {
  let first: Found | null = null;
  if (known !== null) {
    try {
      first = await read(known);
      if (share(first) >= GOOD_SHARE) return first;
    } catch (error) {
      if (isUnreachable(error)) throw error;
    }
  }
  try {
    const found = await bestOf((await search()).filter((page) => page !== known), read);
    return first && first.alignment.matched >= found.alignment.matched ? first : found;
  } catch (error) {
    if (first) return first;
    throw error;
  }
}

async function tryLyricsTranslate(loaded: Loaded, ref: string | number | undefined, options: CclOptions): Promise<Found> {
  if (ref !== undefined) {
    const page = await getLyricsTranslatePage(String(ref), options);
    return fit(loaded, page.pairs, 'lyricstranslate', page.url, page.translator ?? 'LyricsTranslate');
  }
  const known = loaded.known.ltPath ? songPageUrl(loaded.known.ltPath) : null;
  const search = async (): Promise<string[]> =>
    (await findLyricsTranslateSongs(loaded.song.artist, loaded.song.title, loaded.preferJapanese, options)).slice(0, 2).map((s) => s.url);
  return bestPage(known, search, async (songUrl) => {
    const links = (await getTranslationLinks(songUrl, options)).slice(0, MAX_VERSIONS);
    return bestOf(links, async (link) => {
      const page = await getLyricsTranslatePage(link.url, options);
      return fit(loaded, page.pairs, 'lyricstranslate', page.url, page.translator ?? 'LyricsTranslate');
    });
  });
}

async function tryCcl(loaded: Loaded, ref: string | number | undefined, options: CclOptions): Promise<Found> {
  const read = async (id: number): Promise<Found> => {
    const page = await getCclPost(id, options);
    return fit(loaded, pairsFromColumns(page.columns), 'ccl', page.link || null, page.title || null);
  };
  if (ref !== undefined) return read(Number(ref));
  const search = async (): Promise<number[]> =>
    (await findCclCandidates(loaded.song.artist, loaded.song.title, loaded.preferJapanese, options)).slice(0, 3).map((c) => c.id);
  return bestPage(loaded.known.cclPostId, search, read);
}

async function store(songId: number, source: TranslationSource, url: string | null, title: string | null, alignment: Alignment): Promise<void> {
  await setSongTranslation({ songId, source, url, title, lines: alignment.byLine, matched: alignment.matched, total: alignment.total });
}

const errorStatus = (error: unknown): Exclude<SourceErrorCode, 'not-found'> | 'no-match' => {
  if (error instanceof SourceError) return error.code === 'not-found' ? 'no-match' : error.code;
  return 'bad-response';
};

/** The credit stored with a machine translation. */
export const MACHINE_TITLE = 'Apple Translation';
/** The same, made by Apple Intelligence: the better one, so it takes the place of one that was not. */
export const FLUENT_TITLE = 'Apple Intelligence';

/** The English of the song's distinct Japanese lines (repeats share one), by Apple on the device. */
async function machineAlignment(loaded: Loaded): Promise<Alignment | null> {
  const japanese = loaded.lines.filter((l) => l.jp);
  if (japanese.length === 0) return null;
  const texts = new Map<number, string>();
  for (const line of japanese) if (!texts.has(line.firstIndex)) texts.set(line.firstIndex, line.text);
  const keys = [...texts.keys()];
  const english = await machineTranslate(keys.map((k) => texts.get(k) ?? ''));
  const byKey = new Map<number, string>();
  keys.forEach((k, n) => {
    const text = english[n]?.trim();
    if (text) byKey.set(k, text);
  });
  const byLine = new Map<number, string>();
  for (const line of japanese) {
    const text = byKey.get(line.firstIndex);
    if (text) byLine.set(line.i, text);
  }
  return { byLine, matched: byLine.size, total: japanese.length };
}

/**
 * Apple's on-device translation of the song, stored as `machine`; 'unsupported' when the phone cannot (no iOS 26, or it
 * failed), 'machine-not-downloaded' when Japanese and English are not on the phone yet.
 */
async function tryMachine(loaded: Loaded, songId: number): Promise<TranslationResult | { status: 'unsupported' }> {
  const availability = await machineTranslationAvailability();
  if (availability === 'unsupported') return { status: 'unsupported' };
  if (availability === 'supported') return { status: 'machine-not-downloaded' };
  try {
    const alignment = await machineAlignment(loaded);
    if (!alignment || alignment.matched === 0) return { status: 'unsupported' };
    const title = (await machineTranslationModel()) === 'fluent' ? FLUENT_TITLE : MACHINE_TITLE;
    await store(songId, 'machine', null, title, alignment);
    return { status: 'ok', source: 'machine', matched: alignment.matched, total: alignment.total, url: null, title };
  } catch {
    return { status: 'unsupported' };
  }
}

/**
 * Finds and stores the translation of a song. Without a `choice` LyricsTranslate is tried first and Color Coded Lyrics
 * when that finds nothing good (the better of the two is kept); a `choice` uses that source only, and its `ref` that
 * one page (another English version, or the other site). When both find nothing (not when a site could not be reached)
 * and the song has no translation yet, Apple's on-device one stands in; `{ source: 'machine' }` asks for it directly.
 * A machine translation never replaces a human one, and a human one found later replaces a machine one.
 */
export async function fetchTranslationForSong(songId: number, choice?: TranslationChoice, options: CclOptions = {}): Promise<TranslationResult> {
  const loaded = await load(songId);
  if (!loaded) return { status: 'no-song' };
  if (choice?.source === 'machine') {
    const machine = await tryMachine(loaded, songId);
    return machine.status === 'unsupported' ? { status: 'machine-unavailable' } : machine;
  }
  const order: Exclude<FetchSource, 'machine'>[] = choice ? [choice.source] : ['lyricstranslate', 'ccl'];
  let best: Found | null = null;
  let failure: unknown = null;
  // The first "could not reach" wins over a later "does not know the song", so busy is not shown as not found.
  let unreachable: unknown = null;
  for (const source of order) {
    try {
      const found = source === 'lyricstranslate' ? await tryLyricsTranslate(loaded, choice?.ref, options) : await tryCcl(loaded, choice?.ref, options);
      if (!best || found.alignment.matched > best.alignment.matched) best = found;
      if (share(found) >= NEARLY_ALL) break;
    } catch (error) {
      failure = error;
      if (isUnreachable(error)) unreachable ??= error;
      if (error instanceof SourceError && error.code === 'offline') break;
    }
  }
  if (!best || best.alignment.matched === 0) {
    // A source that answered with a page that matches no line is a miss, not "no translation" of the song.
    const why = unreachable ?? failure;
    const missed: TranslationResult = { status: best ? 'no-match' : why ? errorStatus(why) : 'no-match' };
    if (choice || unreachable || !NOTHING_FOUND.includes(missed.status)) return missed;
    // Both sites knew nothing of the song. Without any translation yet, Apple's stands in. An earlier one stays, but for one by Apple's older
    // models where Apple Intelligence can do it again.
    const earlier = await getSongTranslation(songId, { includeStale: true }).catch(() => null);
    const better = earlier?.source === 'machine' && earlier.title !== FLUENT_TITLE && (await machineTranslationModel()) === 'fluent';
    if (earlier && !better) return missed;
    const machine = await tryMachine(loaded, songId);
    return machine.status === 'unsupported' ? missed : machine;
  }
  await store(songId, best.source, best.url, best.title, best.alignment);
  return { status: 'ok', source: best.source, matched: best.alignment.matched, total: best.alignment.total, url: best.url, title: best.title };
}

/**
 * Apple's on-device English for each of these songs that has no translation at all, one after another; no request leaves
 * the phone. Nothing happens where Apple's Japanese and English are not on the phone. A stored translation is never
 * touched, not even one that is no longer shown. Never throws.
 */
export async function fillMissingEnglish(songIds: readonly number[], hooks: { isCancelled?: () => boolean; onSong?: (made: SongTranslation) => void } = {}): Promise<void> {
  if (songIds.length === 0 || (await machineTranslationAvailability()) !== 'installed') return;
  for (const songId of songIds) {
    if (hooks.isCancelled?.()) return;
    try {
      if (await getSongTranslation(songId, { includeStale: true })) continue;
      const loaded = await load(songId);
      if (!loaded || (await tryMachine(loaded, songId)).status !== 'ok') continue;
      const made = await getSongTranslation(songId);
      if (made) hooks.onSong?.(made);
    } catch {
      // this song stays without; the next one may work
    }
  }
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
    const url = loaded.known.ltPath
      ? songPageUrl(loaded.known.ltPath)
      : (await findLyricsTranslateSongs(loaded.song.artist, loaded.song.title, loaded.preferJapanese, options))[0]?.url;
    if (url) result.lyricstranslate = (await getTranslationLinks(url, options)).map((l) => ({ label: l.label, ref: l.url }));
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

/**
 * The one page whose address the learner pasted: one fetch, the same parser and aligner as Find. Nothing else is looked
 * up and no machine translation stands in.
 */
export async function linkTranslationForSong(songId: number, link: string, options: CclOptions = {}): Promise<TranslationResult> {
  const target = parseTranslationUrl(link);
  if (!target) return { status: 'bad-link' };
  const loaded = await load(songId);
  if (!loaded) return { status: 'no-song' };
  try {
    let found: Found;
    if (target.source === 'lyricstranslate') found = await tryLyricsTranslate(loaded, target.url, options);
    else {
      const page = 'slug' in target ? await getCclPostBySlug(target.slug, options) : await getCclPost(target.postId, options);
      found = fit(loaded, pairsFromColumns(page.columns), 'ccl', page.link || null, page.title || null);
    }
    if (found.alignment.matched === 0) return { status: 'no-match' };
    await store(songId, found.source, found.url, found.title, found.alignment);
    return { status: 'ok', source: found.source, matched: found.alignment.matched, total: found.alignment.total, url: found.url, title: found.title };
  } catch (error) {
    if (error instanceof SourceError && error.code === 'not-found') return { status: 'no-page' };
    const status = errorStatus(error);
    return { status: status === 'bad-response' && target.source === 'ccl' ? 'site-error' : status };
  }
}
