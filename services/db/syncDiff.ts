import { kanjiIdFromLiteral } from '@/types/kanji';
import type { StoredCardKind } from '@/types/review';
import { listNameKey } from '@/utils/listRefs';

import type { StoredUserData } from './backup';
import type { BackupSnapshot } from './backupFormat';
import { deleteRowsInBulk, insertRowsInBulk, upsertRowsInBulk } from './bulkInsert';
import { updateRowsInBulk } from './bulkUpdate';
import type { BindValue, Database } from './dbTypes';
import { cardScopeKey, type CardScope } from './flashcards';
import { KEEP_REFS, memoryRows, snapshotRows, TABLE_COLUMNS, type RefResolver, type Row, type UserTable } from './userTables';

/**
 * A sync's diff apply (docs/sync.md, "How it works"): stores a merged snapshot by changing only the rows that differ
 * from what this device holds, instead of deleting every user table and inserting it all again as a restore does
 * (`importUserDataSnapshot`). Each table is compared by the identity the merge gives its rows (a review by its mode,
 * kanji or word and time; a list by its name in any case; a saved line by its key; a setting by its area...), so a row
 * that survives keeps its id. The end state is what the full import would store (`syncDiff.integration.test.js` runs
 * both): the target rows come from the same `snapshotRows`, the stored ones as they are.
 *
 * Statements are per table, never per row (Onigi Reader sends each one over a port): one insert, update or delete
 * statement per table that changed, the lists' new rows aside (one each: their ids are needed).
 */

/** What changed, for the replays that follow: the kanji and cards to work out again from their logged reviews. */
export interface DiffApplied {
  /** Rows inserted, updated or deleted, by table. */
  written: Partial<Record<UserTable | 'custom_lists' | 'kanji_list_items' | 'word_list_items', number>>;
  /** Kanji ids whose writing memory must be replayed (`replayWritingIn`), or all of them. */
  writing: 'all' | Set<number>;
  /** Cards (`cardScopeKey`) whose memory must be replayed (`replayFlashcardsIn`), or all of them. */
  cards: CardScope;
}

type Keyed = Exclude<UserTable, 'review_log' | 'custom_sentences' | 'practice_log'>;

/**
 * The tables whose rows have a natural primary key (or unique key): `first` where the import keeps the first of two rows
 * with one key (`INSERT OR IGNORE`), otherwise the last (`INSERT OR REPLACE`).
 */
const KEYED: readonly { table: Keyed; key: readonly string[]; first?: boolean }[] = [
  { table: 'writing_progress', key: ['kanji_id'] },
  { table: 'srs_cards', key: ['kind', 'ref_id'] },
  { table: 'kanji_notes', key: ['kanji_id'] },
  { table: 'word_notes', key: ['word_id'] },
  { table: 'breakdown_history', key: ['text'], first: true },
  { table: 'mined_sentences', key: ['key'] },
  { table: 'daily_results', key: ['game', 'day', 'level'] },
  { table: 'lesson_notes', key: ['preset', 'lesson', 'key'] },
  { table: 'my_words', key: ['word_id'], first: true },
  { table: 'word_states', key: ['word_id'] },
  { table: 'settings', key: ['key'] },
  { table: 'sync_tombstones', key: ['entity', 'key'] },
  { table: 'translation_decisions', key: ['key'] },
];

/** The tables with row ids only: matched by the merge's key for them, a row found twice here kept once. */
const LOGGED: readonly { table: 'review_log' | 'custom_sentences' | 'practice_log'; key: readonly string[] }[] = [
  { table: 'review_log', key: ['mode', 'kanji_id', 'word_id', 'reviewed_at'] },
  { table: 'custom_sentences', key: ['kanji_id', 'created_at'] },
  { table: 'practice_log', key: ['format', 'word_id', 'kanji_id', 'pattern_id', 'answered_at', 'correct'] },
];

/** Settings areas the replays read: a change to one replays every kanji or card, as the full import does. */
const WRITING_SCHEDULING_AREAS = ['writing', 'fsrs'];
const CARD_SCHEDULING_AREAS = ['flashcards', 'fsrs'];

const indexes = (table: UserTable, key: readonly string[]) =>
  key.map((column) => (TABLE_COLUMNS[table] as readonly string[]).indexOf(column));

const keyOf = (row: Row, at: readonly number[]) => JSON.stringify(at.map((i) => row[i]));

const sameRow = (a: Row, b: Row) => a.length === b.length && a.every((value, i) => value === b[i]);

/**
 * Keyed rows to write and keys to delete so that `current` becomes `target` (each `TABLE_COLUMNS` order). `changed`
 * holds the rows written and removed, old and new, for the replays.
 */
function keyedChanges(current: readonly Row[], target: readonly Row[], at: readonly number[], first: boolean) {
  const want = new Map<string, Row>();
  for (const row of target) {
    const key = keyOf(row, at);
    if (!first || !want.has(key)) want.set(key, row);
  }
  const have = new Map<string, Row>();
  for (const row of current) have.set(keyOf(row, at), row);
  const upserts: Row[] = [];
  const deletes: Row[] = [];
  const changed: Row[] = [];
  for (const [key, row] of want) {
    const old = have.get(key);
    if (old && sameRow(old, row)) continue;
    upserts.push(row);
    changed.push(row);
    if (old) changed.push(old);
  }
  for (const [key, row] of have) {
    if (want.has(key)) continue;
    deletes.push(at.map((i) => row[i]));
    changed.push(row);
  }
  return { upserts, deletes, changed };
}

/** `keyedChanges` for a table with row ids: a stored row is matched once, the lowest id first. */
function loggedChanges(current: readonly { id: number; row: Row }[], target: readonly Row[], at: readonly number[]) {
  const have = new Map<string, { id: number; row: Row }[]>();
  for (const stored of current) {
    const key = keyOf(stored.row, at);
    const list = have.get(key);
    if (list) list.push(stored);
    else have.set(key, [stored]);
  }
  const inserts: Row[] = [];
  const updates: Row[] = [];
  const deletes: Row[] = [];
  const changed: Row[] = [];
  for (const row of target) {
    const stored = have.get(keyOf(row, at))?.shift();
    if (!stored) {
      inserts.push(row);
      changed.push(row);
    } else if (!sameRow(stored.row, row)) {
      updates.push([stored.id, ...row]);
      changed.push(row, stored.row);
    }
  }
  for (const left of have.values()) {
    for (const stored of left) {
      deletes.push([stored.id]);
      changed.push(stored.row);
    }
  }
  return { inserts, updates, deletes, changed };
}

/**
 * Stores `target` over what this device holds (`stored` and `current`, read in this transaction), changing only what
 * differs. `remote` is the other side's snapshot: a kanji or card whose row there differs from the one here is replayed
 * too (the full rewrite replays every one), so a memory one side got wrong is not kept because the merge kept its row.
 * Call inside the sync's transaction; the caller then runs `addListWordsToMyWordsIn` and replays what the result names.
 */
export async function applySnapshotDiff(
  txn: Database,
  current: { snapshot: BackupSnapshot; stored: StoredUserData },
  target: BackupSnapshot,
  remote: Pick<BackupSnapshot, 'leitner' | 'srsCards'>,
  refs: RefResolver,
): Promise<DiffApplied> {
  const want = snapshotRows(target, refs);
  const have: Record<Keyed, Row[]> = {
    ...snapshotRows(current.snapshot, KEEP_REFS),
    writing_progress: current.stored.writing,
    srs_cards: current.stored.cards,
    settings: current.stored.settings,
  };
  const written: DiffApplied['written'] = {};
  const count = (table: keyof DiffApplied['written'], n: number) => {
    if (n > 0) written[table] = (written[table] ?? 0) + n;
  };
  const writing = new Set<number>();
  const cards = new Set<string>();
  let allWriting = false;
  let allCards = false;

  /** A review written or removed: its kanji's writing, or its card, is replayed (a kanji card also reads writing failures). */
  const reviewChanged = ([kanjiId, wordId, mode]: Row) => {
    if (mode === 'writing' && typeof kanjiId === 'number') {
      writing.add(kanjiId);
      cards.add(cardScopeKey('kanji', kanjiId));
    } else if (typeof kanjiId === 'number') {
      cards.add(cardScopeKey('kanji', kanjiId));
    } else if (typeof wordId === 'number') {
      cards.add(cardScopeKey(mode === 'produce' ? 'wordprod' : 'word', wordId));
    }
  };

  for (const { table, key, first = false } of KEYED) {
    const at = indexes(table, key);
    const { upserts, deletes, changed } = keyedChanges(have[table], want[table], at, first);
    if (table === 'translation_decisions' && upserts.length) {
      // A synced edit starts its own local undo chain. A new alternative on the same head preserves its source.
      const prior = await txn.getAllAsync<{key: string; revision: string; original: string | null}>(
        'SELECT key, revision, original FROM translation_decisions WHERE key IN (SELECT value FROM json_each(?))',
        JSON.stringify(upserts.map((row) => row[0])),
      );
      const old = new Map(prior.map((item) => [item.key, item]));
      const replaced: string[] = [];
      for (const row of upserts) {
        const previous = old.get(String(row[0]));
        if (!previous) continue;
        if (previous.revision === row[1]) row[TABLE_COLUMNS.translation_decisions.indexOf('original')] = previous.original;
        else replaced.push(previous.key);
      }
      if (replaced.length) await txn.runAsync(
        'DELETE FROM translation_decision_history WHERE key IN (SELECT value FROM json_each(?))', JSON.stringify(replaced),
      );
    }
    await deleteRowsInBulk(txn, table, key, deletes);
    await upsertRowsInBulk(txn, table, TABLE_COLUMNS[table], key, upserts);
    count(table, upserts.length + deletes.length);
    for (const row of changed) {
      if (table === 'writing_progress') writing.add(row[0] as number);
      if (table === 'srs_cards') cards.add(cardScopeKey(row[0] as StoredCardKind, row[1] as number));
      // A Back to New is when the kanji's replay starts (`writingResetAtSql`).
      if (table === 'sync_tombstones' && row[0] === 'writing') writing.add(kanjiIdFromLiteral(row[1] as string));
      if (table === 'settings' && WRITING_SCHEDULING_AREAS.includes(row[0] as string)) allWriting = true;
      if (table === 'settings' && CARD_SCHEDULING_AREAS.includes(row[0] as string)) allCards = true;
    }
  }

  const stored = { review_log: current.stored.reviews, custom_sentences: current.stored.sentences, practice_log: current.stored.practice };
  for (const { table, key } of LOGGED) {
    const { inserts, updates, deletes, changed } = loggedChanges(stored[table], want[table], indexes(table, key));
    await deleteRowsInBulk(txn, table, ['id'], deletes);
    await updateRowsInBulk(txn, table, 'id', TABLE_COLUMNS[table], updates);
    await insertRowsInBulk(txn, 'INSERT', table, TABLE_COLUMNS[table], inserts);
    count(table, inserts.length + updates.length + deletes.length);
    if (table === 'review_log') changed.forEach(reviewChanged);
  }

  await applyListDiff(txn, current.stored.lists, want.lists, count);

  // The other side's memory rows, where both have the kanji or card and they differ.
  const theirs = memoryRows(remote, refs);
  const differs = (mine: readonly Row[], others: readonly Row[], at: readonly number[], add: (row: Row) => void) => {
    const here = new Map(mine.map((row) => [keyOf(row, at), row]));
    for (const row of others) {
      const local = here.get(keyOf(row, at));
      if (local && !sameRow(local, row)) add(local);
    }
  };
  differs(current.stored.writing, theirs.writing, [0], (row) => writing.add(row[0] as number));
  differs(current.stored.cards, theirs.cards, [0, 1], (row) => cards.add(cardScopeKey(row[0] as StoredCardKind, row[1] as number)));

  return { written, writing: allWriting ? 'all' : writing, cards: allCards ? 'all' : cards };
}

/**
 * The lists: one kept per name (in any case, the lowest id first, as the import keeps ids), renamed or re-dated where
 * the target says; the others deleted with their items; new ones inserted in the target's order (each its own
 * statement, for its id); the kept lists' items changed where they differ.
 */
async function applyListDiff(
  txn: Database,
  current: StoredUserData['lists'],
  target: ReturnType<typeof snapshotRows>['lists'],
  count: (table: 'custom_lists' | 'kanji_list_items' | 'word_list_items', n: number) => void,
): Promise<void> {
  const byName = new Map<string, StoredUserData['lists'][number]>();
  const gone: number[] = [];
  for (const list of current) {
    if (byName.has(listNameKey(list.name))) gone.push(list.id);
    else byName.set(listNameKey(list.name), list);
  }
  const renamed: Row[] = [];
  const kanjiItems = { upserts: [] as Row[], deletes: [] as Row[] };
  const wordItems = { upserts: [] as Row[], deletes: [] as Row[] };
  const added: typeof target = [];
  const itemChanges = (listId: number, stored: readonly Row[], wanted: readonly Row[], into: typeof kanjiItems) => {
    const { upserts, deletes } = keyedChanges(stored, wanted, [0], true);
    into.upserts.push(...upserts.map((row) => [listId, ...row]));
    into.deletes.push(...deletes.map(([id]) => [listId, id]));
  };
  for (const list of target) {
    const key = listNameKey(list.name);
    const kept = byName.get(key);
    if (!kept) {
      added.push(list);
      continue;
    }
    byName.delete(key);
    if (kept.name !== list.name || kept.createdAt !== list.createdAt || kept.namedAt !== list.namedAt) {
      renamed.push([kept.id, list.name, list.createdAt, list.namedAt]);
    }
    itemChanges(kept.id, kept.kanji, list.kanji, kanjiItems);
    itemChanges(kept.id, kept.words, list.words, wordItems);
  }
  gone.push(...[...byName.values()].map((list) => list.id));

  const ids = gone.map((id) => [id]);
  await deleteRowsInBulk(txn, 'kanji_list_items', ['list_id'], ids);
  await deleteRowsInBulk(txn, 'word_list_items', ['list_id'], ids);
  await deleteRowsInBulk(txn, 'custom_lists', ['id'], ids);
  await updateRowsInBulk(txn, 'custom_lists', 'id', ['name', 'created_at', 'named_at'], renamed);
  count('custom_lists', gone.length + renamed.length + added.length);

  const firstOf = (rows: readonly Row[]) => {
    const seen = new Set<BindValue>();
    return rows.filter(([id]) => !seen.has(id) && !!seen.add(id));
  };
  for (const list of added) {
    // AUTOINCREMENT gives the ids in this order, as the import gives them to the lists it doesn't keep.
    const { lastInsertRowId: listId } = await txn.runAsync(
      'INSERT INTO custom_lists (id, name, created_at, named_at) VALUES (NULL, ?, ?, ?)',
      list.name,
      list.createdAt,
      list.namedAt,
    );
    kanjiItems.upserts.push(...firstOf(list.kanji).map((row) => [listId, ...row]));
    wordItems.upserts.push(...firstOf(list.words).map((row) => [listId, ...row]));
  }
  for (const [table, items] of [
    ['kanji_list_items', kanjiItems],
    ['word_list_items', wordItems],
  ] as const) {
    const column = table === 'kanji_list_items' ? 'kanji_id' : 'word_id';
    await deleteRowsInBulk(txn, table, ['list_id', column], items.deletes);
    await upsertRowsInBulk(txn, table, ['list_id', column, 'added_at'], ['list_id', column], items.upserts);
    count(table, items.upserts.length + items.deletes.length);
  }
}
