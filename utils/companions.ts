import odd from './oddCompanions.json';
import { argsOf } from './songContext';
import type { Piece } from './sentence';

/**
 * The words a word is said with, and where they take its everyday meaning away (docs/japanese-quality.md 3): 落ちる is "to
 * fall", and with 試験 it is not. The pairs are counted in the human translations of the example sentences
 * (`scripts/plain-words.js`), so no list by hand is needed to know when not to ask. Pure.
 */

type WordPiece = Extract<Piece, { kind: 'word' }>;
const isWord = (p: Piece | null | undefined): p is WordPiece => p?.kind === 'word';
const describes = (p: Piece | undefined): p is WordPiece => isWord(p) && /^(?:v|adj)/.test(p.match.word.conjugation ?? '');
/** The particles between a noun and what is said of it. */
const LINKS = /^(?:[がをにではもへと]|から|まで|には|では|にも|でも)$/;
/** Two nouns, or an ending that no longer stands before a noun. */
const NOT_BEFORE_NOUN = /て-form|Polite|Conditional|Adverb|Becomes|Request/;

/** The dictionary words this one hangs together with: its nouns, the noun it describes, what is said of it. */
export function companionsOf(pieces: readonly Piece[], i: number): string[] {
  const piece = pieces[i];
  if (!isWord(piece)) return [];
  const out = new Set<string>();
  const add = (p: Piece | null | undefined) => {
    if (isWord(p) && p !== piece) out.add(p.match.word.word);
  };
  const [before, after] = [pieces[i - 1], pieces[i + 1]];
  if (describes(piece)) {
    for (const arg of argsOf(pieces, i).slice(0, 3)) add(arg.noun);
    if (!describes(after) && !NOT_BEFORE_NOUN.test(piece.match.steps.join(' '))) add(after);
  } else {
    // 重い病気, 木の机, 料理教室
    add(before);
    if (before?.text === 'の') add(pieces[i - 2]);
    if (after?.text === 'の') add(pieces[i + 2]);
    let at = i + 1;
    while (pieces[at]?.kind === 'grammar' && LINKS.test(pieces[at].text)) at += 1;
    if (at > i + 1 || describes(pieces[at])) add(pieces[at]);
  }
  return [...out];
}

const ODD = new Map(Object.entries(odd as Readonly<Record<string, string>>).map(([id, words]) => [Number(id), new Set(words.split(' '))]));

/** Said with one of the words that take its everyday meaning away. */
export function oddlyUsed(pieces: readonly Piece[], i: number): boolean {
  const piece = pieces[i];
  const with_ = isWord(piece) ? ODD.get(piece.match.word.id) : undefined;
  return !!with_ && companionsOf(pieces, i).some((w) => with_.has(w));
}
