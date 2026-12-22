/**
 * LyricsTranslate (lyricstranslate.com), docs/songs.md 14: the artist's page lists its songs, a song page links its
 * translations, a translation page holds original and translation line by line. There is no API and the site's
 * robots.txt disallows search, so only those three page kinds are read, on the learner's request.
 */
import { artistNextPage, artistSongLinks, matchSongTitles, originalPageLink, parseLyricsTranslatePage, translationLinks, type LinePair, type TranslationLink } from '../utils/lyricTranslation';
import { getHtml, SourceError, type SourceOptions } from './lyricSources';

const SITE = 'https://lyricstranslate.com';
const MAX_PAGES = 8;

/** The site answers a burst with 403: its pages are asked for this far apart. */
export const PAGE_GAP_MS = 3000;
let pageGapMs = PAGE_GAP_MS;
let nextPageAt = 0;

/** Changes the wait between pages (tests use 0). */
export function setLyricsTranslateGap(ms: number): void {
  pageGapMs = ms;
  nextPageAt = 0;
}

async function getPage(url: string, options: SourceOptions): Promise<string> {
  const at = Math.max(Date.now(), nextPageAt);
  nextPageAt = at + pageGapMs;
  const wait = at - Date.now();
  if (wait > 0) await new Promise<void>((resolve) => setTimeout(resolve, wait));
  return getHtml(url, options);
}

/** The words of a song page's address, without the artist: its English name even when the link's text is katakana. */
function addressWords(url: string, slug: string): string {
  const last = (url.split('/').pop() ?? '').replace(/-lyrics(?:\.html)?$/i, '');
  const words = last.toLowerCase().startsWith(`${slug}-`) ? last.slice(slug.length + 1) : last;
  return words.replace(/-/g, ' ');
}

export { SourceError as LyricsTranslateError };
export type LyricsTranslateOptions = SourceOptions;

/** The site's artist address part: lower case, accents folded, other characters as hyphens. */
export function artistSlug(artist: string): string {
  return artist
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export interface LyricsTranslateSong {
  title: string;
  url: string;
  japanese: boolean;
  score: number;
}

const artistCache = new Map<string, Promise<{ title: string; url: string }[]>>();

export function listArtistSongs(artist: string, options: LyricsTranslateOptions = {}): Promise<{ title: string; url: string }[]> {
  const slug = artistSlug(artist);
  if (!slug) return Promise.reject(new SourceError('not-found'));
  const cached = artistCache.get(slug);
  if (cached) return cached;
  const load = (async () => {
    const songs: { title: string; url: string }[] = [];
    let url: string | null = `${SITE}/en/${slug}-lyrics.html`;
    const seen = new Set<string>();
    for (let page = 0; url && !seen.has(url) && page < MAX_PAGES; page++) {
      seen.add(url);
      const html: string = await getPage(url, options);
      for (const s of artistSongLinks(html, slug)) if (!songs.some((o) => o.url === s.url)) songs.push(s);
      url = artistNextPage(html);
    }
    if (songs.length === 0) throw new SourceError('not-found');
    return songs;
  })();
  artistCache.set(slug, load);
  load.catch(() => artistCache.delete(slug));
  return load;
}

export function clearLyricsTranslateCache(): void {
  artistCache.clear();
  lastSong = null;
}

/** The artist's songs that could be this one, best first. */
export async function findLyricsTranslateSongs(artist: string, title: string, preferJapanese: boolean, options: LyricsTranslateOptions = {}): Promise<LyricsTranslateSong[]> {
  const songs = await listArtistSongs(artist, options);
  const slug = artistSlug(artist);
  const named = songs.map((s) => ({ ...s, alias: addressWords(s.url, slug) }));
  return matchSongTitles(named, artist, title, preferJapanese)
    .filter((c) => c.score >= 0.5)
    .map((c) => ({ title: c.title, url: c.item.url, japanese: c.japanese, score: c.score }));
}

/** The song page read last: its English versions need its Japanese lines, one after another. */
let lastSong: { url: string; html: string } | null = null;

async function getSongPage(url: string, options: LyricsTranslateOptions): Promise<string> {
  if (lastSong?.url === url) return lastSong.html;
  const html = await getPage(url, options);
  lastSong = { url, html };
  return html;
}

/** The full address of a song page the starter list knows by its path. */
export const songPageUrl = (path: string): string => `${SITE}${path}`;

/** The English translations of a song page, the site's default first. Throws 'no-translation' when it lists none. */
export async function getTranslationLinks(songUrl: string, options: LyricsTranslateOptions = {}): Promise<TranslationLink[]> {
  const links = translationLinks(await getSongPage(songUrl, options));
  if (links.length === 0) throw new SourceError('no-translation');
  return links;
}

export interface LyricsTranslatePage {
  url: string;
  translator: string | null;
  pairs: LinePair[];
}

/** One translation page as pairs, with the Japanese of the song's own page where the site left it out; 'no-translation' when it has none. */
export async function getLyricsTranslatePage(url: string, options: LyricsTranslateOptions = {}): Promise<LyricsTranslatePage> {
  const html = await getPage(url, options);
  const page = parseLyricsTranslatePage(html);
  const { translator } = page;
  let { pairs } = page;
  const song = page.original === 'missing' ? originalPageLink(html) : null;
  if (song) pairs = parseLyricsTranslatePage(html, await getSongPage(song, options)).pairs;
  if (pairs.length === 0) throw new SourceError('no-translation');
  return { url, translator, pairs };
}
