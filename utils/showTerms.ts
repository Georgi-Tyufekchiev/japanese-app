/**
 * A show's own words (docs/breakdown.md 7.6.5). Pure, shared code.
 *
 * Korean words and names written in katakana (ヒョンニム, タッコムタン) and invented kanji names (羂索, 堯) are in no
 * dictionary, but a show says them again and again. Over one track (or one source), a piece the breakdown could not
 * read, that is not a name or a sound, made of katakana (two or more) or of kanji, and met in two or more different
 * cues is a term of the show. A single kana never is one.
 */

/** What of a piece the rule looks at (a `Piece` from utils/sentence.ts fits). */
export interface TermPiece {
  kind: string;
  text: string;
  start: number;
  name?: unknown;
  sound?: unknown;
}

export interface TermLine {
  pieces: readonly TermPiece[];
}

/** In how many different cues a piece must stand for it to be a term. */
export const TERM_MIN_CUES = 2;

const KATAKANA_RUN = /^[ァ-ヺー]{2,}$/;
/** A katakana piece that starts with a small kana or ー is the end of a longer word (ッス of ウイッス). */
const KATAKANA_FRAGMENT = /^[ーッャュョァィゥェォ]/;
/** ハハハハッ, ジャジャ, チャッチャッ: a laugh or a cry, not a word (utils/sounds.ts has the sounds). */
const REPEATED = /^(.{1,3}?)\1+$/;
const KANJI_RUN = /^[\p{Script=Han}々〆]+$/u;

const isKatakanaTerm = (text: string) =>
  KATAKANA_RUN.test(text) && !KATAKANA_FRAGMENT.test(text) && !REPEATED.test(text) && !REPEATED.test(text.replace(/[ッーンァィゥェォ]+$/, ''));

/** An unknown piece that is no name and no sound: what the breakdown could not read. */
const isUnreadPiece = (piece: TermPiece) => piece.kind === 'unknown' && !piece.name && !piece.sound;

/** A run of text a show could call its own: two or more katakana, or kanji. */
export const isTermShape = (text: string): boolean => isKatakanaTerm(text) || KANJI_RUN.test(text);

/**
 * The unread stretches of a line: neighbouring unread pieces (結 + 界) are one stretch, so a name the breakdown split
 * is one term. Each stretch is its text and the indexes of the pieces it covers.
 */
export function unreadStretches(pieces: readonly TermPiece[]): { text: string; indexes: number[] }[] {
  const stretches: { text: string; indexes: number[]; end: number }[] = [];
  pieces.forEach((piece, i) => {
    if (!isUnreadPiece(piece)) return;
    const last = stretches[stretches.length - 1];
    if (last && last.end === piece.start && last.indexes[last.indexes.length - 1] === i - 1) {
      last.text += piece.text;
      last.indexes.push(i);
      last.end = piece.start + piece.text.length;
    } else {
      stretches.push({ text: piece.text, indexes: [i], end: piece.start + piece.text.length });
    }
  });
  return stretches.map(({ text, indexes }) => ({ text, indexes }));
}

const KANJI_OR_KATAKANA = /[\p{Script=Han}々〆ァ-ヺー]/u;

/**
 * The stretches of a line that could be a show's own word: kanji, or katakana not stuck to a longer written word. A
 * katakana stretch touching a word piece's kanji or katakana is the rest of a word the dictionary half knows (元 +
 * カノ, バケット + リスト), so it is not one.
 */
function termStretches(pieces: readonly TermPiece[]): { text: string; indexes: number[] }[] {
  return unreadStretches(pieces).filter(({ text, indexes }) => {
    if (!isTermShape(text)) return false;
    if (KANJI_RUN.test(text)) return true;
    const before = pieces[indexes[0] - 1];
    const after = pieces[indexes[indexes.length - 1] + 1];
    const last = pieces[indexes[indexes.length - 1]];
    const joinsBefore = before?.kind === 'word' && before.start + before.text.length === pieces[indexes[0]].start && KANJI_OR_KATAKANA.test(before.text.slice(-1));
    const joinsAfter = after?.kind === 'word' && after.start === last.start + last.text.length && KANJI_OR_KATAKANA.test(after.text.charAt(0));
    return !joinsBefore && !joinsAfter;
  });
}

/**
 * The terms of a track or source: the stretches of unread katakana or kanji that stand in at least `min` different
 * cues. `lines` holds one breakdown per cue (null for a cue not read).
 */
export function showTerms(lines: readonly (TermLine | null)[], min: number = TERM_MIN_CUES): Set<string> {
  const cues = new Map<string, number>();
  // A name in one cue (エルヴィス･プレスリー) is that name in the others too (エルヴィスサンド; docs/breakdown.md 7.6.8).
  const named = new Set<string>();
  for (const line of lines) {
    if (!line) continue;
    for (const text of new Set(termStretches(line.pieces).map((s) => s.text))) cues.set(text, (cues.get(text) ?? 0) + 1);
    for (const piece of line.pieces) if (piece.kind === 'unknown' && piece.name && isTermShape(piece.text)) named.add(piece.text);
  }
  return new Set([...[...cues].filter(([, n]) => n >= min).map(([text]) => text), ...named]);
}

/** The indexes of a line's pieces that belong to a term of the show. */
export function termPieceIndexes(pieces: readonly TermPiece[], terms: ReadonlySet<string> | undefined): Set<number> {
  const covered = new Set<number>();
  if (!terms || terms.size === 0) return covered;
  // A term found elsewhere in the track counts here even stuck to a word (時 + メイフェン, エルヴィス + サンド; 7.6.8).
  for (const stretch of unreadStretches(pieces)) if (terms.has(stretch.text)) stretch.indexes.forEach((i) => covered.add(i));
  return covered;
}
