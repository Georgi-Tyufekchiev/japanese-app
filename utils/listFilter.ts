import type { KanjiSummary, Word } from '@/types/kanji';

import { katakanaToHiragana, romajiToHiragana } from './kana';

/**
 * The filter field inside a list and on My words: does a word or kanji of the list match what was typed?
 * Client-side over what the page already loaded. Case-insensitive, trimmed; several words must all match
 * (somewhere); an empty query matches everything.
 */

/** The query's words, lower-case. */
export function filterTokens(query: string): string[] {
  return query.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean);
}

/** What a token means as a reading: kana as typed (katakana folded to hiragana), or romaji turned into hiragana. */
function readingForms(token: string): string[] {
  const forms = [katakanaToHiragana(token)];
  const romaji = romajiToHiragana(token);
  if (romaji) forms.push(romaji);
  return forms;
}

/** Spellings, kana, romaji or English: the word's headword, its reading and every gloss. */
export function wordMatchesFilter(word: Word, query: string): boolean {
  const tokens = filterTokens(query);
  if (tokens.length === 0) return true;
  const spelling = word.word.toLowerCase();
  const reading = katakanaToHiragana(word.reading);
  const glosses = [word.meaning, ...word.senses.flatMap((sense) => sense.glosses)].map((g) => g.toLowerCase());
  return tokens.every(
    (token) =>
      spelling.includes(token) ||
      readingForms(token).some((form) => reading.includes(form)) ||
      glosses.some((gloss) => gloss.includes(token)),
  );
}

/** A kanji's readings without the okurigana dot and the affix dash: かんが.える -> かんがえる. */
function plainReading(reading: string): string {
  return katakanaToHiragana(reading.replace(/[.\-]/g, ''));
}

/** The literal, either reading (kana or romaji) or a meaning. */
export function kanjiMatchesFilter(kanji: KanjiSummary, query: string): boolean {
  const tokens = filterTokens(query);
  if (tokens.length === 0) return true;
  const readings = [...kanji.onyomi, ...kanji.kunyomi].map(plainReading);
  const meanings = kanji.meanings.map((m) => m.toLowerCase());
  return tokens.every(
    (token) =>
      kanji.literal.includes(token) ||
      readingForms(token).some((form) => readings.some((reading) => reading.includes(form))) ||
      meanings.some((meaning) => meaning.includes(token)),
  );
}
