import type { Database } from '@/services/db/dbTypes';
import type { StructureWeights } from '@/utils/parse/dependency';
import { analyse, candidateSurfaces, type LexEntry, type Morpheme, type MorphDictionary } from '@/utils/parse/lattice';

/**
 * The morphological dictionary (UniDic) read from an attached database `morph` (scripts/parser/build-morph-db.js),
 * for the analyser in utils/parse/lattice.ts. Only Onigi Reader attaches it for now: it is too big to commit
 * next to dict.db (docs/breakdown.md 6.4). Without it `prepareMorphAnalysis` answers null and the breakdown is
 * the plain one.
 *
 * The analyser is synchronous, so a batch is prefetched: the lexicon rows of every substring of the texts, and
 * the connection-cost rows of every word that can come out of them. Cost rows are kept between batches.
 */

/** The table layout this code reads (meta.schema of morph.db). */
const MORPH_SCHEMA = 1;
const SURFACES_PER_QUERY = 6000;
const ROWS_PER_QUERY = 200;

interface Static {
  maxSurface: number;
  leftSize: number;
  classes: Map<string, { invoke: boolean; group: boolean; length: number }>;
  ranges: { first: number; last: number; name: string }[];
  unknown: Map<string, LexEntry[]>;
  /** The connection costs of a right id to every left id. */
  rows: Map<number, Int16Array>;
}

const loaded = new WeakMap<Database, Promise<Static | null>>();

async function loadStatic(db: Database): Promise<Static | null> {
  try {
    const meta = new Map(
      (await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM morph.meta')).map((r) => [r.key, r.value]),
    );
    if (Number(meta.get('schema')) !== MORPH_SCHEMA) return null;
    const classes = new Map(
      (await db.getAllAsync<{ name: string; invoke: number; grp: number; length: number }>('SELECT * FROM morph.char_class')).map((c) => [
        c.name,
        { invoke: c.invoke === 1, group: c.grp === 1, length: c.length },
      ]),
    );
    const ranges = await db.getAllAsync<{ first: number; last: number; name: string }>(
      'SELECT first, last, name FROM morph.char_map ORDER BY seq DESC',
    );
    const unknown = new Map<string, LexEntry[]>();
    for (const u of await db.getAllAsync<{
      name: string;
      left_id: number;
      right_id: number;
      cost: number;
      pos: string;
      c_type: string;
      c_form: string;
    }>('SELECT * FROM morph.unk')) {
      const entry: LexEntry = {
        surface: '',
        leftId: u.left_id,
        rightId: u.right_id,
        cost: u.cost,
        pos: u.pos,
        cType: u.c_type,
        cForm: u.c_form,
        kana: '',
        lemma: '',
      };
      unknown.set(u.name, [...(unknown.get(u.name) ?? []), entry]);
    }
    return { maxSurface: Number(meta.get('max_surface')), leftSize: Number(meta.get('left_size')), classes, ranges, unknown, rows: new Map() };
  } catch {
    // No `morph` schema attached (or an older layout): the breakdown goes without.
    return null;
  }
}

/** Base64 text to the Int16 costs it holds (a fresh buffer, so it is aligned). */
function decodeRow(data: string): Int16Array {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

function chunks<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const structures = new WeakMap<Database, Promise<StructureWeights | null>>();

/**
 * The phrase parser's weights (utils/parse/dependency.ts) from the attached `morph` database, or null when it has none
 * (it was built before `npm run parser:train`). Read once per database.
 */
export function loadStructure(db: Database): Promise<StructureWeights | null> {
  let found = structures.get(db);
  if (!found) {
    found = db
      .getAllAsync<{ model: string; data: string }>('SELECT model, data FROM morph.structure')
      .then((rows) => {
        const byModel = new Map(rows.map((r) => [r.model, new Map(JSON.parse(r.data) as [string, number][])]));
        const split = byModel.get('split');
        const graph = byModel.get('attach-graph');
        if (split && graph) return { split, attach: graph, attacher: 'graph' as const };
        const attach = byModel.get('attach');
        return split && attach ? { split, attach } : null;
      })
      .catch(() => null);
    structures.set(db, found);
  }
  return found;
}

/** Whether a morphological dictionary is attached to this database. */
export async function hasMorphDictionary(db: Database): Promise<boolean> {
  if (!loaded.has(db)) loaded.set(db, loadStatic(db));
  return (await loaded.get(db)) !== null;
}

/**
 * Fetches what analysing these texts needs and returns a synchronous analyser for exactly them, or null when no
 * morphological dictionary is attached.
 */
export async function prepareMorphAnalysis(db: Database, texts: readonly string[]): Promise<((text: string) => Morpheme[]) | null> {
  if (!loaded.has(db)) loaded.set(db, loadStatic(db));
  const stat = await loaded.get(db);
  if (!stat) return null;

  const charClass = (codePoint: number): string => {
    for (const r of stat.ranges) if (codePoint >= r.first && codePoint <= r.last) return r.name;
    return 'DEFAULT';
  };
  const classOf = new Map<number, string>();
  const cachedClass = (codePoint: number): string => {
    let name = classOf.get(codePoint);
    if (name === undefined) {
      name = charClass(codePoint);
      classOf.set(codePoint, name);
    }
    return name;
  };
  const shape = { maxSurfaceLength: stat.maxSurface, charClass: cachedClass };

  const surfaces = new Set<string>();
  for (const text of texts) for (const surface of candidateSurfaces(text, shape)) surfaces.add(surface);
  const entries = new Map<string, LexEntry[]>();
  for (const part of chunks([...surfaces], SURFACES_PER_QUERY)) {
    const rows = await db.getAllAsync<{
      surface: string;
      left_id: number;
      right_id: number;
      cost: number;
      pos: string;
      c_type: string;
      c_form: string;
      kana: string;
      lemma: string;
    }>('SELECT * FROM morph.lexicon WHERE surface IN (SELECT value FROM json_each(?)) ORDER BY surface, n', JSON.stringify(part));
    for (const r of rows) {
      const entry: LexEntry = {
        surface: r.surface,
        leftId: r.left_id,
        rightId: r.right_id,
        cost: r.cost,
        pos: r.pos,
        cType: r.c_type,
        cForm: r.c_form,
        kana: r.kana,
        lemma: r.lemma,
      };
      const list = entries.get(r.surface);
      if (list) list.push(entry);
      else entries.set(r.surface, [entry]);
    }
  }

  // The costs out of every right id a word in this batch can end with (and BOS, id 0).
  const needed = new Set<number>([0]);
  for (const list of entries.values()) for (const e of list) needed.add(e.rightId);
  for (const list of stat.unknown.values()) for (const e of list) needed.add(e.rightId);
  const missing = [...needed].filter((id) => !stat.rows.has(id));
  for (const part of chunks(missing, ROWS_PER_QUERY)) {
    const rows = await db.getAllAsync<{ id: number; data: string }>(
      'SELECT id, data FROM morph.matrix WHERE id IN (SELECT value FROM json_each(?))',
      JSON.stringify(part),
    );
    for (const r of rows) stat.rows.set(r.id, decodeRow(r.data));
  }

  const dictionary: MorphDictionary = {
    maxSurfaceLength: stat.maxSurface,
    entries: () => entries,
    cost: (right, left) => stat.rows.get(right)?.[left] ?? 0,
    charClass: cachedClass,
    classInfo: (name) => stat.classes.get(name) ?? stat.classes.get('DEFAULT') ?? { invoke: false, group: true, length: 0 },
    unknownEntries: (name) => stat.unknown.get(name) ?? stat.unknown.get('DEFAULT') ?? [],
  };
  return (text) => analyse(text, dictionary);
}
