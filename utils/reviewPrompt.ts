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

/** Readings of each type shown on (and said by) a writing review prompt. */
export const PROMPT_READINGS = 3;

/**
 * What a kanji's prompt or card back says aloud: its first on'yomi, then its first kun'yomi, in dictionary
 * notation separated by 、 so the voice pauses between them.
 */
export function spokenReadings(kanji: { onyomi: string[]; kunyomi: string[] }): string {
  return [kanji.onyomi[0], kanji.kunyomi[0]].filter(Boolean).join('、');
}

/** Furigana segments with `literal` replaced by a mask; readings stay, so the word is still recognisable. */
export function maskKanji(segments: FuriganaSegment[], literal: string): FuriganaSegment[] {
  return segments.map((segment) =>
    segment.text.includes(literal) ? { ...segment, text: segment.text.split(literal).join(MASK) } : segment,
  );
}
