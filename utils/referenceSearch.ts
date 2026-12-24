import { GRAMMAR_PATTERNS, patternTitleParts, type GrammarPattern } from './grammarPatterns';
import { katakanaToHiragana, romajiToHiragana } from './kana';
import { patternHeading } from './patternHeadings';
import { parseRubyText, stripRuby } from './ruby';

/**
 * The search of the Reference page: every grammar pattern by its Japanese (as written or as read, with or without 〜,
 * or typed in romaji), its English and its refresher points.
 */

/** As typed and as stored: katakana folded, no 〜, straight apostrophes, single spaces. */
const fold = (text: string): string =>
  katakanaToHiragana(text)
    .toLowerCase()
    .replace(/[〜～~]/g, '')
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

/** Ruby bracket text as it is read: each annotated base replaced by its reading. */
const reading = (text: string): string =>
  parseRubyText(text)
    .map((s) => s.reading ?? s.text)
    .join('');

interface Entry {
  pattern: GrammarPattern;
  /** The title's Japanese, written and read. */
  japanese: string[];
  english: string;
  points: string;
}

const ENTRIES: readonly Entry[] = GRAMMAR_PATTERNS.map((pattern) => {
  const heading = patternHeading(pattern);
  const title = stripRuby(pattern.title);
  const japanese = heading.japanese
    ? [patternTitleParts(title).pattern ?? title, stripRuby(heading.japanese), reading(heading.japanese)]
    : [];
  return {
    pattern,
    japanese: japanese.map(fold),
    english: fold([heading.english, patternTitleParts(title).gloss ?? '', stripRuby(pattern.meaning)].join(' | ')),
    points: fold(pattern.points.flatMap((p) => [stripRuby(p), reading(p)]).join(' | ')),
  };
});

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The patterns a query finds, best first: the Japanese itself, then a title holding it, then the meaning, then the
 * points; course order within each. Latin text matches from the start of a word ("in" doesn't find "thing").
 */
export function searchPatterns(query: string): GrammarPattern[] {
  const typed = fold(query);
  if (!typed) return [];
  const latin = /^[\x20-\x7e]+$/.test(typed);
  const atWord = latin ? new RegExp(`(^|[^a-z])${escape(typed)}`) : null;
  const holds = (text: string) => (atWord ? atWord.test(text) : text.includes(typed));
  // Romaji stands for a title's kana only: searched in English and the points too, "to" would find every と.
  const kana = latin ? romajiToHiragana(typed.replace(/ /g, '')) : typed;

  const rank = (entry: Entry): number => {
    if (kana && entry.japanese.some((j) => j === kana)) return 0;
    if (kana && entry.japanese.some((j) => j.includes(kana))) return 1;
    if (holds(entry.english)) return 2;
    return holds(entry.points) ? 3 : -1;
  };
  return ENTRIES.map((entry) => ({ pattern: entry.pattern, at: rank(entry) }))
    .filter((found) => found.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((found) => found.pattern);
}
