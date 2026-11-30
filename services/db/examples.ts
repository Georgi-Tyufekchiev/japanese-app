import { localDateString } from '@/services/srs/dates';
import type { ExampleSentence } from '@/types/kanji';
import {
  lookupWordIds,
  pickForCard,
  rankExamples,
  type ExampleCandidate,
  type LearnerView,
  type RankOptions,
} from '@/utils/exampleRanking';
import type { Piece } from '@/utils/sentence';

import { breakDownCorpus } from './breakdown';
import { getDatabase } from './connection';
import { GRAMMAR_SETTINGS_KEY, grammarLesson } from './grammarSettings';
import { getSentencesForWord } from './queries';
import { parseSettingObject } from './settings';
import { getWordKnowledge } from './wordStates';

/**
 * The shared, learner-aware choice of example sentences (docs/example-sentences.md 5): which words the learner can
 * read, which kanji they have started, and the candidates broken down and ranked by `utils/exampleRanking.ts`.
 * Shared code: the phone and Onigi Reader call the same functions.
 */

/** How many of a word's sentences are ranked (the ETL keeps up to 12 for the common words). */
export const WORD_CANDIDATES = 12;

/**
 * What the learner knows about the words in question, which kanji they have started and their lesson (the `grammar`
 * setting): two statements, the kanji and the lesson read together.
 */
export async function getLearnerView(wordIds: readonly number[]): Promise<LearnerView> {
  const [knowledge, row] = await Promise.all([
    getWordKnowledge(wordIds),
    getDatabase().getFirstAsync<{ started: string; grammar: string | null }>(
      `SELECT (SELECT json_group_array(kanji_id) FROM writing_progress) AS started,
              (SELECT value FROM settings WHERE key = ?) AS grammar`,
      GRAMMAR_SETTINGS_KEY,
    ),
  ]);
  const started: unknown = JSON.parse(row?.started ?? '[]');
  return {
    knowledge,
    startedKanji: new Set(Array.isArray(started) ? started.filter((id): id is number => typeof id === 'number') : []),
    lesson: grammarLesson(parseSettingObject(row?.grammar ?? null)),
  };
}

/**
 * Ranks lines for the learner: one knowledge query over the words that can be unknown (`lookupWordIds`), one read
 * of the started kanji and the lesson.
 * `lines` must carry their breakdown (`pieces`); `extraWordIds` are added to the knowledge query (the word itself).
 */
export async function rankForLearner<T extends ExampleCandidate>(
  lines: readonly T[],
  options: RankOptions = {},
  extraWordIds: readonly number[] = [],
): Promise<{ ranked: T[]; view: LearnerView }> {
  const ids = [...extraWordIds, ...lines.flatMap((line) => lookupWordIds(line.pieces, options.exceptWordId))];
  const view = await getLearnerView(ids);
  return { ranked: rankExamples(lines, view, options), view };
}

/** A sentence of the corpus with its breakdown. */
export interface RankedSentence extends ExampleCandidate {
  sentence: ExampleSentence;
  pieces: Piece[];
}

/**
 * The given corpus sentences of a word, broken down and ranked for the learner (best first, near-duplicates
 * collapsed); `known` says whether the word itself is known.
 */
export async function rankSentences(
  sentences: readonly ExampleSentence[],
  options: { wordId?: number; bandMax?: number } = {},
): Promise<{ ranked: RankedSentence[]; known: boolean }> {
  if (sentences.length === 0) return { ranked: [], known: false };
  // Kept per database once broken down; only the pieces are used, so the kanji boxes are not read again.
  const broken = await breakDownCorpus(sentences, { kanjiBoxes: false });
  const lines: RankedSentence[] = sentences.map((sentence, i) => ({
    id: sentence.id,
    japanese: sentence.japanese,
    quality: sentence.quality,
    sentence,
    pieces: broken[i].pieces,
  }));
  const { ranked, view } = await rankForLearner(
    lines,
    { exceptWordId: options.wordId, bandMax: options.bandMax },
    options.wordId === undefined ? [] : [options.wordId],
  );
  return { ranked, known: options.wordId !== undefined && view.knowledge.get(options.wordId) === 'known' };
}

/** The sentence a word card's back shows: the best, or (a known word) one of the best three by day. */
export async function chooseCardSentence(
  sentences: readonly ExampleSentence[],
  wordId: number | undefined,
  now: Date,
): Promise<RankedSentence | null> {
  const { ranked, known } = await rankSentences(sentences, { wordId });
  return pickForCard(ranked, wordId, known, localDateString(now));
}

/** A sentence for a word, with where the word is in it. */
export interface WordExample {
  sentence: ExampleSentence;
  /** The sentence broken down, for furigana over every word. */
  pieces: Piece[];
  /** Indexes into `pieces` of the word itself (empty when the breakdown split it differently). */
  highlight: number[];
}

/**
 * The best `limit` example sentences of a word for this learner: its stored sentences (up to 12), the ones in the
 * 8-30 character band first, then the fewest hurdles (unknown words, grammar beyond the lesson) and unstarted kanji,
 * then `quality`. The same for the same learner state, so a word's example can be learnt; it changes as the learner
 * learns words and moves on through the lessons.
 */
export async function getWordExamples(wordId: number, limit = 5): Promise<WordExample[]> {
  const sentences = await getSentencesForWord(wordId, WORD_CANDIDATES);
  const { ranked } = await rankSentences(sentences, { wordId });
  return ranked.slice(0, limit).map(({ sentence, pieces }) => ({
    sentence,
    pieces,
    highlight: pieces.flatMap((p, i) => (p.kind === 'word' && p.match.word.id === wordId ? [i] : [])),
  }));
}
