import type { ExampleSentence, KanjiRow, Word, WordRow } from '@/types/kanji';
import {
  DEFAULT_DRILL_SETTINGS,
  DRILL_DIFFICULTIES,
  type ClozeItem,
  type CompoundItem,
  type DrillDifficulty,
  type DrillSettings,
  type ListeningItem,
  type ReadingItem,
} from '@/types/review';
import {
  alternativeReadings,
  buildChoices,
  compoundSteps,
  extractKanji,
  maskInSentence,
  shuffle,
  type KanjiReadings,
} from '@/utils/drills';
import { EXAMPLE_BAND, notAiSql } from '@/utils/exampleRanking';

import { getDatabase } from './connection';
import { rankSentences } from './examples';
import { KANJI_WITH_PROGRESS, toKanji, toWord } from './queries';
import { getSavedLines } from './savedLines';
import { readSettingObject, writeSettingObject } from './settings';

const SETTINGS_KEY = 'drills';

export async function getDrillSettings(): Promise<DrillSettings> {
  const stored = await readSettingObject(SETTINGS_KEY);
  const difficulty = DRILL_DIFFICULTIES.find((d) => d === stored.difficulty);
  return { difficulty: difficulty ?? DEFAULT_DRILL_SETTINGS.difficulty };
}

export async function updateDrillSettings(changes: Partial<DrillSettings>): Promise<DrillSettings> {
  const next = { ...(await getDrillSettings()), ...changes };
  await writeSettingObject(SETTINGS_KEY, next);
  return next;
}

/**
 * Which words a drill samples from, per difficulty. Words are always made of kanji the learner has
 * started; easier levels prefer N5 words (word JLPT = its hardest kanji), short words and kanji in
 * higher boxes, and sample from a smaller pool so the beginner words actually come up.
 */
const WORD_POOL: Record<DrillDifficulty, { order: string; size: number; maxLength: number }> = {
  easy: { order: 'w.jlpt IS NULL, w.jlpt DESC, length(w.word), strength DESC, w.rank', size: 60, maxLength: 3 },
  normal: { order: 'w.jlpt IS NULL, w.jlpt DESC, w.rank, w.id', size: 200, maxLength: 6 },
  hard: { order: 'w.rank, w.id', size: 400, maxLength: 99 },
};

/** Sentences for the cloze drill: length, and which kanji they may contain besides the answer's word. */
const SENTENCES: Record<DrillDifficulty, { maxLength: number; kanji: 'started' | 'started-or-n4' | 'any' }> = {
  easy: { maxLength: 25, kanji: 'started' },
  normal: { maxLength: 40, kanji: 'started-or-n4' },
  hard: { maxLength: 40, kanji: 'any' },
};

async function getKanjiRows(ids: number[]): Promise<KanjiRow[]> {
  return getDatabase().getAllAsync<KanjiRow>(
    `SELECT k.*, wp.box AS leitner_box FROM ${KANJI_WITH_PROGRESS} WHERE k.id IN (SELECT value FROM json_each(?))`,
    JSON.stringify(ids),
  );
}

/**
 * Words with at least `minKanji` kanji, all of which the learner has started, chosen by difficulty
 * (see WORD_POOL). The pool the word drills sample from.
 */
async function getStartedWordPool(difficulty: DrillDifficulty, minKanji: number): Promise<WordRow[]> {
  const pool = WORD_POOL[difficulty];
  return getDatabase().getAllAsync<WordRow>(
    `SELECT w.* FROM words w
       JOIN (
         SELECT wk.word_id, MIN(wp.box) AS strength
           FROM word_kanji wk
           LEFT JOIN writing_progress wp ON wp.kanji_id = wk.kanji_id
          GROUP BY wk.word_id
         HAVING COUNT(*) >= ? AND COUNT(wp.kanji_id) = COUNT(*)
       ) e ON e.word_id = w.id
      WHERE w.common = 1 AND length(w.word) <= ?
      ORDER BY ${pool.order}
      LIMIT ?`,
    minKanji,
    pool.maxLength,
    pool.size,
  );
}

/**
 * Words written only with kanji and hiragana. Katakana or digits (アメリカ人, ２月) would give the
 * answer away among hiragana readings, so the reading and listening drills skip them.
 */
const KANJI_AND_HIRAGANA = /^[\p{Script=Han}々ぁ-ゖ]+$/u;

/** Kana length difference, for preferring distractors that look like the answer. */
function lengthGap(a: string, b: string): number {
  return Math.abs(Array.from(a).length - Array.from(b).length);
}

/**
 * Reading questions: a word made of started kanji and four readings. Distractors on easy are other
 * words' readings of similar length; on normal one of them reads a kanji of the word another way
 * (学生: がくしょう); on hard all of them do where possible.
 */
export async function getReadingDrill(count: number, difficulty: DrillDifficulty = 'hard'): Promise<ReadingItem[]> {
  const pool = (await getStartedWordPool(difficulty, 1)).map(toWord).filter((w) => KANJI_AND_HIRAGANA.test(w.word));
  if (pool.length === 0) return [];
  const chosen = shuffle(pool).slice(0, count);

  const literals = [...new Set(chosen.flatMap((w) => extractKanji(w.word)))];
  const kanjiRows = await getDatabase().getAllAsync<{ literal: string; onyomi: string; kunyomi: string }>(
    'SELECT literal, onyomi, kunyomi FROM kanji WHERE literal IN (SELECT value FROM json_each(?))',
    JSON.stringify(literals),
  );
  const readings = new Map<string, KanjiReadings>(
    kanjiRows.map((row) => [row.literal, { onyomi: JSON.parse(row.onyomi), kunyomi: JSON.parse(row.kunyomi) }]),
  );
  const otherReadings = [...new Set(pool.map((w) => w.reading))];

  return chosen.map((word) => {
    const alternatives = shuffle(alternativeReadings(word.furigana, readings, word.reading));
    const others = shuffle(otherReadings.filter((r) => r !== word.reading)).sort(
      (a, b) => lengthGap(a, word.reading) - lengthGap(b, word.reading),
    );
    const built = difficulty === 'hard' ? alternatives : difficulty === 'normal' ? alternatives.slice(0, 1) : [];
    return { word, choices: buildChoices(word.reading, built, others) };
  });
}

/**
 * Listening questions: a word made of started kanji, spoken, among three other written words. On hard
 * the others share a kanji or the first sound with it; on normal they are similar in length.
 */
export async function getListeningDrill(count: number, difficulty: DrillDifficulty = 'hard'): Promise<ListeningItem[]> {
  const pool = (await getStartedWordPool(difficulty, 1)).map(toWord).filter((w) => KANJI_AND_HIRAGANA.test(w.word));
  if (pool.length < 4) return [];
  const chosen = shuffle(pool).slice(0, count);
  return chosen.map((word) => {
    const kanji = new Set(extractKanji(word.word));
    const similarity = (other: (typeof pool)[number]) =>
      difficulty === 'easy'
        ? 0
        : (difficulty === 'hard' && extractKanji(other.word).some((k) => kanji.has(k)) ? -2 : 0) +
          (difficulty === 'hard' && other.reading[0] === word.reading[0] ? -1 : 0) +
          lengthGap(other.reading, word.reading);
    // Homophones (same reading) or homographs (same spelling, e.g. 本 ほん / もと) would make the
    // question unanswerable, so every choice has its own reading and spelling.
    const readingsSeen = new Set([word.reading]);
    const spellingsSeen = new Set([word.word]);
    const others = shuffle(pool)
      .sort((a, b) => similarity(a) - similarity(b))
      .filter((w) => {
        if (readingsSeen.has(w.reading) || spellingsSeen.has(w.word)) return false;
        readingsSeen.add(w.reading);
        spellingsSeen.add(w.word);
        return true;
      });
    const byId = new Map([word, ...others].map((w) => [String(w.id), w]));
    const ids = buildChoices(String(word.id), [], others.map((w) => String(w.id)));
    return { word, choices: ids.flatMap((id) => byId.get(id) ?? []) };
  });
}

/**
 * Words of two or more kanji, all of which the learner has started writing, for the compound drill.
 * Sampled at random from a pool chosen by difficulty (see WORD_POOL).
 */
export async function getCompoundDrill(count: number, difficulty: DrillDifficulty = 'hard'): Promise<CompoundItem[]> {
  const db = getDatabase();
  const candidates = await getStartedWordPool(difficulty, 2);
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

/** Sentences considered per cloze question, and how many of the best the question is picked from at random. */
const CLOZE_CANDIDATES = 24;
const CLOZE_BEST = 10;

/**
 * The sentence for a cloze question about `word` with `literal` hidden (docs/example-sentences.md 5): a line the
 * learner saved for the word when its written form is in it, else one of the word's stored sentences that holds the
 * kanji in its surface, is short enough and has only allowed kanji, ranked by the shared rule (the length band, the
 * fewest unknown words and unstarted kanji, quality) and picked at random among the best ten.
 */
async function chooseClozeSentence(
  word: Word,
  literal: string,
  maxLength: number,
  allowedKanji: ReadonlySet<string> | null,
): Promise<{ japanese: string; english: string; surface: string } | null> {
  const allowed = (text: string) => !allowedKanji || extractKanji(text).every((k) => allowedKanji.has(k));
  const saved = (await getSavedLines({ wordId: word.id })).find(
    (line) =>
      line.text.length <= maxLength &&
      line.text.includes(word.word) &&
      word.word.includes(literal) &&
      !/[[\]]/.test(line.text) &&
      allowed(line.text),
  );
  if (saved) return { japanese: saved.text, english: saved.translation, surface: word.word };

  const rows = await getDatabase().getAllAsync<ExampleSentence>(
    `SELECT s.id, s.japanese, s.english, s.quality, sw.surface
       FROM sentence_words sw JOIN sentences s ON s.id = sw.sentence_id
      WHERE sw.word_id = ? AND length(s.japanese) <= ? AND instr(sw.surface, ?) > 0 AND ${notAiSql('s')}
      ORDER BY (length(s.japanese) BETWEEN ? AND ?) DESC, s.quality DESC, abs(length(s.japanese) - ?), s.id
      LIMIT ?`,
    word.id,
    maxLength,
    literal,
    EXAMPLE_BAND.min,
    Math.min(EXAMPLE_BAND.max, maxLength),
    EXAMPLE_BAND.target,
    CLOZE_CANDIDATES,
  );
  const readable = rows.filter((row) => allowed(row.japanese));
  if (readable.length === 0) return null;
  const { ranked } = await rankSentences(readable, { wordId: word.id, bandMax: Math.min(EXAMPLE_BAND.max, maxLength) });
  const [pick] = shuffle(ranked.slice(0, CLOZE_BEST));
  return pick ? pick.sentence : null;
}

/**
 * Cloze questions: a common word containing a kanji the learner has started, with that kanji hidden
 * (in an example sentence when a simple enough one exists). Each kanji and each word appears at most
 * once. Distractors: lookalikes on hard, one lookalike on normal, different-looking kanji you have
 * started on easy.
 */
export async function getClozeDrill(count: number, difficulty: DrillDifficulty = 'hard'): Promise<ClozeItem[]> {
  const db = getDatabase();
  const pool = WORD_POOL[difficulty];
  const pairs = await db.getAllAsync<{ word_id: number; kanji_id: number }>(
    `SELECT wk.word_id, wk.kanji_id
       FROM word_kanji wk
       JOIN writing_progress wp ON wp.kanji_id = wk.kanji_id
       JOIN words w ON w.id = wk.word_id
      WHERE w.common = 1 AND length(w.word) BETWEEN 2 AND ?
      ORDER BY ${pool.order.replace('strength', 'wp.box')}
      LIMIT ?`,
    pool.maxLength,
    pool.size,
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

  // Kanji a sentence may contain at this difficulty (null = any).
  const sentenceRule = SENTENCES[difficulty];
  const allowedKanji =
    sentenceRule.kanji === 'any'
      ? null
      : new Set(
          (
            await db.getAllAsync<{ literal: string }>(
              `SELECT k.literal FROM ${KANJI_WITH_PROGRESS}
                WHERE wp.kanji_id IS NOT NULL ${sentenceRule.kanji === 'started-or-n4' ? 'OR k.jlpt >= 4' : ''}`,
            )
          ).map((row) => row.literal),
        );

  const items: ClozeItem[] = [];
  for (const pair of picked) {
    const word = words.get(pair.word_id);
    const target = targets.get(pair.kanji_id);
    if (!word || !target) continue;
    const allLookalikes = target.lookalikeIds.flatMap((id) => lookalikeLiterals.get(id) ?? []);
    const lookalikes = difficulty === 'hard' ? allLookalikes : difficulty === 'normal' ? allLookalikes.slice(0, 1) : [];
    // Hard fills up with similar kanji (same radical, same level); easier levels with kanji that look
    // different (another radical, not a lookalike), preferring ones the learner has started.
    const fillers =
      difficulty === 'hard'
        ? await db.getAllAsync<{ literal: string }>(
            `SELECT literal FROM kanji
              WHERE id <> ?
              ORDER BY (radical = ?) DESC, (jlpt IS ?) DESC, random()
              LIMIT 6`,
            target.id,
            target.radical,
            target.jlpt,
          )
        : await db.getAllAsync<{ literal: string }>(
            `SELECT k.literal FROM ${KANJI_WITH_PROGRESS}
              WHERE k.id <> ? AND k.radical <> ? AND k.id NOT IN (SELECT value FROM json_each(?))
              ORDER BY (wp.kanji_id IS NOT NULL) DESC, (k.jlpt IS ?) DESC, random()
              LIMIT 6`,
            target.id,
            target.radical,
            JSON.stringify(target.lookalikeIds),
            target.jlpt,
          );
    const sentence = await chooseClozeSentence(word, target.literal, sentenceRule.maxLength, allowedKanji);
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
