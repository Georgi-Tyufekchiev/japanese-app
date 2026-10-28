import type { FuriganaSegment } from '@/types/kanji';

import { RubyText } from './RubyText';

/**
 * A word with furigana in the form to learn, as KanjiApp's RubyWord: a な-adjective gets its な in amber (静かな; the
 * な goes before a noun and isn't part of the word).
 */
export function WordRuby({
  segments,
  conjugation,
  className,
}: {
  segments: FuriganaSegment[];
  conjugation: string | null;
  className?: string;
}) {
  return (
    <span className={className} lang="ja">
      <RubyText segments={segments} />
      {conjugation === 'adj-na' && <span className="na">な</span>}
    </span>
  );
}
