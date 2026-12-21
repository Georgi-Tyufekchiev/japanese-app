/**
 * Color Coded Lyrics (colorcodedlyrics.com) through its WordPress REST API: the artist's category, its posts, one
 * post's HTML (docs/songs.md 14). Fetched only on the learner's request; the parsing is in utils/lyricTranslation.ts.
 */
import { cleanSongTitle, decodeEntities, matchCclPost, parseCclContent, pairsFromColumns, normaliseForMatch, type CclColumns, type TitleCandidate, type CclPostRef } from '../utils/lyricTranslation';
import { getJson, SourceError, type SourceOptions } from './lyricSources';

const BASE_URL = 'https://colorcodedlyrics.com/wp-json/wp/v2';
const PER_PAGE = 100;
const MAX_PAGES = 12;

export { SourceError as CclError };
export type CclOptions = SourceOptions;

export interface CclCategory {
  id: number;
  name: string;
  count: number;
}

export interface CclPost extends CclPostRef {
  link: string;
}

export interface CclCandidate {
  id: number;
  title: string;
  link: string;
  japanese: boolean;
  score: number;
}

const record = (value: unknown): Record<string, unknown> | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/** The category whose name holds the artist ("TWICE (트와이스/トゥワイス)"); the best name match, else the biggest. */
export function pickArtistCategory(json: unknown, artist: string): CclCategory | null {
  if (!Array.isArray(json)) throw new SourceError('bad-response', 'categories did not return a list');
  const want = normaliseForMatch(artist);
  if (want === '') return null;
  const rank = (c: CclCategory): number => {
    const names = decodeEntities(c.name).split(/[()/／（）]/).map(normaliseForMatch).filter(Boolean);
    if (names.includes(want)) return 2;
    return names.some((n) => n.includes(want) || want.includes(n)) ? 1 : 0;
  };
  const categories = json
    .map((raw): CclCategory | null => {
      const r = record(raw);
      return r && typeof r.id === 'number' && typeof r.name === 'string' ? { id: r.id, name: r.name, count: typeof r.count === 'number' ? r.count : 0 } : null;
    })
    .filter((c): c is CclCategory => c !== null && rank(c) > 0);
  categories.sort((a, b) => rank(b) - rank(a) || b.count - a.count);
  return categories[0] ?? null;
}

export async function findArtistCategory(artist: string, options: CclOptions = {}): Promise<CclCategory> {
  const q = artist.trim();
  if (!q) throw new SourceError('not-found');
  const json = await getJson(`${BASE_URL}/categories?search=${encodeURIComponent(q)}&per_page=20&_fields=id,name,count`, options);
  const category = pickArtistCategory(json, q);
  if (!category) throw new SourceError('not-found');
  return category;
}

export function parsePosts(json: unknown): CclPost[] {
  if (!Array.isArray(json)) throw new SourceError('bad-response', 'posts did not return a list');
  const posts: CclPost[] = [];
  for (const raw of json) {
    const r = record(raw);
    const title = record(r?.title)?.rendered;
    if (r && typeof r.id === 'number' && typeof title === 'string') posts.push({ id: r.id, title, link: typeof r.link === 'string' ? r.link : '' });
  }
  return posts;
}

const postCache = new Map<number, Promise<CclPost[]>>();

/** Every post of a category (all pages), kept in memory for the session. */
export function listArtistPosts(categoryId: number, options: CclOptions = {}): Promise<CclPost[]> {
  const cached = postCache.get(categoryId);
  if (cached) return cached;
  const load = (async () => {
    const all: CclPost[] = [];
    for (let page = 1; page <= MAX_PAGES; page++) {
      let posts: CclPost[];
      try {
        posts = parsePosts(await getJson(`${BASE_URL}/posts?categories=${categoryId}&per_page=${PER_PAGE}&page=${page}&_fields=id,title,link`, options));
      } catch (error) {
        // WordPress answers 400 for a page past the last one.
        if (page > 1 && error instanceof SourceError && error.code === 'bad-response') break;
        throw error;
      }
      all.push(...posts);
      if (posts.length < PER_PAGE) break;
    }
    return all;
  })();
  postCache.set(categoryId, load);
  load.catch(() => postCache.delete(categoryId));
  return load;
}

export function clearCclCache(): void {
  postCache.clear();
}

/**
 * The site's own search over all posts, for a song its artist's category does not hold; only posts headed by the
 * artist ("ARTIST – Song") are kept.
 */
export async function searchArtistPosts(artist: string, title: string, options: CclOptions = {}): Promise<CclPost[]> {
  const song = cleanSongTitle(title, artist).title.replace(/[(（[][^)）\]]*[)）\]]/g, ' ').trim();
  const q = `${artist.trim()} ${song}`.trim();
  const posts = parsePosts(await getJson(`${BASE_URL}/posts?search=${encodeURIComponent(q)}&per_page=20&_fields=id,title,link`, options));
  const want = normaliseForMatch(artist);
  return posts.filter((p) => {
    const head = /^(.*?)\s+[–—-]\s+/.exec(decodeEntities(p.title));
    return want !== '' && head !== null && normaliseForMatch(head[1]).includes(want);
  });
}

/** The posts of the artist that could be this song, best first; empty when none look like it. */
export async function findCclCandidates(artist: string, title: string, preferJapanese: boolean, options: CclOptions = {}): Promise<CclCandidate[]> {
  let category: CclCategory | null = null;
  try {
    category = await findArtistCategory(artist, options);
  } catch (error) {
    if (!(error instanceof SourceError && error.code === 'not-found')) throw error;
  }
  const rank = (posts: CclPost[]) => matchCclPost(posts, artist, title, preferJapanese) as TitleCandidate<CclPost>[];
  let ranked = category ? rank(await listArtistPosts(category.id, options)) : [];
  if (ranked.length === 0) ranked = rank(await searchArtistPosts(artist, title, options));
  if (!category && ranked.length === 0) throw new SourceError('not-found');
  return ranked.map((c) => ({ id: c.item.id, title: c.title, link: c.item.link, japanese: c.japanese, score: c.score }));
}

export interface CclPage {
  link: string;
  title: string;
  columns: CclColumns;
}

function readPost(value: unknown): CclPage {
  const json = record(value);
  const content = record(json?.content)?.rendered;
  if (!json || typeof content !== 'string') throw new SourceError('bad-response', 'the post did not look like a post');
  const { columns } = parseCclContent(content);
  if (pairsFromColumns(columns).length === 0) throw new SourceError('no-translation');
  const title = record(json.title)?.rendered;
  return { link: typeof json.link === 'string' ? json.link : '', title: typeof title === 'string' ? decodeEntities(title) : '', columns };
}

/** One post's columns. Throws 'no-translation' when the page has no Japanese and translation columns to pair. */
export async function getCclPost(id: number, options: CclOptions = {}): Promise<CclPage> {
  return readPost(await getJson(`${BASE_URL}/posts/${encodeURIComponent(String(id))}?_fields=content,link,title`, options));
}

/** The same for the post a page address names (its last path part), in one request. */
export async function getCclPostBySlug(slug: string, options: CclOptions = {}): Promise<CclPage> {
  const json = await getJson(`${BASE_URL}/posts?slug=${encodeURIComponent(slug)}&_fields=content,link,title`, options);
  if (!Array.isArray(json)) throw new SourceError('bad-response', 'posts did not return a list');
  if (json.length === 0) throw new SourceError('not-found');
  return readPost(json[0]);
}
