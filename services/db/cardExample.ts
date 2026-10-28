import type { ExampleSentence } from '@/types/kanji';
import type { SavedLine } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';

import { breakDownText } from './breakdown';
import { getDatabase } from './connection';
import { getSavedLines } from './savedLines';

export interface CardExample {
  sentence: ExampleSentence;
  /** The sentence broken down, for furigana over every word. */
  pieces: Piece[];
  /** The line the learner saved for this word from a video, when the example is one (docs/pc-reader.md 5.2). */
  saved?: SavedLine;
}

const KANJI = /\p{Script=Han}/u;

/**
 * The example sentence for a word card's back: a line the learner saved for the word from a video (the newest),
 * else of the word's sentences the one with the fewest kanji the learner hasn't started (so it can be read), then the
 * shortest; with furigana from the sentence breakdown.
 */
export async function getCardExample(sentences: readonly ExampleSentence[], wordId?: number): Promise<CardExample | null> {
  if (wordId !== undefined) {
    const [saved] = await getSavedLines({ wordId, limit: 1 });
    if (saved) {
      const { pieces } = await breakDownText(saved.text);
      return { sentence: { id: -1, japanese: saved.text, english: saved.translation, surface: '' }, pieces, saved };
    }
  }
  if (sentences.length === 0) return null;
  const started = new Set(
    (await getDatabase().getAllAsync<{ kanji_id: number }>('SELECT kanji_id FROM writing_progress')).map((r) => r.kanji_id),
  );
  const unknown = (text: string) =>
    Array.from(text).filter((ch) => KANJI.test(ch) && !started.has(ch.codePointAt(0) ?? 0)).length;
  const [sentence] = [...sentences].sort(
    (a, b) => unknown(a.japanese) - unknown(b.japanese) || a.japanese.length - b.japanese.length,
  );
  const { pieces } = await breakDownText(sentence.japanese);
  return { sentence, pieces };
}
