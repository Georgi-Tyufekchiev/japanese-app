import type { ExampleSentence } from '@/types/kanji';
import type { SavedLine } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';

import { breakDownText, breakDownTexts } from './breakdown';
import { getDatabase } from './connection';
import { getSavedLines } from './savedLines';
import { getWordKnowledge } from './wordStates';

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
 * else of the word's sentences the one the learner can read most of: the fewest other words they can't read yet (new,
 * not learning or known, and written with a kanji they haven't started), then the fewest such kanji, then the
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
  const unstarted = (text: string) =>
    Array.from(text).filter((ch) => KANJI.test(ch) && !started.has(ch.codePointAt(0) ?? 0)).length;
  const broken = await breakDownTexts(sentences.map((s) => s.japanese));
  const others = broken.map((b) =>
    b.pieces.flatMap((p) => (p.kind === 'word' && p.match.word.id !== wordId && unstarted(p.text) > 0 ? [p.match.word.id] : [])),
  );
  const knowledge = await getWordKnowledge(others.flat());
  const ranked = sentences.map((sentence, i) => ({
    sentence,
    pieces: broken[i].pieces,
    unknown: others[i].filter((id) => knowledge.get(id) === 'new').length,
    unstarted: unstarted(sentence.japanese),
  }));
  ranked.sort(
    (a, b) =>
      a.unknown - b.unknown || a.unstarted - b.unstarted || a.sentence.japanese.length - b.sentence.japanese.length,
  );
  const [{ sentence, pieces }] = ranked;
  return { sentence, pieces };
}
