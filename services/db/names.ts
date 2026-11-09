import type { Database } from '@/services/db/dbTypes';
import type { NameInfo } from '@/utils/sentence';

/**
 * People's names (JMnedict) for the breakdown, read from an attached database `names` (scripts/etl/build-names-db.js).
 * Only Onigi Reader attaches it (docs/pc-sources.md V11); without it `lookupNames` finds nothing and the breakdown is
 * the plain one.
 */

/** The table layout this code reads (meta.schema of names.db). */
const NAMES_SCHEMA = 1;
/** What a name can be written as: 2-6 kanji, or a katakana run (scripts/etl/names.js). */
const NAME_SPELLING = /^(?:[\p{Script=Han}々]{2,6}|[ァ-ヶー]{2,12})$/u;

const attached = new WeakMap<Database, Promise<boolean>>();

/** Whether a names database of this layout is attached to the database. */
export function hasNames(db: Database): Promise<boolean> {
  let found = attached.get(db);
  if (!found) {
    found = db
      .getAllAsync<{ value: string }>("SELECT value FROM names.meta WHERE key = 'schema'")
      .then((rows) => Number(rows[0]?.value) === NAMES_SCHEMA)
      .catch(() => false);
    attached.set(db, found);
  }
  return found;
}

/** The names among these spellings, by spelling; empty when no names database is attached. */
export async function lookupNames(db: Database, terms: readonly string[]): Promise<Map<string, NameInfo>> {
  const found = new Map<string, NameInfo>();
  if (!(await hasNames(db))) return found;
  const spellings = terms.filter((term) => NAME_SPELLING.test(term));
  if (spellings.length === 0) return found;
  const rows = await db.getAllAsync<{ surface: string; readings: string; kinds: string }>(
    'SELECT surface, readings, kinds FROM names.names WHERE surface IN (SELECT value FROM json_each(?))',
    JSON.stringify(spellings),
  );
  for (const row of rows) {
    found.set(row.surface, { readings: JSON.parse(row.readings) as string[], kinds: row.kinds.split(' ').filter(Boolean) });
  }
  return found;
}
