import { getDatabase } from './connection';
import { runInTransactionAsync } from './transaction';

/** Learner-owned choice. `revision` is a portable operation id, not a local timestamp. */
export type TranslationDecision = {
  key: string;
  revision: string;
  kind: 'manual' | 'accepted' | 'reset';
  text: string | null;
  basis: string;
  dismissed: string | null;
  original?: string | null;
  conflict?: boolean;
  alternatives?: string[];
};

type StoredDecision = Omit<TranslationDecision, 'conflict'> & { conflict: number; parent_revision: string | null; alternative: string | null };
type Change = { key: string; expected: string | null; kind: TranslationDecision['kind']; text: string | null; basis: string; dismissed: string | null; original?: string | null };

const selectColumns = 'key, revision, parent_revision, kind, text, basis, dismissed, original, conflict, alternative';
function alternatives(value: string | null): { revision: string; text?: string }[] {
  if (!value) return [];
  try {
    const rows = JSON.parse(value);
    return Array.isArray(rows) ? rows.filter((x) => typeof x?.revision === 'string') : [];
  } catch { return []; }
}

const fromRow = (r: StoredDecision): TranslationDecision => ({
  key: r.key, revision: r.revision, kind: r.kind, text: r.text, basis: r.basis,
  dismissed: r.dismissed, original: r.original,
  ...(r.conflict ? { conflict: true, alternatives: alternatives(r.alternative)
    .filter((x) => x.revision !== r.parent_revision)
    .flatMap((x) => typeof x.text === 'string' ? [x.text] : []) } : {}),
});

export async function getTranslationDecisions(keys: readonly string[]): Promise<Map<string, TranslationDecision>> {
  const out = new Map<string, TranslationDecision>();
  if (!keys.length) return out;
  const db = getDatabase();
  // Batched statement, chunked to stay below SQLite's bind limit.
  for (let i = 0; i < keys.length; i += 400) {
    const chunk = [...new Set(keys.slice(i, i + 400))];
    if (!chunk.length) continue;
    const rows = await db.getAllAsync<StoredDecision>(`SELECT ${selectColumns} FROM translation_decisions WHERE key IN (${chunk.map(() => '?').join(',')})`, ...chunk);
    for (const row of rows) out.set(row.key, fromRow(row));
  }
  return out;
}

function revision(parent: StoredDecision | null): string {
  // Random suffix prevents two independent edits with identical content from being mistaken for one operation.
  const entropy = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  // A resolution acknowledges every competing head, including parents held by an offline peer.
  const path = new Set((parent?.revision ?? 'root').split('>'));
  for (const other of alternatives(parent?.alternative ?? null)) {
    for (const token of other.revision.split('>')) path.add(token);
  }
  return [...path, entropy].join('>');
}

/** Atomic optimistic write: every expected revision is checked before any current row changes. */
export async function saveTranslationDecisions(changes: readonly Change[]): Promise<void> {
  if (!changes.length) return;
  const seen = new Set<string>();
  for (const c of changes) {
    if (!c.key || seen.has(c.key)) throw new Error('Translation decision keys must be non-empty and unique.');
    seen.add(c.key);
    if ((c.kind === 'manual' || c.kind === 'accepted') && !c.text?.trim()) throw new Error('Translation text cannot be blank.');
    if ((c.text?.length ?? 0) > 4000) throw new Error('Translation text is too long.');
  }
  const db = getDatabase();
  await runInTransactionAsync(db, async (txn) => {
    const rows = await txn.getAllAsync<StoredDecision>(`SELECT ${selectColumns} FROM translation_decisions WHERE key IN (SELECT value FROM json_each(?))`, JSON.stringify(changes.map(c => c.key)));
    const current = new Map(rows.map(r => [r.key, r]));
    for (const c of changes) if ((current.get(c.key)?.revision ?? null) !== c.expected) throw new Error('Another screen or device changed this translation. Reopen it before saving.');
    for (const c of changes) {
      const old = current.get(c.key) ?? null;
      const nextRevision = revision(old);
      if (old) await txn.runAsync('INSERT INTO translation_decision_history (key, revision, decision, created_at) VALUES (?, ?, ?, ?)', old.key, old.revision, JSON.stringify(old), new Date().toISOString());
      await txn.runAsync('INSERT OR REPLACE INTO translation_decisions (key, revision, parent_revision, kind, text, basis, dismissed, original, conflict, alternative) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)',
        c.key, nextRevision, old?.revision ?? null, c.kind, c.kind === 'reset' ? null : c.text, c.basis,
        c.dismissed, c.original ?? old?.original ?? null);
    }
  });
}

/** Undo creates a new child revision, preserving the prior state in local history. */
export async function undoTranslationDecision(key: string, expected: string): Promise<void> {
  const db = getDatabase();
  await runInTransactionAsync(db, async txn => {
    const current = await txn.getFirstAsync<StoredDecision>(`SELECT ${selectColumns} FROM translation_decisions WHERE key = ?`, key);
    if (!current || current.revision !== expected) throw new Error('Translation decision changed; refresh before undoing.');
    if (current.conflict) throw new Error('Resolve the translation conflict before undoing.');
    const prior = await txn.getFirstAsync<{ revision: string; decision: string }>('SELECT revision, decision FROM translation_decision_history WHERE key = ? ORDER BY id DESC LIMIT 1', key);
    let previous: StoredDecision;
    if (prior) {
      try { previous = JSON.parse(prior.decision) as StoredDecision; }
      catch { throw new Error('Local translation history is damaged; nothing was changed.'); }
      if (previous.key !== key || previous.revision !== prior.revision || previous.conflict) {
        throw new Error('Compare the prior translation before undoing this change.');
      }
    } else {
      // Undo of the first learner choice means follow the current source again.
      previous = { ...current, kind: 'reset', text: null, dismissed: null };
    }
    if (prior) await txn.runAsync('DELETE FROM translation_decision_history WHERE id = (SELECT id FROM translation_decision_history WHERE key = ? ORDER BY id DESC LIMIT 1)', key);
    const next = revision(current);
    await txn.runAsync(`UPDATE translation_decisions SET revision = ?, parent_revision = ?, kind = ?, text = ?, basis = ?, dismissed = ?, original = ?, conflict = ?, alternative = ? WHERE key = ?`,
      next, current.revision, previous.kind, previous.text, previous.basis, previous.dismissed, previous.original ?? null, previous.conflict ? 1 : 0, previous.alternative, key);
  });
}

/** Snapshot helpers used by backup/sync. History and locally captured source text never leave this device. */
export async function allPortableTranslationDecisions(db = getDatabase()) {
  return db.getAllAsync<StoredDecision>(`SELECT ${selectColumns} FROM translation_decisions ORDER BY key`);
}
