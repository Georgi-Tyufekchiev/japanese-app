import type { KanjiRow, WordRow } from '@/types/kanji';
import type { ClozeItem, CompoundItem } from '@/types/review';
import { buildChoices, compoundSteps, maskInSentence, shuffle } from '@/utils/drills';

import { getDatabase } from './database';
import { KANJI_WITH_PROGRESS, toKanji, toWord } from './queries';

/** Drills sample from this many of the most common eligible words, so they stay useful vocabulary. */
const CANDIDATE_POOL = 400;
const SENTENCE_MAX_LENGTH = 40;

async function getKanjiRows(ids: number[]): Promise<KanjiRow[]> {
  return getDatabase().getAllAsync<KanjiRow>(
    `SELECT k.*, wp.box AS leitner_box FROM ${KANJI_WITH_PROGRESS} WHERE k.id IN (SELECT value FROM json_each(?))`,
    JSON.stringify(ids),
  );
}

/**
 * Words of two or more kanji, all of which the learner has started writing, for the compound drill.
 * Sampled at random from the most common such words.
 */
export async function getCompoundDrill(count: number): Promise<CompoundItem[]> {
  const db = getDatabase();
  const candidates = await db.getAllAsync<WordRow>(
    `SELECT w.* FROM words w
      WHERE w.id IN (
        SELECT wk.word_id
          FROM word_kanji wk
          LEFT JOIN writing_progress wp ON wp.kanji_id = wk.kanji_id
         GROUP BY wk.word_id
        HAVING COUNT(*) >= 2 AND COUNT(wp.kanji_id) = COUNT(*)
      )
      ORDER BY w.rank, w.id
      LIMIT ?`,
    CANDIDATE_POOL,
  );
  if (candidates.length === 0) return [];

  const links = await db.getAllAsync<{ word_id: number; kanji_id: number; literal: string }>(
    `SELECT wk.word_id, wk.kanji_id, k.literal
       FROM word_kanji wk JOIN kanji k ON k.id = wk.kanji_id
      WHERE wk.word_id IN (SELECT value FROM json_each(?))`,
    JSON.stringify(candidates.map((w) => w.id)),
  );
  const literalsByWord = new Map<number, Set<string>>();
  for (const link of links) {
    const set = literalsByWord.get(link.word_id) ?? new Set<string>();
    set.add(link.literal);
    literalsByWord.set(link.word_id, set);
  }

  // Skip words that also contain a kanji outside the dictionary: it could not be drawn.
  const chosen = shuffle(candidates)
    .filter((w) => compoundSteps(w.word, literalsByWord.get(w.id) ?? new Set()) !== null)
    .slice(0, count);
  const kanjiIds = [...new Set(links.filter((l) => chosen.some((w) => w.id === l.word_id)).map((l) => l.kanji_id))];
  const kanji = (await getKanjiRows(kanjiIds)).map(toKanji);
  const byLiteral = new Map(kanji.map((k) => [k.literal, k]));

  return chosen.map((row) => ({
    word: toWord(row),
    kanji: [...(literalsByWord.get(row.id) ?? [])].flatMap((literal) => byLiteral.get(literal) ?? []),
  }));
}

/**
 * Cloze questions: a common word containing a kanji the learner has started, with that kanji hidden
 * (in an example sentence when one is short enough). Each kanji and each word appears at most once.
 */
export async function getClozeDrill(count: number): Promise<ClozeItem[]> {
  const db = getDatabase();
  const pairs = await db.getAllAsync<{ word_id: number; kanji_id: number }>(
    `SELECT wk.word_id, wk.kanji_id
       FROM word_kanji wk
       JOIN writing_progress wp ON wp.kanji_id = wk.kanji_id
       JOIN words w ON w.id = wk.word_id
      WHERE length(w.word) >= 2
      ORDER BY w.rank, w.id
      LIMIT ?`,
    CANDIDATE_POOL,
  );

  const usedWords = new Set<number>();
  const usedKanji = new Set<number>();
  const picked: { word_id: number; kanji_id: number }[] = [];
  for (const pair of shuffle(pairs)) {
    if (picked.length >= count) break;
    if (usedWords.has(pair.word_id) || usedKanji.has(pair.kanji_id)) continue;
    usedWords.add(pair.word_id);
    usedKanji.add(pair.kanji_id);
    picked.push(pair);
  }
  if (picked.length === 0) return [];

  const [wordRows, targetRows] = await Promise.all([
    db.getAllAsync<WordRow>(
      'SELECT * FROM words WHERE id IN (SELECT value FROM json_each(?))',
      JSON.stringify(picked.map((p) => p.word_id)),
    ),
    getKanjiRows(picked.map((p) => p.kanji_id)),
  ]);
  const words = new Map(wordRows.map((row) => [row.id, toWord(row)]));
  const targets = new Map(targetRows.map((row) => [row.id, toKanji(row)]));

  const lookalikeIds = [...new Set([...targets.values()].flatMap((k) => k.lookalikeIds))];
  const lookalikeLiterals = new Map(
    (
      await db.getAllAsync<{ id: number; literal: string }>(
        'SELECT id, literal FROM kanji WHERE id IN (SELECT value FROM json_each(?))',
        JSON.stringify(lookalikeIds),
      )
    ).map((row) => [row.id, row.literal]),
  );

  const items: ClozeItem[] = [];
  for (const pair of picked) {
    const word = words.get(pair.word_id);
    const target = targets.get(pair.kanji_id);
    if (!word || !target) continue;
    const lookalikes = target.lookalikeIds.flatMap((id) => lookalikeLiterals.get(id) ?? []);
    // Fillers in case there are few lookalikes: same radical first, then same JLPT level.
    const fillers = await db.getAllAsync<{ literal: string }>(
      `SELECT literal FROM kanji
        WHERE id <> ?
        ORDER BY (radical = ?) DESC, (jlpt IS ?) DESC, random()
        LIMIT 6`,
      target.id,
      target.radical,
      target.jlpt,
    );
    const sentence = await db.getFirstAsync<{ japanese: string; english: string; surface: string }>(
      `SELECT s.japanese, s.english, sw.surface
         FROM sentence_words sw JOIN sentences s ON s.id = sw.sentence_id
        WHERE sw.word_id = ? AND length(s.japanese) <= ? AND instr(sw.surface, ?) > 0
        ORDER BY random()
        LIMIT 1`,
      word.id,
      SENTENCE_MAX_LENGTH,
      target.literal,
    );
    const masked = sentence ? maskInSentence(sentence.japanese, sentence.surface, target.literal) : null;
    items.push({
      word,
      target,
      sentence: masked && sentence ? { masked, english: sentence.english } : null,
      choices: buildChoices(target.literal, lookalikes, fillers.map((f) => f.literal)),
    });
  }
  return items;
}
