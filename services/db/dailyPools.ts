import type { DailyLevel } from '@/types/daily';
import { buildHiveIndex, generateHive, hiveCentre, type HiveIndex, type HivePuzzle } from '@/utils/daily/hive';
import {
  AUTO_SAMPLE,
  chooseAutoLevel,
  DAILY_LEVELS,
  inWordPool,
  type DailyKanji,
  type DailyWord,
  type LevelKnowledge,
} from '@/utils/daily/levels';
import { buildWadoIndex, generateWado, type WadoDay, type WadoIndex } from '@/utils/daily/wado';

import { getDatabase } from './connection';
import { knowledgeSql } from './wordStates';

/**
 * The daily games' pools (docs/daily-games.md 2.1, 8): every query here, the generators in utils/daily/ stay pure.
 * Each query has a full ORDER BY so the same puzzle comes out on every engine (expo-sqlite, the reader's WebAssembly,
 * node:sqlite). The pools only depend on dict.db, so they are loaded once and kept.
 */

interface WordRow {
  id: number;
  word: string;
  reading: string;
  jlpt: number | null;
  usage: number;
  coreRank: number | null;
  conjugation: string | null;
  pos: string | null;
  misc: string | null;
  gloss: string | null;
}

const WORD_COLUMNS = `w.id, w.word, w.reading, w.jlpt, w.usage, w.core_rank AS coreRank, w.conjugation,
  (SELECT json_group_array(DISTINCT p.value) FROM json_each(w.senses) s, json_each(s.value, '$.pos') p) AS pos,
  json_extract(w.senses, '$[0].misc') AS misc,
  json_extract(w.senses, '$[0].glosses[0]') AS gloss`;

const toDailyWord = (r: WordRow): DailyWord => ({
  id: r.id,
  word: r.word,
  reading: r.reading,
  jlpt: r.jlpt,
  usage: r.usage,
  coreRank: r.coreRank,
  conjugation: r.conjugation,
  pos: (JSON.parse(r.pos ?? '[]') as string[]).sort(),
  misc: JSON.parse(r.misc ?? '[]') as string[],
  gloss: r.gloss ?? '',
});

let commonWords: Promise<DailyWord[]> | null = null;
let jlptKanji: Promise<DailyKanji[]> | null = null;
const wadoIndexes = new Map<DailyLevel, Promise<WadoIndex>>();
const hiveIndexes = new Map<DailyLevel, Promise<HiveIndex>>();

/** Forgets the loaded pools (tests, or after dict.db is replaced). */
export function resetDailyPools(): void {
  commonWords = null;
  jlptKanji = null;
  wadoIndexes.clear();
  hiveIndexes.clear();
}

/** Every common word (`words.common = 1`), by id. The games filter them per level (utils/daily/levels.ts). */
export function getDailyWords(): Promise<DailyWord[]> {
  commonWords ??= getDatabase()
    .getAllAsync<WordRow>(`SELECT ${WORD_COLUMNS} FROM words w WHERE w.common = 1 ORDER BY w.id`)
    .then((rows) => rows.map(toDailyWord));
  return commonWords;
}

/** Every JLPT kanji, by code point. */
export function getDailyKanji(): Promise<DailyKanji[]> {
  jlptKanji ??= getDatabase()
    .getAllAsync<{ id: number; literal: string; jlpt: number; onyomi: string; kunyomi: string; meanings: string }>(
      'SELECT id, literal, jlpt, onyomi, kunyomi, meanings FROM kanji WHERE jlpt IS NOT NULL ORDER BY id',
    )
    .then((rows) =>
      rows.map((r) => ({
        id: r.id,
        literal: r.literal,
        jlpt: r.jlpt,
        onyomi: JSON.parse(r.onyomi) as string[],
        kunyomi: JSON.parse(r.kunyomi) as string[],
        meanings: JSON.parse(r.meanings) as string[],
      })),
    );
  return jlptKanji;
}

/** Every word (less common ones too) written with a kanji, by id: the candidates for Hive's ✦ bonus words. */
async function wordsWithKanji(kanjiId: number): Promise<DailyWord[]> {
  const rows = await getDatabase().getAllAsync<WordRow>(
    `SELECT ${WORD_COLUMNS} FROM word_kanji wk JOIN words w ON w.id = wk.word_id WHERE wk.kanji_id = ? ORDER BY w.id`,
    kanjiId,
  );
  return rows.map(toDailyWord);
}

function cached<T>(map: Map<DailyLevel, Promise<T>>, level: DailyLevel, build: () => Promise<T>): Promise<T> {
  let value = map.get(level);
  if (!value) map.set(level, (value = build()));
  return value;
}

export function getWadoIndex(level: DailyLevel): Promise<WadoIndex> {
  return cached(wadoIndexes, level, async () => buildWadoIndex(await getDailyWords(), await getDailyKanji(), level));
}

export function getHiveIndex(level: DailyLevel): Promise<HiveIndex> {
  return cached(hiveIndexes, level, async () => buildHiveIndex(await getDailyWords(), await getDailyKanji(), level));
}

/** The day's three Wadō puzzles at a level, easy to hard. */
export async function getWadoDay(day: string, level: DailyLevel): Promise<WadoDay> {
  return generateWado(await getWadoIndex(level), day);
}

/** The day's hive at a level (null only if the level has no hive at all). */
export async function getHivePuzzle(day: string, level: DailyLevel): Promise<HivePuzzle | null> {
  const index = await getHiveIndex(level);
  const centre = hiveCentre(index, day);
  if (centre === null) return null;
  return generateHive(index, day, await wordsWithKanji(centre.codePointAt(0)!));
}

/** How much of each level's core words (its most used words at exactly that level) the learner knows or is learning. */
export async function getLevelKnowledge(): Promise<LevelKnowledge[]> {
  const words = await getDailyWords();
  const result: LevelKnowledge[] = [];
  for (const level of DAILY_LEVELS) {
    const core = words
      .filter((w) => w.jlpt === level && inWordPool(w, level))
      .sort((a, b) => b.usage - a.usage || a.id - b.id)
      .slice(0, AUTO_SAMPLE)
      .map((w) => w.id);
    const row = await getDatabase().getFirstAsync<{ known: number }>(
      `SELECT COUNT(*) AS known FROM json_each(?) WHERE ${knowledgeSql('value')} <> 'new'`,
      JSON.stringify(core),
    );
    result.push({ level, known: row?.known ?? 0, total: core.length });
  }
  return result;
}

/** Auto (docs/daily-games.md 2): the lowest level where under 70% of the core words are known or being learned. */
export async function getAutoLevel(): Promise<DailyLevel> {
  return chooseAutoLevel(await getLevelKnowledge());
}
