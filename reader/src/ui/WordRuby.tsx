import type { FuriganaSegment } from '@/types/kanji';
import { adjectiveLinker } from '@/utils/conjugation';

import { RubyText } from './RubyText';

/**
 * The な of a な-adjective (amber) or the の of a の-adjective (quiet secondary), after a word in the form to learn:
 * 静かな, 普通の. Nothing for any other word.
 */
export function Linker({ conjugation }: { conjugation: string | null }) {
  const linker = adjectiveLinker(conjugation);
  if (!linker) return null;
  return <span className={linker === 'な' ? 'na' : 'no'}>{linker}</span>;
}

/**
 * A word with furigana in the form to learn, as KanjiApp's RubyWord: a な-adjective gets its な in amber (静かな; the
 * な goes before a noun and isn't part of the word), a の-adjective its の in the quiet colour (普通の).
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
      <Linker conjugation={conjugation} />
    </span>
  );
}
