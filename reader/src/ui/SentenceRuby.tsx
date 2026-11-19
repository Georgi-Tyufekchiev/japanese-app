import type { Piece } from '@/utils/sentence';

import { RubyText } from './RubyText';

/** A broken-down sentence with furigana over every word, as KanjiApp's SentencePieces. */
export function SentenceRuby({
  pieces,
  className,
  highlight = [],
}: {
  pieces: readonly Piece[];
  className?: string;
  /** Indexes of pieces to mark (the word an example is for). */
  highlight?: readonly number[];
}) {
  return (
    <span className={className} lang="ja">
      {pieces.map((piece, index) =>
        piece.kind === 'punctuation' ? (
          <span key={piece.start}>{piece.text}</span>
        ) : (
          <RubyText key={piece.start} segments={piece.furigana} className={`piece piece-${piece.kind}${highlight.includes(index) ? ' piece-hit' : ''}`} />
        ),
      )}
    </span>
  );
}
