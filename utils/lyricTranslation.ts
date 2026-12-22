/**
 * Line translations for songs (docs/songs.md 14): turns the text of a translation page into pairs of one Japanese line
 * and its English line, then fits those pairs to a song's own lines. Pure string work (no DOM, no React): the pages are
 * read with a small tag tokenizer, so this runs under Jest and on the phone alike. Three kinds of page are understood:
 * Color Coded Lyrics (a table, or block columns), LyricsTranslate (`ll-<stanza>-<line>` divs) and pasted text.
 */

export interface LinePair {
  jp: string;
  en: string;
}

/** Stanzas of lines, per column of a Color Coded Lyrics page. */
export interface CclColumns {
  romanization?: string[][];
  japanese?: string[][];
  translation?: string[][];
}

// ---------------------------------------------------------------------------------------------------------------------
// Text helpers

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  hellip: '…',
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  middot: '·',
  bull: '•',
  times: '×',
  laquo: '«',
  raquo: '»',
  eacute: 'é',
  egrave: 'è',
  aacute: 'á',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  ntilde: 'ñ',
  uuml: 'ü',
  ouml: 'ö',
  auml: 'ä',
  deg: '°',
  hearts: '♥',
};

/** Decodes the HTML entities a WordPress or Drupal page holds (named, decimal and hex). */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return whole;
      try {
        return String.fromCodePoint(code);
      } catch {
        return whole;
      }
    }
    return NAMED_ENTITIES[body] ?? NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

const BLOCK_TAGS = /<\/?(?:p|div|tr|td|th|li|ul|ol|h[1-6]|table|tbody|thead|hr|section|article|blockquote)\b[^>]*>/gi;

const cleanLine = (line: string): string => line.replace(/[ \t\u00a0\u3000]+/g, ' ').trim();

/** A fragment of HTML as plain text: `<br>` is a line break, block tags are blank lines, other tags go. */
function fragmentToText(fragment: string): string {
  const html = fragment
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|figure|noscript)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(BLOCK_TAGS, '\n\n')
    .replace(/<[^>]*>/g, '');
  return decodeEntities(html);
}

/** The text of an inline fragment on one line (a heading, a link's text). */
export function inlineText(fragment: string): string {
  return cleanLine(fragmentToText(fragment).replace(/\n+/g, ' '));
}

/** Stanzas of lines from an HTML fragment: `<br>` splits lines; a blank line, a `<p>` or a block tag starts a stanza. */
function fragmentToStanzas(fragment: string): string[][] {
  const stanzas: string[][] = [];
  let current: string[] = [];
  for (const raw of fragmentToText(fragment).split('\n')) {
    const line = cleanLine(raw);
    if (line === '') {
      if (current.length > 0) stanzas.push(current);
      current = [];
    } else {
      current.push(line);
    }
  }
  if (current.length > 0) stanzas.push(current);
  return stanzas;
}

const JAPANESE = /[\u3041-\u3096\u30A1-\u30FA\u3400-\u4DBF\u4E00-\u9FFF]/;
const hasJapaneseText = (text: string): boolean => JAPANESE.test(text);

// ---------------------------------------------------------------------------------------------------------------------
// A tiny tag scanner: the elements we need are found by tag and class, with nesting counted

interface TagToken {
  index: number;
  end: number;
  closing: boolean;
  classes: string[];
}

function scanTags(html: string, name: string): TagToken[] {
  const re = new RegExp(`<(/?)${name}\\b([^>]*)>`, 'gi');
  const tokens: TagToken[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const cls = /\bclass\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[2]);
    tokens.push({
      index: m.index,
      end: m.index + m[0].length,
      closing: m[1] === '/',
      classes: cls ? (cls[1] ?? cls[2] ?? '').split(/\s+/).filter(Boolean) : [],
    });
  }
  return tokens;
}

/** The inner HTML of every `<name>` whose tag passes `test`, nesting counted (a match's inside may hold more matches). */
function elementsWhere(html: string, name: string, test: (classes: string[]) => boolean): string[] {
  const tokens = scanTags(html, name);
  const found: string[] = [];
  for (let a = 0; a < tokens.length; a++) {
    const open = tokens[a];
    if (open.closing || !test(open.classes)) continue;
    let depth = 1;
    for (let b = a + 1; b < tokens.length; b++) {
      depth += tokens[b].closing ? -1 : 1;
      if (depth === 0) {
        found.push(html.slice(open.end, tokens[b].index));
        break;
      }
    }
  }
  return found;
}

// ---------------------------------------------------------------------------------------------------------------------
// Color Coded Lyrics

type ColumnKey = 'romanization' | 'japanese' | 'translation';

function columnKey(text: string): ColumnKey | null {
  const t = text.toLowerCase().replace(/[:：]/g, '').replace(/\s+/g, ' ').trim();
  if (/^(romani[sz]ation|romaji)$/.test(t)) return 'romanization';
  if (/^(japanese|japanese lyrics|kanji)$/.test(t)) return 'japanese';
  if (/^((english )?translation|english)$/.test(t)) return 'translation';
  return null;
}

const columnCount = (columns: CclColumns): number => Object.values(columns).filter((v) => v && v.length > 0).length;

/** Newer pages: `wp-block-column`s, each opening with a heading paragraph that names the column. */
function parseBlockColumns(html: string): CclColumns {
  const columns: CclColumns = {};
  for (const inner of elementsWhere(html, 'div', (classes) => classes.includes('wp-block-column'))) {
    const heading = /<(p|h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/i.exec(inner);
    if (!heading) continue;
    const key = columnKey(inlineText(heading[2]));
    if (!key || columns[key]) continue;
    columns[key] = fragmentToStanzas(inner.slice(heading.index + heading[0].length));
  }
  return columns;
}

/** Older pages: a table whose header cells name the columns, the lyrics in the cells of the rows below. */
function parseTableColumns(html: string): CclColumns {
  let best: CclColumns = {};
  const tables = html.match(/<table\b[\s\S]*?<\/table>/gi) ?? [];
  for (const table of tables) {
    const columns: CclColumns = {};
    let keys: (ColumnKey | null)[] | null = null;
    for (const row of table.match(/<tr\b[\s\S]*?<\/tr>/gi) ?? []) {
      const cells = [...row.matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)];
      if (!keys) {
        const heads = cells.filter((c) => c[1].toLowerCase() === 'th').map((c) => columnKey(inlineText(c[2])));
        if (heads.filter(Boolean).length >= 2) keys = heads;
        continue;
      }
      const data = cells.filter((c) => c[1].toLowerCase() === 'td');
      if (data.length < keys.length) continue;
      // Extra cells (credits, artwork) come first; the lyrics are the last cells, one per header.
      const lyrics = data.slice(data.length - keys.length);
      keys.forEach((key, n) => {
        if (!key) return;
        columns[key] = [...(columns[key] ?? []), ...fragmentToStanzas(lyrics[n][2])];
      });
    }
    if (columnCount(columns) > columnCount(best)) best = columns;
  }
  return best;
}

/** The romanization / Japanese / translation columns of a Color Coded Lyrics post, whichever layout it has. */
export function parseCclContent(html: string): { columns: CclColumns } {
  const blocks = parseBlockColumns(html);
  if (columnCount(blocks) >= 2) return { columns: blocks };
  const table = parseTableColumns(html);
  return { columns: columnCount(table) > columnCount(blocks) ? table : blocks };
}

const countLines = (stanzas: readonly (readonly string[])[]): number => stanzas.reduce((sum, s) => sum + s.length, 0);

/**
 * Pairs two columns of stanzas, stanza by stanza and line by line; where a stanza's line counts differ, lines are
 * paired by place up to the shorter and the rest are dropped (`dropped`). When the stanza counts differ but the
 * columns hold the same number of lines, the lines are paired straight through instead.
 */
export function pairStanzas(
  jp: readonly (readonly string[])[],
  en: readonly (readonly string[])[],
): { pairs: LinePair[]; dropped: number } {
  const pairs: LinePair[] = [];
  let dropped = 0;
  if (jp.length !== en.length && countLines(jp) === countLines(en)) {
    const a = jp.flat();
    const b = en.flat();
    a.forEach((line, n) => pairs.push({ jp: line, en: b[n] }));
    return { pairs, dropped };
  }
  const stanzas = Math.min(jp.length, en.length);
  for (let s = 0; s < stanzas; s++) {
    const shorter = Math.min(jp[s].length, en[s].length);
    for (let n = 0; n < shorter; n++) pairs.push({ jp: jp[s][n], en: en[s][n] });
    dropped += Math.max(jp[s].length, en[s].length) - shorter;
  }
  return { pairs, dropped };
}

/**
 * The Japanese column paired with the translation column; empty when either is missing. Places inside a stanza whose
 * line counts differ are a guess, so such a stanza gives nothing; when the stanza counts differ too, stanzas after the
 * first such one may be shifted and give nothing either (equal line totals pair straight through, `pairStanzas`).
 */
export function pairsFromColumns(columns: CclColumns): LinePair[] {
  const { japanese: jp, translation: en } = columns;
  if (!jp || !en) return [];
  let sureJp = jp;
  let sureEn = en;
  if (jp.length === en.length || countLines(jp) !== countLines(en)) {
    const stanzas = Math.min(jp.length, en.length);
    const keep: number[] = [];
    for (let s = 0; s < stanzas; s++) {
      if (jp[s].length === en[s].length) keep.push(s);
      else if (jp.length !== en.length) break;
    }
    sureJp = keep.map((s) => jp[s]);
    sureEn = keep.map((s) => en[s]);
  }
  return pairStanzas(sureJp, sureEn).pairs.filter((p) => p.jp !== '' && p.en !== '');
}

// ---------------------------------------------------------------------------------------------------------------------
// LyricsTranslate

/** The texts of a LyricsTranslate page's lines, `<div class="ll-<stanza>-<line> …">`, by key and in page order. */
function keyedLines(html: string): Map<string, string[]> {
  const tokens = scanTags(html, 'div');
  const lines = new Map<string, string[]>();
  for (let a = 0; a < tokens.length; a++) {
    const open = tokens[a];
    if (open.closing) continue;
    const key = open.classes.find((c) => /^ll-\d+-\d+$/.test(c));
    if (!key) continue;
    let depth = 1;
    let inner = '';
    for (let b = a + 1; b < tokens.length; b++) {
      depth += tokens[b].closing ? -1 : 1;
      if (depth === 0) {
        inner = html.slice(open.end, tokens[b].index);
        break;
      }
    }
    const text = inlineText(inner);
    const list = lines.get(key);
    if (list) list.push(text);
    else lines.set(key, [text]);
  }
  return lines;
}

/** One text per line, as stanzas. */
function keyedStanzas(lines: ReadonlyMap<string, readonly string[]>): string[][] {
  const stanzas = new Map<string, string[]>();
  for (const [key, texts] of lines) {
    const stanza = key.split('-')[1];
    const list = stanzas.get(stanza);
    if (list) list.push(texts[0]);
    else stanzas.set(stanza, [texts[0]]);
  }
  return [...stanzas.values()];
}

/**
 * A LyricsTranslate translation page as pairs. A page with both texts holds each line key twice, the original first. Since
 * late 2026 the site leaves the original out of the page (`original: 'missing'`): then the song's own page (`songHtml`),
 * whose lines have the same keys, gives the Japanese, stanza by stanza (`pairsFromColumns`).
 */
export function parseLyricsTranslatePage(html: string, songHtml?: string): { pairs: LinePair[]; translator: string | null; original: 'here' | 'missing' } {
  const lines = keyedLines(html);
  const translator = lyricsTranslateTranslator(html);
  const both = [...lines.values()].some((texts) => texts.length > 1);
  if (!both && lines.size > 0) {
    const pairs = songHtml === undefined ? [] : pairsFromColumns({ japanese: keyedStanzas(keyedLines(songHtml)), translation: keyedStanzas(lines) });
    return { pairs, translator, original: 'missing' };
  }
  const pairs: LinePair[] = [];
  for (const [jp, en] of lines.values()) if (jp && en) pairs.push({ jp, en });
  return { pairs, translator, original: 'here' };
}

/** The song page a translation page belongs to: its first link to a song of the artist whose page it links before that. */
export function originalPageLink(translationPageHtml: string): string | null {
  let artist: string | null = null;
  for (const { href } of anchors(translationPageHtml)) {
    const name = /^(?:https?:\/\/(?:www\.)?lyricstranslate\.com)?\/en\/([^/?#]+)-lyrics(?:\.html)?$/i.exec(href)?.[1];
    if (!name) continue;
    if (artist === null) artist = name;
    else if (name.startsWith(`${artist}-`)) return absolute(href);
  }
  return null;
}

/** The translator's name when the page names one ("Translated by …"); null otherwise. */
function lyricsTranslateTranslator(html: string): string | null {
  const text = decodeEntities(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ');
  const m = /(?:translated|translation|submitted)\s+by\s*:?\s*([^\s|·•<>][^|·•<>]{1,38}?)(?=\s{2,}|\s+(?:on|at|in|from|to|Added|Thanks|Request|Lyrics|Original|Translations?)\b|\s*[|·•]|$)/i.exec(text);
  const name = m ? cleanLine(m[1]) : '';
  return name && name.length >= 2 && name.length <= 40 ? name : null;
}

const SITE = 'https://lyricstranslate.com';
const absolute = (href: string): string => (/^https?:\/\//i.test(href) ? href : `${SITE}${href.startsWith('/') ? '' : '/'}${href}`);

interface Anchor {
  href: string;
  text: string;
}

function anchors(html: string): Anchor[] {
  const found: Anchor[] = [];
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[1]);
    if (!href) continue;
    found.push({ href: decodeEntities(href[1] ?? href[2] ?? ''), text: inlineText(m[2]) });
  }
  return found;
}

export interface TranslationLink {
  /** Absolute address of the translation page. */
  url: string;
  /** "English", "English #2" ... */
  label: string;
}

const HTML_PAGE = /\.html(?:-\d+)?(?:[?#]|$)/i;
/** Newer song pages have no ".html": `/en/<two-words-or-more>`, and not an original's "-lyrics" address. */
const BARE_PAGE = /^(?:https?:\/\/(?:www\.)?lyricstranslate\.com)?\/en\/(?![^/?#]*-lyrics(?:[?#]|$))[^/?#.]+-[^/?#.]+(?:[?#]|$)/i;

/**
 * The English translations a LyricsTranslate song page lists: links whose text is "English", and the "#2", "#3" links
 * that follow it. The first one is the site's own default. Addresses without ".html" come after those with it: a newer
 * song's page may hold an older ".html" link of another song too, so whoever reads them checks that a page fits.
 */
export function translationLinks(songPageHtml: string): TranslationLink[] {
  const found = anchors(songPageHtml);
  const html = englishLinks(found.filter((a) => HTML_PAGE.test(a.href)));
  return [...html, ...englishLinks(found.filter((a) => !HTML_PAGE.test(a.href) && BARE_PAGE.test(a.href)))];
}

function englishLinks(found: readonly Anchor[]): TranslationLink[] {
  const links: TranslationLink[] = [];
  let language = '';
  for (const a of found) {
    if (/^#\d+$/.test(a.text)) {
      if (language === 'english') {
        links.push({ url: absolute(a.href), label: `English ${a.text}` });
      }
      continue;
    }
    language = a.text.toLowerCase();
    if (language === 'english') {
      links.push({ url: absolute(a.href), label: 'English' });
    }
  }
  const unique: TranslationLink[] = [];
  for (const link of links) if (!unique.some((u) => u.url === link.url)) unique.push(link);
  return unique;
}

export interface ArtistSongLink {
  title: string;
  url: string;
}

/** The songs an artist page lists (`/en/<artist>-<song>-lyrics`, with or without ".html"); `artistSlug` narrows them. */
export function artistSongLinks(artistPageHtml: string, artistSlug?: string): ArtistSongLink[] {
  const songs: ArtistSongLink[] = [];
  for (const a of anchors(artistPageHtml)) {
    const path = a.href.replace(/^https?:\/\/[^/]+/i, '');
    const m = /^\/en\/([^/?#]+)-lyrics(?:\.html)?$/i.exec(path);
    if (!m || !a.text) continue;
    if (artistSlug && !m[1].toLowerCase().startsWith(`${artistSlug.toLowerCase()}-`)) continue;
    const url = absolute(path);
    if (!songs.some((s) => s.url === url)) songs.push({ title: a.text, url });
  }
  return songs;
}

/** The artist page's "next page" link, or null on the last page. */
export function artistNextPage(artistPageHtml: string): string | null {
  const rel = /<(?:a|link)\b[^>]*\brel\s*=\s*["'][^"']*\bnext\b[^"']*["'][^>]*>/i.exec(artistPageHtml);
  if (rel) {
    const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(rel[0]);
    if (href) return absolute(decodeEntities(href[1] ?? href[2] ?? ''));
  }
  const pager = anchors(artistPageHtml).find((a) => /^(next|next\s*[›»>]|[›»]|next page)$/i.test(a.text) && /[?&]page=\d+/.test(a.href));
  return pager ? absolute(pager.href) : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// A pasted link

export type TranslationUrl =
  | { source: 'lyricstranslate'; url: string }
  /** A Color Coded Lyrics page is read through the REST API: by its `?p=` number, else by the last part of its path. */
  | { source: 'ccl'; postId: number }
  | { source: 'ccl'; slug: string };

/**
 * A page address the learner pasted: https, and exactly one of the two sites' hosts (with or without "www."); null for
 * anything else. Read with a pattern, not `URL`, which React Native only half has.
 */
export function parseTranslationUrl(input: string): TranslationUrl | null {
  const m = /^https:\/\/([^/?#\s]+)(\/[^?#\s]*)?(\?[^#\s]*)?(?:#\S*)?$/i.exec(input.trim());
  if (!m) return null;
  const host = m[1].toLowerCase().replace(/^www\./, '');
  const path = m[2] ?? '/';
  if (host === 'lyricstranslate.com') return path.length > 1 ? { source: 'lyricstranslate', url: `https://lyricstranslate.com${path}` } : null;
  if (host !== 'colorcodedlyrics.com') return null;
  const id = /[?&]p=(\d+)(?:&|$)/.exec(m[3] ?? '');
  if (id) return { source: 'ccl', postId: Number(id[1]) };
  const slug = path.split('/').filter(Boolean).pop();
  return slug && !/^(?:wp-json|category|tag|\d+)$/i.test(slug) ? { source: 'ccl', slug } : null;
}

// ---------------------------------------------------------------------------------------------------------------------
// Pasted text

const ROMAJI_WORD = /^(?:(?:kk|ss|tt|pp)?(?:(?:ky|gy|ny|hy|by|py|my|ry|sh|ch|ts|dz|[kgsztdnhbpmrwyfj])?[aiueoāīūēō]+)|n)+$/;
/** Short words that are both English and romaji; they decide nothing. */
const AMBIGUOUS = new Set(['a', 'i', 'no', 'to', 'me', 'so', 'he', 'we', 'be', 'do', 'go', 'ha', 'ya', 'ni', 'na', 'yo', 'ne', 'ka', 'ma', 'mo', 'oh', 'ah', 'o', 'e', 'u', 'hi', 'ho']);
const ENGLISH_ONLY = new Set(['the', 'and', 'you', 'is', 'are', 'my', 'in', 'of', 'it', 'that', 'this', 'with', 'for', 'your', 'her', 'his', 'she', 'they', 'will', 'can', 'on', 'at', 'as', 'an', 'if', 'by', 'up', 'us', 'am', 'or', 'not', 'but', 'all', 'now', 'when', 'what', 'just', 'like', 'love', 'one', 'let', 'got', 'yes', 'baby']);

/** Does this Latin-script line look like romanised Japanese rather than English? */
export function looksLikeRomaji(line: string): boolean {
  const words = line.toLowerCase().normalize('NFC').split(/[^a-zāīūēō'’-]+/).filter(Boolean);
  let romaji = 0;
  let decisive = 0;
  for (const word of words) {
    if (AMBIGUOUS.has(word)) continue;
    decisive += 1;
    if (!ENGLISH_ONLY.has(word) && !/['’]/.test(word) && ROMAJI_WORD.test(word)) romaji += 1;
  }
  return decisive > 0 && romaji / decisive >= 0.8;
}

export type PasteShape = 'blocks' | 'three-blocks' | 'alternating' | 'stanzas' | 'unknown';

type Kind = 'jp' | 'ro' | 'en';

interface Run {
  kind: Kind;
  stanzas: string[][];
}

/**
 * A page copied from any site: Japanese lines and English lines, with or without a romaji line. Understands a
 * Japanese block then an English block (stanzas split by blank lines), alternating lines, stanza after stanza, and
 * three blocks. The Japanese runs are paired with the English run that follows them.
 */
export function parsePastedTranslation(text: string): { pairs: LinePair[]; shape: PasteShape } {
  const runs: Run[] = [];
  let pendingBreak = false;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = cleanLine(raw);
    if (line === '') {
      pendingBreak = true;
      continue;
    }
    if (/^\[[^\]]*\]$/.test(line) || !/[\p{L}]/u.test(line)) continue; // "[Verse 1]", "♪", "---": not lyrics
    const kind: Kind = hasJapaneseText(line) ? 'jp' : looksLikeRomaji(line) ? 'ro' : 'en';
    const last = runs[runs.length - 1];
    if (last && last.kind === kind) {
      if (pendingBreak) last.stanzas.push([line]);
      else last.stanzas[last.stanzas.length - 1].push(line);
    } else {
      runs.push({ kind, stanzas: [[line]] });
    }
    pendingBreak = false;
  }

  const pairs: LinePair[] = [];
  const jpRuns: Run[] = [];
  for (let a = 0; a < runs.length; a++) {
    if (runs[a].kind !== 'jp') continue;
    jpRuns.push(runs[a]);
    let target = -1;
    for (let b = a + 1; b < runs.length && runs[b].kind !== 'jp'; b++) {
      if (runs[b].kind === 'en') {
        target = b;
        break;
      }
      target = b; // only romaji-looking lines follow: English that happens to read as romaji, the last one is the translation
    }
    if (target >= 0) pairs.push(...pairStanzas(runs[a].stanzas, runs[target].stanzas).pairs);
  }
  if (pairs.length === 0) return { pairs, shape: 'unknown' };
  const hasRomaji = runs.some((r) => r.kind === 'ro');
  const singleLines = jpRuns.length >= 2 && jpRuns.every((r) => countLines(r.stanzas) === 1);
  const shape: PasteShape = singleLines ? 'alternating' : jpRuns.length === 1 ? (hasRomaji ? 'three-blocks' : 'blocks') : 'stanzas';
  return { pairs, shape };
}

// ---------------------------------------------------------------------------------------------------------------------
// Fitting pairs to a song's lines

/** Lines for matching: width and case folded, spaces, punctuation and symbols gone, katakana as hiragana. */
export function normaliseForMatch(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, '')
    .replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
}

/** Dice coefficient of the character bigrams of two strings (1 for equal, 0 for nothing shared). */
export function bigramDice(a: string, b: string): number {
  if (a === b) return a === '' ? 0 : 1;
  if (a.length < 2 || b.length < 2) return 0;
  const counts = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const g = a.slice(i, i + 2);
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  let shared = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2);
    const n = counts.get(g) ?? 0;
    if (n > 0) {
      shared += 1;
      counts.set(g, n - 1);
    }
  }
  return (2 * shared) / (a.length + b.length - 2);
}

export interface AlignSongLine {
  i: number;
  text: string;
  jp: boolean;
  firstIndex: number;
}

export interface Alignment {
  /** Song line `i` to its translation. */
  byLine: Map<number, string>;
  matched: number;
  /** The Japanese lines of the song. */
  total: number;
}

/** A song line and a page line are the same line: this alike, and close in length (so neither is a part of the other). */
export const ALIGN_THRESHOLD = 0.7;
const ALIGN_LENGTH_RATIO = 0.75;
/** Two lines joined must be this alike with the one line, and clearly more alike than either half alone. */
const MERGE_THRESHOLD = 0.85;
const MERGE_MARGIN = 0.05;
/** A line out of order is taken only when near-identical. */
const LOOSE_THRESHOLD = 0.9;

const lengthRatio = (a: string, b: string): number => Math.min(a.length, b.length) / Math.max(a.length, b.length, 1);

function sameLine(a: string, b: string): number {
  if (a === '' || b === '') return 0;
  const s = bigramDice(a, b);
  return s === 1 || (s >= ALIGN_THRESHOLD && lengthRatio(a, b) >= ALIGN_LENGTH_RATIO) ? s : 0;
}

/** How alike the `parts` in a row are with `whole`; 0 unless that is clearly better than without the first or the last one. */
function joinedLine(parts: readonly string[], whole: string): number {
  if (whole === '' || parts.some((p) => p === '')) return 0;
  const all = parts.join('');
  if (lengthRatio(all, whole) < ALIGN_LENGTH_RATIO) return 0;
  const s = bigramDice(all, whole);
  if (s < MERGE_THRESHOLD) return 0;
  const fewer = Math.max(bigramDice(parts.slice(1).join(''), whole), bigramDice(parts.slice(0, -1).join(''), whole));
  return s > fewer + MERGE_MARGIN ? s : 0;
}

/** One step of the alignment: this many song lines against this many pairs. */
type Step = readonly [songLines: number, pairLines: number];
const STEPS: readonly Step[] = [[1, 1], [2, 1], [1, 2], [3, 1], [1, 3]];

/**
 * Fits translation pairs to a song's lines by the pairs' own Japanese (docs/songs.md 14). Both run in order, and the
 * song's lyrics may split or join lines differently from the page: one line to one, two or three song lines to one page
 * line (each of them takes its translation), or one song line to two or three page lines (all their translations). Steps are weighed
 * by similarity times the characters they cover. A repeated line takes the translation of another time it was matched
 * whole; a line still unmatched takes a near-identical pair from anywhere. Whatever is unsure gets nothing. Lines in
 * another script than Japanese are left alone.
 */
export function alignTranslation(songLines: readonly AlignSongLine[], pairs: readonly LinePair[]): Alignment {
  const lines = songLines.filter((l) => l.jp);
  const keys = lines.map((l) => normaliseForMatch(l.text));
  const pairKeys = pairs.map((p) => normaliseForMatch(p.jp));
  const n = lines.length;
  const m = pairs.length;
  // Song lines are one thought only when nothing (an English line) stands between them.
  const inARow = (from: number, count: number): boolean => lines[from + count - 1].i === lines[from].i + count - 1;

  /** The worth of a step ending before song line `a` and pair `b`; 0 when it is not allowed. */
  const worth = (a: number, b: number, [x, y]: Step): number => {
    if (a < x || b < y) return 0;
    let s: number;
    if (x > 1) s = inARow(a - x, x) ? joinedLine(keys.slice(a - x, a), pairKeys[b - 1]) : 0;
    else if (y > 1) s = joinedLine(pairKeys.slice(b - y, b), keys[a - 1]);
    else s = sameLine(keys[a - 1], pairKeys[b - 1]);
    const chars = keys.slice(a - x, a).join('').length + pairKeys.slice(b - y, b).join('').length;
    return s * chars;
  };

  const best: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const taken: (Step | null)[][] = Array.from({ length: n + 1 }, () => new Array<Step | null>(m + 1).fill(null));
  for (let a = 1; a <= n; a++) {
    for (let b = 1; b <= m; b++) {
      best[a][b] = Math.max(best[a - 1][b], best[a][b - 1]);
      for (const step of STEPS) {
        const w = worth(a, b, step);
        if (w > 0 && best[a - step[0]][b - step[1]] + w >= best[a][b]) {
          best[a][b] = best[a - step[0]][b - step[1]] + w;
          taken[a][b] = step;
        }
      }
    }
  }

  const byLine = new Map<number, string>();
  /** Translations that belong to one whole line (by `firstIndex`), and to lines together: repeats take them. */
  const whole = new Map<number, string>();
  const joined: { group: number[]; en: string }[] = [];
  let a = n;
  let b = m;
  while (a > 0 && b > 0) {
    const step = taken[a][b];
    if (!step) {
      if (best[a][b] === best[a - 1][b]) a -= 1;
      else b -= 1;
      continue;
    }
    const [x, y] = step;
    const en = pairs.slice(b - y, b).map((p) => p.en).filter(Boolean).join(' ');
    const part = lines.slice(a - x, a);
    if (en) {
      for (const line of part) byLine.set(line.i, en);
      if (x === 1) whole.set(part[0].firstIndex, en);
      else joined.push({ group: part.map((l) => l.firstIndex), en });
    }
    a -= x;
    b -= y;
  }

  const open = (l: AlignSongLine): boolean => !byLine.has(l.i);
  for (let k = 0; k < n; k++) {
    const again = joined.find(({ group }) => k + group.length <= n && inARow(k, group.length) && group.every((first, g) => open(lines[k + g]) && lines[k + g].firstIndex === first));
    if (again) again.group.forEach((_, g) => byLine.set(lines[k + g].i, again.en));
  }
  lines.forEach((line, k) => {
    if (!open(line)) return;
    const shared = whole.get(line.firstIndex);
    if (shared !== undefined) {
      byLine.set(line.i, shared);
      return;
    }
    let top = -1;
    let topSim = LOOSE_THRESHOLD;
    pairKeys.forEach((key, p) => {
      const s = sameLine(keys[k], key);
      if (s >= topSim && pairs[p].en && (top < 0 || s > topSim)) {
        top = p;
        topSim = s;
      }
    });
    if (top >= 0) {
      byLine.set(line.i, pairs[top].en);
      whole.set(line.firstIndex, pairs[top].en);
    }
  });
  return { byLine, matched: byLine.size, total: n };
}

// ---------------------------------------------------------------------------------------------------------------------
// Matching a song to a page title

export interface TitleCandidate<T> {
  item: T;
  /** The title as shown: entities decoded, "ARTIST –" and the version note removed. */
  title: string;
  japanese: boolean;
  score: number;
}

const JAPANESE_VERSION = /[([~〜-]?\s*(?:(?:japanese|japan|jpn?)\b|日本語?)\s*(?:version\b|ver\b\.?|バージョン)\s*[)\]~〜-]?/i;
const FEATURING = /\s*[([]\s*(?:feat\b|ft\.|featuring\b)[^)\]]*[)\]]|\s+(?:feat\.|ft\.|featuring\b).*$/gi;

/** A page or post title cleaned for matching: decoded, without "ARTIST –", and whether it is the Japanese version. */
export function cleanSongTitle(raw: string, artist: string): { title: string; japanese: boolean } {
  // NFKC first: full-width letters and brackets become the plain ones.
  let title = cleanLine(decodeEntities(raw.replace(/<[^>]*>/g, '')).normalize('NFKC'));
  const split = /^(.*?)\s+[–—-]\s+(.+)$/.exec(title);
  if (split) {
    const head = normaliseForMatch(split[1]);
    const who = normaliseForMatch(artist);
    if (who !== '' && head !== '' && (head.includes(who) || who.includes(head))) title = split[2];
  }
  const japanese = JAPANESE_VERSION.test(title);
  if (japanese) title = title.replace(JAPANESE_VERSION, ' ').replace(/\s+[-–—~〜]*\s*$/, '');
  return { title: cleanLine(title.replace(FEATURING, '')), japanese };
}

const withoutBrackets = (text: string): string => text.replace(/[(（[][^)）\]]*[)）\]]/g, ' ');
const titleKey = (text: string): string => normaliseForMatch(text.replace(/&/g, ' and '));

/** Other names a title carries: what stands in brackets ("ピーチソーダ (Peach Soda)"), or either side of a slash. */
function titleAliases(title: string): string[] {
  const inBrackets = [...title.matchAll(/[([]([^)\]]*)[)\]]/g)].map((m) => m[1]);
  const sides = /[/|]/.test(title) ? title.split(/[/|]/) : [];
  return [...inBrackets, ...sides].map(titleKey).filter(Boolean);
}

/**
 * Ranks titles (Color Coded Lyrics posts, LyricsTranslate song links) against a song: an equal title first, then one
 * that differs only by a bracketed note, then one of its other names (`alias`: a page address's words, for a title
 * written in katakana), then a close one. The Japanese version is preferred when `preferJapanese`
 * (or when the song's own title says so), the original otherwise.
 */
export function matchSongTitles<T extends { title: string; alias?: string }>(
  items: readonly T[],
  artist: string,
  songTitle: string,
  preferJapanese: boolean,
): TitleCandidate<T>[] {
  const own = cleanSongTitle(songTitle, artist);
  const wantJapanese = preferJapanese || own.japanese;
  const key = titleKey(own.title);
  const loose = titleKey(withoutBrackets(own.title));
  const ownNames = [key, loose].filter(Boolean);
  const ownAliases = titleAliases(own.title);
  const ranked: TitleCandidate<T>[] = [];
  for (const item of items) {
    const c = cleanSongTitle(item.title, artist);
    const ck = titleKey(c.title);
    if (ck === '' || key === '') continue;
    const cl = titleKey(withoutBrackets(c.title));
    const alias = item.alias ? cleanSongTitle(item.alias, artist) : null;
    const aliases = [...titleAliases(c.title), ...(alias ? [titleKey(alias.title)] : [])];
    const japanese = c.japanese || (alias?.japanese ?? false);
    let base = 0;
    if (ck === key) base = 1;
    else if (cl !== '' && cl === loose) base = 0.9;
    else if (aliases.some((a) => ownNames.includes(a)) || ownAliases.some((a) => a === ck || a === cl)) base = 0.85;
    else {
      const d = bigramDice(ck, key);
      if (d >= 0.8) base = 0.7 * d;
    }
    if (base === 0) continue;
    const score = base + (japanese === wantJapanese ? 0.2 : japanese ? -0.2 : 0);
    ranked.push({ item, title: c.title, japanese, score });
  }
  return ranked.map((r, n) => ({ r, n })).sort((a, b) => b.r.score - a.r.score || a.n - b.n).map(({ r }) => r);
}

export interface CclPostRef {
  id: number;
  title: string;
}

/** The Color Coded Lyrics posts of an artist ranked for a song (titles are HTML-escaped, "ARTIST – Song"). */
export function matchCclPost(posts: readonly CclPostRef[], artist: string, title: string, preferJapanese: boolean): TitleCandidate<CclPostRef>[] {
  return matchSongTitles(posts, artist, title, preferJapanese).filter((c) => c.score >= 0.5);
}
