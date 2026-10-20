import { katakanaToHiragana, romajiToHiragana } from '@/utils/kana';

const KANJI_CHAR = /[㐀-䶿一-鿿豈-﫿]/u;
const SEARCHABLE = /[\p{L}\p{N}]/u;
const LATIN_TOKEN = /^[\p{Script=Latin}\p{N}\p{P}]+$/u;

/** A search query broken down by what it can match. */
export interface ParsedQuery {
  /** Distinct kanji typed by the user, in order. */
  kanji: string[];
  /** Hiragana tokens to prefix-match against readings (kana input, or romaji that converts cleanly). */
  readingTokens: string[];
  /** Tokens to prefix-match against English meanings. */
  meaningTokens: string[];
}

export function parseSearchQuery(input: string): ParsedQuery {
  const text = input.normalize('NFC').trim();
  const kanji = [...new Set(Array.from(text).filter((ch) => KANJI_CHAR.test(ch)))];
  if (kanji.length > 0) return { kanji, readingTokens: [], meaningTokens: [] };

  const tokens = text.split(/\s+/).filter((token) => SEARCHABLE.test(token));
  if (tokens.length === 0) return { kanji: [], readingTokens: [], meaningTokens: [] };

  if (tokens.every((token) => LATIN_TOKEN.test(token))) {
    const romaji = tokens.map(romajiToHiragana);
    const readingTokens = romaji.every((token): token is string => token !== null) ? romaji : [];
    return { kanji: [], readingTokens, meaningTokens: tokens };
  }
  // Kana (possibly mixed with romaji): normalize everything to hiragana; drop what doesn't convert.
  const readingTokens = tokens
    .map((token) => (LATIN_TOKEN.test(token) ? romajiToHiragana(token) : katakanaToHiragana(token)))
    .filter((token): token is string => token !== null);
  return { kanji: [], readingTokens, meaningTokens: [] };
}

export function quoteFtsPhrase(text: string): string {
  return `"${text.replace(/"/g, '""')}"`;
}

/** FTS5 expression requiring every token to prefix-match within the given columns. */
export function ftsPrefixMatch(columns: string[], tokens: string[]): string | null {
  if (tokens.length === 0) return null;
  return `{${columns.join(' ')}} : ${tokens.map((token) => `${quoteFtsPhrase(token)}*`).join(' ')}`;
}

/** FTS5 expression matching any of the given kanji in the `literal` column. */
export function ftsLiteralMatch(kanji: string[]): string | null {
  if (kanji.length === 0) return null;
  return `literal : (${kanji.map(quoteFtsPhrase).join(' OR ')})`;
}

/** Escapes LIKE wildcards for use with `ESCAPE '\'`. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
