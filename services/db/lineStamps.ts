import { getDatabase } from './connection';
import { ensureSongHintsTable } from './songHints';
import { ensureSongTables } from './songs';
import { ensureSongTranslationTable } from './songTranslations';

/**
 * Fingerprints of what a lesson's Lines are read from (components/lesson/useLessonData.ts), so the slow reads run again
 * only when something changed. TEMP triggers count every insert, update and delete on this connection, the only one
 * that writes: a row's own times can't tell (songs have none, and a sync brings older ones). Nothing is kept in user.db;
 * a new connection starts from a new random number.
 */

export interface LineStamps {
  /** Saved lines and lesson notes: `getLessonLines`. */
  saved: string;
  /** Songs, their stored lines, translations and PC English: `getSongPatternLines`. */
  songs: string;
}

/** What is watched: the table, the column of `line_stamp` it moves, and the columns an update must touch (else any). */
const WATCHED: readonly { table: string; stamp: keyof LineStamps; columns?: string }[] = [
  { table: 'mined_sentences', stamp: 'saved' },
  { table: 'lesson_notes', stamp: 'saved' },
  // Not the video or its timing, which Reels sets while it plays: the lesson's lines show neither.
  { table: 'songs', stamp: 'songs', columns: 'artist, title, lrc, lines_json, dict_version' },
  { table: 'song_translations', stamp: 'songs' },
  { table: 'song_hints', stamp: 'songs' },
];

const SETUP = [
  'CREATE TEMP TABLE IF NOT EXISTS line_stamp (id INTEGER PRIMARY KEY, nonce INTEGER, saved INTEGER, songs INTEGER);',
  'INSERT OR IGNORE INTO temp.line_stamp VALUES (1, random() & 1073741823, 0, 0);',
  ...WATCHED.flatMap(({ table, stamp, columns }) =>
    ['INSERT', 'UPDATE', 'DELETE'].map((event) => {
      const on = event === 'UPDATE' && columns ? `UPDATE OF ${columns}` : event;
      return `CREATE TEMP TRIGGER IF NOT EXISTS stamp_${table}_${event.toLowerCase()} AFTER ${on} ON main.${table}
        BEGIN UPDATE line_stamp SET ${stamp} = ${stamp} + 1; END;`;
    }),
  ),
].join('\n');

export async function getLineStamps(): Promise<LineStamps> {
  // The song tables are made on demand, and a trigger needs its table.
  await ensureSongTables();
  await ensureSongTranslationTable();
  await ensureSongHintsTable();
  await getDatabase().execAsync(SETUP);
  const row = await getDatabase().getFirstAsync<{ nonce: number; saved: number; songs: number }>(
    'SELECT nonce, saved, songs FROM temp.line_stamp WHERE id = 1',
  );
  return { saved: `${row?.nonce}:${row?.saved}`, songs: `${row?.nonce}:${row?.songs}` };
}
