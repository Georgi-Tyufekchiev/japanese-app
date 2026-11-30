import type { FuriganaSegment } from '@/types/kanji';
import { parseRubyText } from '@/utils/ruby';

/** Text with no bracket at all is taken as it is: parseRubyText would drop a literal "|" (a marker of the ruby syntax). */
const hasBracket = (text: string) => /[[［]/.test(text);

/**
 * Furigana over kanji, with the same input as KanjiApp's RubyText: dictionary segments, or bracket text
 * (`学生[がくせい]`, parsed by utils/ruby.ts). Text only, never HTML (docs/pc-reader.md 10.2).
 */
export function RubyText({
  segments,
  text,
  className,
}: {
  segments?: FuriganaSegment[];
  text?: string;
  className?: string;
}) {
  const parts = segments ?? (text !== undefined && !hasBracket(text) ? [{ text }] : parseRubyText(text ?? ''));
  return (
    <span className={className}>
      {parts.map((part, index) =>
        part.reading ? (
          <ruby key={index}>
            {part.text}
            <rp>(</rp>
            <rt>{part.reading}</rt>
            <rp>)</rp>
          </ruby>
        ) : (
          <span key={index}>{part.text}</span>
        ),
      )}
    </span>
  );
}
