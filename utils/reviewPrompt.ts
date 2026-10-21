import type { FuriganaSegment, KanjiWord } from '@/types/kanji';

export const MASK = '〇';

/**
 * A common word to cue recall of `literal`: the first (most common) word of two or more characters in
 * which the kanji takes one of its listed readings, else any word of two or more characters.
 */
export function pickExampleWord(words: KanjiWord[], literal: string): KanjiWord | null {
  const multi = words.filter((w) => w.word.includes(literal) && Array.from(w.word).length >= 2 && w.furigana.length > 0);
  return multi.find((w) => w.kanjiReading !== null) ?? multi[0] ?? null;
}

/** Furigana segments with `literal` replaced by a mask; readings stay, so the word is still recognisable. */
export function maskKanji(segments: FuriganaSegment[], literal: string): FuriganaSegment[] {
  return segments.map((segment) =>
    segment.text.includes(literal) ? { ...segment, text: segment.text.split(literal).join(MASK) } : segment,
  );
}
