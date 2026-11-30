import type { ExampleSentence } from '@/types/kanji';
import type { SavedLine } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';

import { breakDownText } from './breakdown';
import { chooseCardSentence } from './examples';
import { getSavedLines } from './savedLines';

export interface CardExample {
  sentence: ExampleSentence;
  /** The sentence broken down, for furigana over every word. */
  pieces: Piece[];
  /** The line the learner saved for this word from a video, when the example is one (docs/pc-reader.md 5.2). */
  saved?: SavedLine;
}

/**
 * The example sentence for a word card's back: a line the learner saved for the word from a video (the newest), else
 * the best of the word's sentences by the shared rule (`utils/exampleRanking.ts`, docs/example-sentences.md 5): in the
 * length band, the fewest hurdles (other words the learner can't read yet, grammar beyond their lesson), the fewest
 * unstarted kanji, the higher quality.
 * While the word is not known the choice is stable; once it is known the day picks one of the best three, so a known
 * word is seen in more than one sentence. With furigana from the sentence breakdown.
 */
export async function getCardExample(
  sentences: readonly ExampleSentence[],
  wordId?: number,
  now: Date = new Date(),
): Promise<CardExample | null> {
  if (wordId !== undefined) {
    const [saved] = await getSavedLines({ wordId, limit: 1 });
    if (saved) {
      const { pieces } = await breakDownText(saved.text);
      return { sentence: { id: -1, japanese: saved.text, english: saved.translation, surface: '' }, pieces, saved };
    }
  }
  const chosen = await chooseCardSentence(sentences, wordId, now);
  return chosen ? { sentence: chosen.sentence, pieces: chosen.pieces } : null;
}
