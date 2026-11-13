'use strict';
/**
 * `npm run parser:build`: writes .etl-cache/parser/morph.db, the morphological dictionary Onigi Reader attaches next to
 * dict.db (services/db/morph.ts reads it). Made from the scratch file of `npm run parser:load -- 2.1.2`. Too big to
 * commit (GitHub's 100 MB file limit; dict.db is committed), so it is built locally and copied into the extension by
 * `npm run copy:dict` in reader/. docs/breakdown.md 6.4.
 *
 *   meta(key, value)
 *   lexicon(surface, n, left_id, right_id, cost, pos, c_type, c_form, kana, lemma)   WITHOUT ROWID, key (surface, n)
 *   matrix(id, data)      one row per right id: the costs to every left id, Int16 little-endian, as base64 text
 *                         (a BLOB would not survive the reader's message ports); fetched only for the ids a batch needs
 *   char_class, char_map, unk   char.def and unk.def
 */
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DIR = path.resolve(__dirname, '../../.etl-cache/parser');
/** Bumped when the table layout changes; services/db/morph.ts refuses another one. */
const MORPH_SCHEMA = 1;
const VERSION = '2.1.2';

function main() {
  const source = path.join(DIR, `unidic-${VERSION}.sqlite`);
  if (!fs.existsSync(source)) throw new Error(`${source} is missing: run \`npm run parser:fetch\` and \`npm run parser:load -- ${VERSION}\`.`);
  const target = path.join(DIR, 'morph.db');
  const partial = `${target}.partial`;
  fs.rmSync(partial, { force: true });

  const from = new DatabaseSync(source, { readOnly: true });
  const to = new DatabaseSync(partial);
  to.exec(`
    PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE lexicon (
      surface TEXT NOT NULL, n INTEGER NOT NULL, left_id INTEGER NOT NULL, right_id INTEGER NOT NULL, cost INTEGER NOT NULL,
      pos TEXT NOT NULL, c_type TEXT NOT NULL, c_form TEXT NOT NULL, kana TEXT NOT NULL, lemma TEXT NOT NULL,
      PRIMARY KEY (surface, n)) WITHOUT ROWID;
    CREATE TABLE matrix (id INTEGER PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE char_class (name TEXT PRIMARY KEY, invoke INTEGER NOT NULL, grp INTEGER NOT NULL, length INTEGER NOT NULL);
    CREATE TABLE structure (model TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE char_map (first INTEGER NOT NULL, last INTEGER NOT NULL, name TEXT NOT NULL, seq INTEGER NOT NULL);
    CREATE TABLE unk (name TEXT NOT NULL, left_id INTEGER NOT NULL, right_id INTEGER NOT NULL, cost INTEGER NOT NULL,
      pos TEXT NOT NULL, c_type TEXT NOT NULL, c_form TEXT NOT NULL);`);

  to.exec('BEGIN');
  const insertLex = to.prepare('INSERT INTO lexicon VALUES (?,?,?,?,?,?,?,?,?,?)');
  const seen = new Map();
  let maxSurface = 0;
  for (const r of from.prepare('SELECT * FROM lexicon ORDER BY surface, rowid').iterate()) {
    const n = seen.get(r.surface) ?? 0;
    seen.set(r.surface, n + 1);
    insertLex.run(r.surface, n, r.left_id, r.right_id, r.cost, r.pos ?? '', r.c_type ?? '', r.c_form ?? '', r.kana ?? '', r.lemma ?? '');
    maxSurface = Math.max(maxSurface, Array.from(r.surface).length);
  }
  const m = from.prepare('SELECT size_right, size_left, data FROM matrix').get();
  const costs = new Int16Array(m.data.buffer, m.data.byteOffset, m.data.byteLength / 2);
  const insertRow = to.prepare('INSERT INTO matrix VALUES (?, ?)');
  for (let right = 0; right < m.size_right; right += 1) {
    // Int16Array is little-endian on every platform Node and Chrome run on here.
    insertRow.run(right, Buffer.from(costs.buffer, costs.byteOffset + right * m.size_left * 2, m.size_left * 2).toString('base64'));
  }
  for (const c of from.prepare('SELECT * FROM char_class').all()) to.prepare('INSERT INTO char_class VALUES (?,?,?,?)').run(c.name, c.invoke, c.grp, c.length);
  from.prepare('SELECT * FROM char_map').all().forEach((c, seq) => to.prepare('INSERT INTO char_map VALUES (?,?,?,?)').run(c.first, c.last, c.name, seq));
  for (const u of from.prepare('SELECT * FROM unk').all()) {
    to.prepare('INSERT INTO unk VALUES (?,?,?,?,?,?,?)').run(u.name, u.left_id, u.right_id, u.cost, u.pos ?? '', u.c_type ?? '', u.c_form ?? '');
  }
  // The phrase parser's weights (`npm run parser:train`, utils/parse/dependency.ts): optional, one JSON list per model.
  const structureFile = path.join(DIR, 'structure.json');
  if (fs.existsSync(structureFile)) {
    const trained = JSON.parse(fs.readFileSync(structureFile, 'utf8'));
    // The graph attacher's weights go in their own row, so a reader that only knows the shift-reduce attacher finds none.
    const attachRow = trained.attacher === 'graph' ? 'attach-graph' : 'attach';
    to.prepare('INSERT INTO structure VALUES (?, ?)').run('split', JSON.stringify(trained.split));
    to.prepare('INSERT INTO structure VALUES (?, ?)').run(attachRow, JSON.stringify(trained.attach));
    console.log(`structure weights packed (${attachRow})`);
  }
  const meta = {
    schema: MORPH_SCHEMA,
    unidic: VERSION,
    max_surface: maxSurface,
    right_size: m.size_right,
    left_size: m.size_left,
    surfaces: seen.size,
    built_at: new Date().toISOString(),
  };
  for (const [key, value] of Object.entries(meta)) to.prepare('INSERT INTO meta VALUES (?, ?)').run(key, String(value));
  to.exec('COMMIT; VACUUM');
  to.close();
  from.close();
  fs.rmSync(target, { force: true });
  fs.renameSync(partial, target);
  console.log(`morph.db: ${(fs.statSync(target).size / 1048576).toFixed(1)} MB, ${[...seen.values()].reduce((a, b) => a + b, 0).toLocaleString()} entries, matrix ${m.size_right} x ${m.size_left}`);
}

main();
