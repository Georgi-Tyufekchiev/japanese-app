import { lineSays } from '@/utils/learningEvidence';
import type { SavedLine } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';

import { breakDownTexts } from './breakdown';
import { getSavedLines } from './savedLines';
import { withSetPhrases } from './setPhrases';
import { correctedPieces } from './songWords';

/**
 * The lines the learner saved for a word, with what today's breakdown finds in them (docs/japanese-quality.md 5). A line may
 * have been saved by an older version that cut it wrongly: the card, its history and the line all stay, but only a line that
 * says the word stands for it in an exercise. Reads only.
 */
export interface SavedWordLine {
  line: SavedLine;
  pieces: Piece[];
  says: 'says' | 'may' | 'no';
  /** The piece that is the word; null for a phrase of several. */
  piece: Piece | null;
}

/** Newest first. Broken down as Reels does it, where the line was saved from. */
export async function savedLinesOf(wordId: number): Promise<SavedWordLine[]> {
  const lines = await getSavedLines({ wordId });
  if (lines.length === 0) return [];
  const broken = await withSetPhrases(await correctedPieces(await breakDownTexts(lines.map((line) => line.text))));
  return lines.map((line, n) => ({ line, pieces: broken[n].pieces, ...lineSays(broken[n].pieces, wordId, broken[n].phrases.map((p) => p.word.id)) }));
}
