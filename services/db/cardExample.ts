import type { ExampleSentence } from '@/types/kanji';
import type { SavedLine } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';

import { chooseCardSentence } from './examples';
import { savedLinesOf } from './savedLineEvidence';

export interface CardExample {
  sentence: ExampleSentence;
  /** The sentence broken down, for furigana over every word. */
  pieces: Piece[];
  /** The line the learner saved for this word from a video, when the example is one (docs/pc-reader.md 5.2). */
  saved?: SavedLine;
  /** The saved line says this very word: only then may the card ask the word from it. */
  proven?: boolean;
}

/**
 * The example sentence for a word card's back: the newest line the learner saved for the word from a video that
 * holds it (`savedLinesOf`: not one saved for a word that is not there), else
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
    const lines = await savedLinesOf(wordId);
    const best = lines.find((l) => l.says === 'says') ?? lines.find((l) => l.says === 'may');
    if (best) {
      const { line: saved, pieces } = best;
      return { sentence: { id: -1, japanese: saved.text, english: saved.translation, surface: '' }, pieces, saved, proven: best.says === 'says' };
    }
  }
  const chosen = await chooseCardSentence(sentences, wordId, now);
  return chosen ? { sentence: chosen.sentence, pieces: chosen.pieces } : null;
}
