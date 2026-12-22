import { grammarMet } from './exampleRanking';
import { getPattern, type GrammarPattern } from './grammarPatterns';
import type { FuriganaPart, SongPiece } from './reelsFeed';

/**
 * The endings of a song line's words (docs/songs.md 11): a conjugated word's dictionary form and form, the grammar that
 * follows it (なんだ, のよ, な), and whether that grammar is past the learner's lesson. Nothing of its own: the forms
 * are the breakdown's (`utils/deinflect.ts`), the patterns `utils/grammarPatterns.ts`, "met" the lesson rule of the
 * examples (`grammarMet`), and a meaning is only ever a pattern's or the grammar table's.
 */

export interface EndingPart {
  /** As sung: って, な, んだ. */
  text: string;
  /** The pattern's or the grammar table's short meaning; null: only the form's name is shown. */
  meaning: string | null;
  /** Grammar past the learner's lesson. */
  isNew: boolean;
  /** The pattern it is; null: only named by the grammar table. */
  patternId: string | null;
}

export interface WordEnding {
  /** The dictionary form with its furigana, and the form's name; null for a word sung as the dictionary has it. */
  base: { parts: FuriganaPart[]; form: string } | null;
  parts: EndingPart[];
  /** The ids of the patterns here that the learner hasn't met. */
  newPatterns: string[];
}

const patternsOf = (piece: SongPiece): GrammarPattern[] =>
  (piece.patterns ?? []).map(getPattern).filter((p): p is GrammarPattern => p !== undefined);

/** What follows the dictionary form's own letters: 笑う and 笑って give って. */
function tailOf(surface: string, base: string): string {
  const a = Array.from(surface);
  const b = Array.from(base);
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return a.slice(n).join('');
}

/** The grammar pieces right after piece `i`, when they are its ending: after a verb or adjective, or with a copula or ending among them. */
function followingGrammar(pieces: readonly SongPiece[], i: number): SongPiece[] {
  const run: SongPiece[] = [];
  for (let j = i + 1; j < pieces.length && pieces[j].kind === 'grammar'; j++) run.push(pieces[j]);
  const predicate = !!pieces[i].predicate || run.some((p) => p.grammarKind === 'copula' || p.grammarKind === 'ending');
  return predicate ? run : [];
}

/** The ending of the word at `i`, or null when it has none (or is no word). */
export function wordEnding(pieces: readonly SongPiece[], i: number, lesson: number | null): WordEnding | null {
  const piece = pieces[i];
  if (!piece || piece.kind !== 'word') return null;
  const after = followingGrammar(pieces, i);
  if (!piece.form && after.length === 0) return null;
  const newPatterns = new Set<string>();
  const parts: EndingPart[] = [];
  const add = (from: SongPiece, text: string, fallback: string | null) => {
    const patterns = patternsOf(from);
    const unmet = patterns.filter((p) => !grammarMet(p, lesson));
    for (const p of unmet) newPatterns.add(p.id);
    const shown = unmet[0] ?? patterns[0];
    // ね / よ share one pattern: the grammar table says which of the two this is
    parts.push({ text, meaning: shown?.id === 'ne-yo' ? fallback : (shown?.meaning ?? fallback), isNew: unmet.length > 0, patternId: shown?.id ?? null });
  };
  const base = piece.form && piece.base ? { parts: piece.base, form: piece.form } : null;
  if (piece.form) add(piece, tailOf(piece.surface, (piece.base ?? []).map((p) => p.text).join('')) || piece.surface, null);
  for (const p of after) add(p, p.surface, p.gloss);
  return { base, parts, newPatterns: [...newPatterns] };
}

/** How many grammar points past the learner's lesson the line's word endings use (each counted once). */
export function newEndingCount(pieces: readonly SongPiece[], lesson: number | null): number {
  const found = new Set<string>();
  pieces.forEach((_, i) => {
    for (const id of wordEnding(pieces, i, lesson)?.newPatterns ?? []) found.add(id);
  });
  return found.size;
}
