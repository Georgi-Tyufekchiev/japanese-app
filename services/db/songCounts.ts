import type { FuriganaSegment, WordKnowledge } from '@/types/kanji';
import { getPattern } from '@/utils/grammarPatterns';
import { grammarMet } from '@/utils/exampleRanking';
import { countSong, totalCounts, type MetCount, type MetItem, type MetKind, type SongCounts } from '@/utils/songCounts';

import { getDatabase } from './connection';
import { getWordsByIds } from './dailyWords';
import { getGrammarSettings } from './grammarSettings';
import { getKanjiSummaries } from './queries';
import { loadReelSong } from './songImport';
import { ensureSongTables } from './songs';
import { getWordKnowledge, KNOWN_STABILITY } from './wordStates';

/**
 * The figures of the learner's own songs (docs/stats.md, "In your songs"). Each song is counted once and its counts kept
 * in memory until its stored lines change; what the learner knows is read anew every time.
 */

/** The writing box from which a kanji counts as known: Confident. */
const KNOWN_BOX = 3;

export type SongCountsData = Record<MetKind, MetItem[]>;

const counted = new Map<number, { print: string; counts: SongCounts }>();
let running: Promise<SongCounts[]> | null = null;

export async function hasSongs(): Promise<boolean> {
  await ensureSongTables();
  return (await getDatabase().getFirstAsync('SELECT 1 AS one FROM songs LIMIT 1')) !== null;
}

/** What changes when a song's stored lines do, without reading them. */
async function fingerprints(songId?: number): Promise<{ id: number; print: string }[]> {
  return getDatabase().getAllAsync<{ id: number; print: string }>(
    `SELECT id, COALESCE(dict_version, '') || '/' || COALESCE(length(lines_json), '') || '/' || lrclib_id AS print
       FROM songs ${songId === undefined ? '' : 'WHERE id = ?'} ORDER BY id`,
    ...(songId === undefined ? [] : [songId]),
  );
}

/** One song after another, with room for a touch in between; a song that fails is left out. */
async function countSongs(): Promise<SongCounts[]> {
  await ensureSongTables();
  const out: SongCounts[] = [];
  let loaded = false;
  for (const { id, print } of await fingerprints()) {
    let entry = counted.get(id);
    if (entry?.print !== print) {
      if (loaded) await new Promise((resolve) => setTimeout(resolve, 0));
      loaded = true;
      try {
        const song = await loadReelSong(id);
        if (!song) continue;
        // Loading can make the lines again, so the print is taken after it.
        entry = { print: (await fingerprints(id))[0]?.print ?? print, counts: countSong(song.lines) };
        counted.set(id, entry);
      } catch (e) {
        console.warn('A song was not counted', e);
        continue;
      }
    }
    out.push(entry.counts);
  }
  return out;
}

/** Known: its flashcard is held for weeks, or it is written up to Confident. A kanji the dictionary lacks is left out. */
async function kanjiKnowledge(literals: readonly string[]): Promise<Map<string, WordKnowledge>> {
  const card = `SELECT 1 FROM srs_cards c WHERE c.kind = 'kanji' AND c.ref_id = k.id`;
  const box = `SELECT 1 FROM writing_progress w WHERE w.kanji_id = k.id`;
  const rows = await getDatabase().getAllAsync<{ literal: string; state: WordKnowledge }>(
    `SELECT k.literal AS literal,
            CASE WHEN EXISTS (${card} AND c.stability >= ${KNOWN_STABILITY}) OR EXISTS (${box} AND w.box >= ${KNOWN_BOX}) THEN 'known'
                 WHEN EXISTS (${card}) OR EXISTS (${box}) THEN 'learning'
                 ELSE 'new' END AS state
       FROM json_each(?) j JOIN kanji k ON k.literal = j.value`,
    JSON.stringify(literals),
  );
  return new Map(rows.map((r) => [r.literal, r.state]));
}

/** Each kind's items, the most met first, with what the learner knows of them now; null without songs. */
export async function loadSongCounts(): Promise<SongCountsData | null> {
  if (!(await hasSongs())) return null;
  // Two calls at once share one count.
  running ??= countSongs().finally(() => {
    running = null;
  });
  const totals = totalCounts(await running);
  const [kanji, words, { lesson }] = await Promise.all([
    kanjiKnowledge(totals.kanji.map((i) => i.key)),
    getWordKnowledge(totals.words.map((i) => Number(i.key))),
    getGrammarSettings(),
  ]);
  const withState = (items: MetCount[], state: (key: string) => WordKnowledge | undefined): MetItem[] =>
    items.flatMap((item) => {
      const found = state(item.key);
      return found ? [{ ...item, state: found }] : [];
    });
  return {
    kanji: withState(totals.kanji, (key) => kanji.get(key)),
    words: withState(totals.words, (key) => words.get(Number(key)) ?? 'new'),
    grammar: withState(totals.grammar, (key) => {
      const pattern = getPattern(key);
      return pattern && (grammarMet(pattern, lesson) ? 'known' : 'new');
    }),
  };
}

export type MetDetail =
  | { kind: 'kanji'; key: string; literal: string; meaning: string }
  | { kind: 'words'; key: string; word: string; furigana: FuriganaSegment[]; meaning: string }
  | { kind: 'grammar'; key: string; title: string; meaning: string };

/** What the rows show of these items, by key; one the dictionary or the patterns lack is missing. */
export async function describeMet(kind: MetKind, keys: readonly string[]): Promise<Map<string, MetDetail>> {
  let details: MetDetail[];
  if (kind === 'kanji') {
    details = (await getKanjiSummaries([...keys])).map((k) => ({
      kind,
      key: k.literal,
      literal: k.literal,
      meaning: k.meanings.slice(0, 2).join(', '),
    }));
  } else if (kind === 'words') {
    details = (await getWordsByIds(keys.map(Number))).map((w) => ({
      kind,
      key: String(w.id),
      word: w.word,
      furigana: w.furigana,
      meaning: w.senses[0]?.glosses.slice(0, 2).join('; ') ?? '',
    }));
  } else {
    details = keys.flatMap((key) => {
      const pattern = getPattern(key);
      return pattern ? [{ kind, key, title: pattern.title, meaning: pattern.meaning }] : [];
    });
  }
  return new Map(details.map((d) => [d.key, d]));
}
