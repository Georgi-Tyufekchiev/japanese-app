/**
 * The honest unread figures for watched lines (docs/breakdown.md 7.6). Pure, shared code.
 *
 * A line is "unread" when a Japanese piece has no dictionary word (an unknown piece that is no name, sound or term of
 * the show) or a word's edge falls inside a morpheme (`cut`). Giving such a piece a catch-all label (a sound, a guessed
 * name, a term of the show) takes it off that list, but it is still no word the learner can look up. So the figures
 * keep two apart: `unread` (what the worklist lists) and `labelledOnly` (lines left with only labelled pieces).
 * Their sum, `noWord`, cannot fall by relabelling a piece; only by reading it as a word does `read` grow.
 */
import { termPieceIndexes } from '@/utils/showTerms';

/** What of a piece the figures look at (a `Piece` from utils/sentence.ts fits). */
export interface FigurePiece {
  kind: string;
  text: string;
  start: number;
  cut?: boolean;
  name?: { readings: readonly string[]; kinds: readonly string[] };
  sound?: unknown;
}

export interface FigureLine {
  pieces: readonly FigurePiece[];
}

const JAPANESE = /[぀-ヿ一-鿿々]/;

/**
 * How a piece stands: `unread` (an unknown piece of Japanese, no name or sound, not a term), `cut` (a word with an edge
 * inside a morpheme), `labelled` (an unknown piece of Japanese that only carries a catch-all label: a sound, a term of
 * the show, or a name guessed with no reading and no kind), or `read`.
 */
export type PieceStanding = 'unread' | 'cut' | 'labelled' | 'read';

/** A name the breakdown guessed (a nickname before an honorific) has no reading and no JMnedict kind. */
const guessedName = (piece: FigurePiece) => piece.name !== undefined && (piece.name.readings?.length ?? 0) === 0 && (piece.name.kinds?.length ?? 0) === 0;

export function pieceStanding(piece: FigurePiece, inTerm: boolean): PieceStanding {
  if (piece.kind === 'word') return piece.cut === true ? 'cut' : 'read';
  if (piece.kind !== 'unknown' || !JAPANESE.test(piece.text)) return 'read';
  if (piece.sound || inTerm || guessedName(piece)) return 'labelled';
  return piece.name ? 'read' : 'unread';
}

/** How each piece of a line stands; `terms` are the show's own words (utils/showTerms.ts). */
export function lineStandings(line: FigureLine, terms?: ReadonlySet<string>): PieceStanding[] {
  const termed = termPieceIndexes(line.pieces, terms);
  // A term is only a piece nothing names or sounds out (the same rule as the worklist).
  return line.pieces.map((piece, i) => pieceStanding(piece, termed.has(i) && !piece.name && !piece.sound));
}

export interface UnreadFigures {
  lines: number;
  /** Lines with an unread piece or a cut word: what the worklist lists. */
  unread: number;
  /** Of `unread`, the lines whose only fault is a cut word. */
  cutOnly: number;
  /** Lines not unread whose Japanese is only carried by a catch-all label (sound, term, guessed name). */
  labelledOnly: number;
  /** `unread + labelledOnly`: lines with a piece no dictionary word reads. Relabelling cannot lower it. */
  noWord: number;
  /** Lines every piece of which is read with a word (a real name counts). */
  read: number;
}

/** The figures of a set of lines (a null line, not read, counts nowhere). */
export function unreadFigures(lines: readonly (FigureLine | null)[], terms?: ReadonlySet<string>): UnreadFigures {
  const figures: UnreadFigures = { lines: 0, unread: 0, cutOnly: 0, labelledOnly: 0, noWord: 0, read: 0 };
  for (const line of lines) {
    if (!line) continue;
    const standings = lineStandings(line, terms);
    const isUnread = standings.includes('unread');
    const isCut = standings.includes('cut');
    figures.lines += 1;
    if (isUnread || isCut) {
      figures.unread += 1;
      if (!isUnread) figures.cutOnly += 1;
    } else if (standings.includes('labelled')) {
      figures.labelledOnly += 1;
    }
  }
  figures.noWord = figures.unread + figures.labelledOnly;
  figures.read = figures.lines - figures.noWord;
  return figures;
}
