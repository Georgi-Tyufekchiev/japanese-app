import type { WordKnowledge } from '@/types/kanji';
import type { Piece } from '@/utils/sentence';
import type { PhraseRole } from '@/utils/sentenceCard';

import { gloss, type ContentPiece } from '../ui/gloss';
import { RubyText } from '../ui/RubyText';

/** A word or grammar piece with the punctuation that has to stay on its line. */
export interface Unit {
  /** The piece's index in the sentence. */
  index: number;
  piece: ContentPiece | null;
  before: string;
  after: string;
}

const OPENERS = /^([\s\S]*?)([「『（(【〈《［[“‘]*)$/;

/** Punctuation goes with the word before it, so it never starts a line; an opening bracket goes with the word after it. */
export function groupPieces(pieces: readonly Piece[]): Unit[] {
  const units: Unit[] = [];
  let before = '';
  pieces.forEach((piece, index) => {
    if (piece.kind !== 'punctuation') {
      units.push({ index, piece, before, after: '' });
      before = '';
      return;
    }
    const [, closing, opening] = OPENERS.exec(piece.text)!;
    const last = units[units.length - 1];
    if (last) last.after += closing;
    else before += closing;
    before += opening;
  });
  // Nothing came after it: it stays where it was written.
  const last = units[units.length - 1];
  if (before && last) last.after += before;
  else if (before) units.push({ index: 0, piece: null, before, after: '' });
  return units;
}

/** The sentence card's roles that carry the sentence get a colour; the rest stay quiet (as on the phone). */
export function roleClass(role: PhraseRole): string {
  if (role === 'predicate') return 'role-core';
  if (role === 'topic' || role === 'subject' || role === 'object') return 'role-main';
  if (role === 'describes' || role === 'of') return 'role-describes';
  return '';
}

/**
 * A sentence as an interlinear gloss: furigana over each word, the word with its known-word underline, a few words of
 * English under it, all one button. With `selected` a click chooses a piece (`aria-pressed`); without it only words
 * act, and `onSelect` opens them.
 */
export function Interlinear({
  pieces,
  knowledge,
  selected,
  onSelect,
}: {
  pieces: readonly Piece[];
  knowledge: ReadonlyMap<number, WordKnowledge>;
  selected?: number | null;
  onSelect: (index: number) => void;
}) {
  const choosing = selected !== undefined;
  return (
    <p className="interlinear" lang="ja">
      {groupPieces(pieces).map(({ index, piece, before, after }) => {
        if (!piece)
          return (
            <span key={index} className="token-mark">
              {before}
            </span>
          );
        const text = gloss(piece);
        const known = piece.kind === 'word' ? ` known-${knowledge.get(piece.match.word.id) ?? 'new'}` : '';
        return (
          <button
            key={index}
            type="button"
            className={`token token-${piece.kind}${known}`}
            aria-pressed={choosing ? index === selected : undefined}
            disabled={!choosing && piece.kind !== 'word'}
            title={!choosing && piece.kind === 'word' ? 'Open the word' : undefined}
            onClick={() => onSelect(index)}
          >
            <span className="token-line">
              {before && <span className="token-mark">{before}</span>}
              <RubyText segments={piece.furigana} className="token-text" />
              {after && <span className="token-mark">{after}</span>}
            </span>
            <span className="token-gloss" lang="en" title={text}>
              {text}
            </span>
          </button>
        );
      })}
    </p>
  );
}
