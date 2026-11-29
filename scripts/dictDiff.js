#!/usr/bin/env node
/**
 * What changed between two dictionary builds, to read before committing a rebuilt assets/dict.db.
 *
 * Usage: npm run db:diff -- <old.db> <new.db>
 *
 * Prints, per table, rows added / removed / changed (by primary key); for `words` the change count of each column with
 * examples (common words first); examples of the rows added and removed in word_forms, verb_pairs, word_kanji and
 * word_relations; the meta values that differ; and the budgets of scripts/etl/qualityChecks.js, old -> new.
 * Both files are opened read-only.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const { BUDGETS, INVARIANTS, runChecks } = require('./etl/qualityChecks');

/** Primary keys of the dictionary's tables (scripts/etl/database.js); the FTS tables are derived and skipped. */
const KEYS = {
  meta: ['key'],
  kanji: ['id'],
  words: ['id'],
  word_forms: ['form', 'word_id'],
  word_kanji: ['word_id', 'kanji_id'],
  sentences: ['id'],
  word_bigrams: ['prev', 'next'],
  sentence_words: ['word_id', 'sentence_id'],
  word_meanings: ['word_id', 'meaning'],
  word_relations: ['word_id', 'meaning', 'kind', 'position'],
  verb_pairs: ['intransitive_id', 'transitive_id'],
};
const WORD_COLUMNS = ['common', 'conjugation', 'vocab_jlpt', 'pitch', 'furigana', 'learn_rank', 'usage'];
const WORD_EXAMPLES = 8;
const ROW_EXAMPLES = 5;

/** How a row of each table is shown (`n` is the new build, `o` the old: the alias the row comes from). */
const ROW_LABEL = {
  word_forms: (db) => `t.form || ' -> ' || coalesce((SELECT word || '【' || reading || '】' FROM ${db}.words WHERE id = t.word_id), t.word_id)`,
  verb_pairs: (db) =>
    `coalesce((SELECT word || '【' || reading || '】' FROM ${db}.words WHERE id = t.intransitive_id), t.intransitive_id) || ' / ' ||
     coalesce((SELECT word || '【' || reading || '】' FROM ${db}.words WHERE id = t.transitive_id), t.transitive_id)`,
  word_kanji: (db) =>
    `coalesce((SELECT word || '【' || reading || '】' FROM ${db}.words WHERE id = t.word_id), t.word_id) || ' ' ||
     char(t.kanji_id) || ':' || coalesce(t.kanji_reading, '-') || ' ' || coalesce(t.reading_type, '-')`,
  word_relations: (db) =>
    `coalesce((SELECT word FROM ${db}.words WHERE id = t.word_id), t.word_id) || ' ' || t.kind || ' ' ||
     coalesce((SELECT word FROM ${db}.words WHERE id = t.related_id), t.related_id)`,
};

function usage() {
  console.error('Usage: npm run db:diff -- <old.db> <new.db>');
  process.exit(2);
}

function main() {
  const [oldArg, newArg] = process.argv.slice(2);
  if (!oldArg || !newArg) usage();
  const oldPath = path.resolve(oldArg);
  const newPath = path.resolve(newArg);
  for (const p of [oldPath, newPath]) {
    if (!fs.existsSync(p)) {
      console.error(`Not found: ${p}`);
      process.exit(2);
    }
  }

  // One read-only connection on the new build with the old attached (read-only too, as the main one is).
  const db = new DatabaseSync(newPath, { readOnly: true });
  db.exec(`ATTACH DATABASE '${oldPath.replace(/'/g, "''")}' AS old`);
  const tables = (schema) =>
    new Set(
      db
        .prepare(`SELECT name FROM ${schema}.sqlite_master WHERE type = 'table' AND name NOT LIKE '%fts%' AND name NOT LIKE 'sqlite_%'`)
        .all()
        .map((r) => r.name),
    );
  const oldTables = tables('old');
  const newTables = tables('main');

  console.log(`dict.db diff: ${oldPath} -> ${newPath}\n`);
  console.log('Tables (rows old -> new: +added -removed ~changed)');
  let anyChange = false;
  for (const table of [...new Set([...oldTables, ...newTables])].sort()) {
    if (!oldTables.has(table) || !newTables.has(table)) {
      console.log(`  ${table}: only in the ${oldTables.has(table) ? 'old' : 'new'} build`);
      anyChange = true;
      continue;
    }
    const key = KEYS[table];
    const count = (schema) => db.prepare(`SELECT COUNT(*) AS n FROM ${schema}.${table}`).get().n;
    const before = count('old');
    const after = count('main');
    if (!key) {
      console.log(`  ${table}: ${before} -> ${after} (no key known, rows not compared)`);
      continue;
    }
    const cols = key.join(', ');
    const added = db.prepare(`SELECT COUNT(*) AS n FROM (SELECT ${cols} FROM main.${table} EXCEPT SELECT ${cols} FROM old.${table})`).get().n;
    const removed = db.prepare(`SELECT COUNT(*) AS n FROM (SELECT ${cols} FROM old.${table} EXCEPT SELECT ${cols} FROM main.${table})`).get().n;
    const differing = db.prepare(`SELECT COUNT(*) AS n FROM (SELECT * FROM main.${table} EXCEPT SELECT * FROM old.${table})`).get().n;
    const changed = differing - added;
    // The build's timestamp always differs; any other meta value is a change.
    if ((added || removed || changed) && table !== 'meta') anyChange = true;
    console.log(`  ${table}: ${before} -> ${after}${added || removed || changed ? `  +${added} -${removed} ~${changed}` : '  same'}`);

    if (table === 'meta' && changed + added + removed > 0) {
      const rows = db
        .prepare(
          `SELECT coalesce(n.key, o.key) AS key, o.value AS before, n.value AS after
             FROM main.meta n FULL OUTER JOIN old.meta o ON o.key = n.key
            WHERE o.value IS NOT n.value ORDER BY 1`,
        )
        .all();
      for (const r of rows) console.log(`      ${r.key}: ${r.before ?? '(none)'} -> ${r.after ?? '(none)'}`);
      if (rows.some((r) => r.key !== 'built_at')) anyChange = true;
    }
    if (ROW_LABEL[table] && (added || removed)) {
      const on = key.map((k) => `x.${k} = t.${k}`).join(' AND ');
      for (const [sign, from, other, n] of [['+', 'main', 'old', added], ['-', 'old', 'main', removed]]) {
        if (!n) continue;
        const rows = db
          .prepare(
            `SELECT ${ROW_LABEL[table](from)} AS label FROM ${from}.${table} t
              WHERE NOT EXISTS (SELECT 1 FROM ${other}.${table} x WHERE ${on}) LIMIT ${ROW_EXAMPLES}`,
          )
          .all();
        console.log(`      ${sign} ${rows.map((r) => r.label).join(' | ')}`);
      }
    }
    if (table === 'word_kanji' && changed) {
      const rows = db
        .prepare(
          `SELECT w.word, o.kanji_id, o.kanji_reading AS ro, o.reading_type AS tyo, t.kanji_reading AS rn, t.reading_type AS tyn
             FROM main.word_kanji t JOIN old.word_kanji o ON o.word_id = t.word_id AND o.kanji_id = t.kanji_id
             JOIN main.words w ON w.id = t.word_id
            WHERE o.kanji_reading IS NOT t.kanji_reading OR o.reading_type IS NOT t.reading_type OR o.position IS NOT t.position
            ORDER BY w.common DESC, w.learn_rank LIMIT ${ROW_EXAMPLES}`,
        )
        .all();
      console.log(
        `      ~ ${rows.map((r) => `${r.word} ${String.fromCodePoint(r.kanji_id)} ${r.ro ?? '-'}/${r.tyo ?? '-'} -> ${r.rn ?? '-'}/${r.tyn ?? '-'}`).join(' | ')}`,
      );
    }
  }

  // Words: what changed in each column of the words both builds have.
  const columns = db.prepare('SELECT name FROM pragma_table_info(?)').all('words').map((r) => r.name);
  const shared = new Set(db.prepare("SELECT name FROM old.pragma_table_info('words')").all().map((r) => r.name));
  const wordColumns = [...WORD_COLUMNS, ...columns.filter((c) => !WORD_COLUMNS.includes(c) && c !== 'id')].filter((c) => shared.has(c));
  const lines = [];
  for (const col of wordColumns) {
    const n = db
      .prepare(`SELECT COUNT(*) AS n FROM main.words w JOIN old.words o ON o.id = w.id WHERE o.${col} IS NOT w.${col}`)
      .get().n;
    if (!n) continue;
    const common = db
      .prepare(`SELECT COUNT(*) AS n FROM main.words w JOIN old.words o ON o.id = w.id WHERE o.${col} IS NOT w.${col} AND w.common = 1`)
      .get().n;
    lines.push(`  ${col}: ${n} (common ${common})`);
    if (!WORD_COLUMNS.includes(col)) continue;
    const examples = db
      .prepare(
        `SELECT w.word, w.reading, w.id, w.common, o.${col} AS before, w.${col} AS after
           FROM main.words w JOIN old.words o ON o.id = w.id WHERE o.${col} IS NOT w.${col}
          ORDER BY w.common DESC, w.learn_rank LIMIT ${WORD_EXAMPLES}`,
      )
      .all();
    const short = (v) => {
      if (v === null) return 'null';
      let s = String(v);
      if (col === 'furigana') {
        try {
          s = JSON.parse(s).map((seg) => (seg.reading === undefined ? seg.text : `${seg.text}[${seg.reading}]`)).join('');
        } catch {
          // shown as stored
        }
      }
      return s.length > 40 ? `${s.slice(0, 37)}...` : s;
    };
    for (const e of examples) {
      lines.push(`      ${e.word}${e.word !== e.reading ? `【${e.reading}】` : ''}${e.common ? '' : ' (less common)'}: ${short(e.before)} -> ${short(e.after)}`);
    }
  }
  console.log(`\nWords changed by column${lines.length ? '' : ': none'}`);
  for (const line of lines) console.log(line);
  if (lines.length) anyChange = true;
  db.close();

  // Quality checks, each build on its own connection.
  const checks = (file) => {
    const conn = new DatabaseSync(file, { readOnly: true });
    try {
      return { budgets: runChecks(conn, BUDGETS), invariants: runChecks(conn, INVARIANTS) };
    } finally {
      conn.close();
    }
  };
  const before = checks(oldPath);
  const after = checks(newPath);
  console.log('\nBudgets (old -> new)');
  for (const name of Object.keys(BUDGETS)) {
    const a = before.budgets[name].count;
    const b = after.budgets[name].count;
    console.log(`  ${name}: ${a} -> ${b}${b > a ? '  ROSE' : b < a ? '  lower' : ''}`);
  }
  const broken = Object.entries(after.invariants).filter(([, r]) => r.count > 0);
  console.log(broken.length ? `\nInvariants broken in the new build: ${broken.map(([n, r]) => `${n} ${r.count}`).join(', ')}` : '\nInvariants: all hold in the new build');
  console.log(anyChange ? '' : '\nNo data changes.');
}

main();
