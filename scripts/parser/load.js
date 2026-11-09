'use strict';
/**
 * `npm run parser:load -- 2.1.2|3.1.1`: loads an extracted UniDic into a scratch SQLite file
 * (.etl-cache/parser/unidic-<ver>.sqlite) and prints the sizes that decide Phase 0's storage question:
 * lexicon entries, connection matrix (raw and gzipped), and how many matrix rows/columns are duplicates.
 * Scratch only: nothing here goes into dict.db yet (docs/breakdown.md 6.3, 6.4).
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const readline = require('node:readline');
const { DatabaseSync } = require('node:sqlite');

const DIR = path.resolve(__dirname, '../../.etl-cache/parser');

function findDictionaryDir(version) {
  const root = path.join(DIR, `unidic-${version}`);
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop();
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    if (entries.some((e) => e.name === 'matrix.def')) return dir;
    for (const e of entries) if (e.isDirectory()) stack.push(path.join(dir, e.name));
  }
  throw new Error(`no matrix.def under ${root}`);
}

/** One CSV line with "quoted, fields" (UniDic quotes fields that hold commas). */
function splitCsv(line) {
  const out = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { field += '"'; i += 1; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { out.push(field); field = ''; }
    else field += c;
  }
  out.push(field);
  return out;
}

const star = (s) => (s === '*' ? '' : s);

async function lines(file, each) {
  const rl = readline.createInterface({ input: fs.createReadStream(file, 'utf8'), crlfDelay: Infinity });
  for await (const line of rl) if (line.length > 0) each(line);
}

async function main() {
  const version = process.argv[2] ?? '2.1.2';
  const src = findDictionaryDir(version);
  const out = path.join(DIR, `unidic-${version}.sqlite`);
  for (const f of [out, `${out}-journal`]) if (fs.existsSync(f)) fs.rmSync(f);
  const db = new DatabaseSync(out);
  db.exec(`
    PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
    CREATE TABLE lexicon (surface TEXT NOT NULL, left_id INTEGER, right_id INTEGER, cost INTEGER,
      pos TEXT, c_type TEXT, c_form TEXT, kana TEXT, lemma TEXT, pron TEXT);
    CREATE TABLE char_class (name TEXT PRIMARY KEY, invoke INTEGER, grp INTEGER, length INTEGER);
    CREATE TABLE char_map (first INTEGER, last INTEGER, name TEXT, extra TEXT);
    CREATE TABLE unk (name TEXT, left_id INTEGER, right_id INTEGER, cost INTEGER, pos TEXT, c_type TEXT, c_form TEXT);
    CREATE TABLE matrix (size_right INTEGER, size_left INTEGER, data BLOB);`);

  // lex.csv (a single file in 2.1.2; 3.1.1 splits it: take every lex*.csv).
  const lexFiles = fs.readdirSync(src).filter((f) => /^lex.*\.csv$/.test(f));
  const insert = db.prepare('INSERT INTO lexicon VALUES (?,?,?,?,?,?,?,?,?,?)');
  let entries = 0;
  let maxSurface = 0;
  let skipped = 0;
  db.exec('BEGIN');
  for (const file of lexFiles) {
    await lines(path.join(src, file), (line) => {
      const f = splitCsv(line);
      // Single digits and letters are left out, as unidic-lite does, so a number or a word in Latin letters is
      // one unknown word (2013, SATC) instead of one token per character.
      if (/^[0-9A-Za-z０-９Ａ-Ｚａ-ｚ]$/.test(f[0])) {
        skipped += 1;
        return;
      }
      const pos = f.slice(4, 8).map(star).join('-').replace(/-+$/, '');
      insert.run(f[0], +f[1], +f[2], +f[3], pos, star(f[8]), star(f[9]), star(f[10]), star(f[11]), star(f[13]));
      entries += 1;
      maxSurface = Math.max(maxSurface, Array.from(f[0]).length);
    });
  }
  db.exec('COMMIT; CREATE INDEX lexicon_surface ON lexicon(surface)');
  console.log(`lexicon: ${entries.toLocaleString()} entries, longest surface ${maxSurface} chars, ${skipped} single digits/letters left out, files ${lexFiles.join(', ')}`);

  // char.def and unk.def
  const insClass = db.prepare('INSERT INTO char_class VALUES (?,?,?,?)');
  const insMap = db.prepare('INSERT INTO char_map VALUES (?,?,?,?)');
  const insUnk = db.prepare('INSERT INTO unk VALUES (?,?,?,?,?,?,?)');
  for (const raw of fs.readFileSync(path.join(src, 'char.def'), 'utf8').replace(/\r\n/g, '\n').split('\n')) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    if (parts[0].startsWith('0x')) {
      const [a, b] = parts[0].split('..');
      insMap.run(parseInt(a, 16), parseInt(b ?? a, 16), parts[1], parts.slice(2).join(' '));
    } else insClass.run(parts[0], +parts[1], +parts[2], +parts[3]);
  }
  for (const raw of fs.readFileSync(path.join(src, 'unk.def'), 'utf8').replace(/\r\n/g, '\n').split('\n')) {
    if (!raw.trim()) continue;
    const f = splitCsv(raw);
    insUnk.run(f[0], +f[1], +f[2], +f[3], f.slice(4, 8).map(star).join('-').replace(/-+$/, ''), star(f[8] ?? ''), star(f[9] ?? ''));
  }

  // matrix.def: "right_id left_id cost" after a "rightSize leftSize" header; previous word's right id first.
  // Read in chunks and parsed by hand (3.1.1's is 3.7 GB of text).
  let rightSize = 0;
  let leftSize = 0;
  let matrix = null;
  let filled = 0;
  let outOfRange = 0;
  {
    const fields = [0, 0, 0];
    let field = 0;
    let value = 0;
    let negative = false;
    let inNumber = false;
    let header = true;
    const endNumber = () => {
      if (inNumber) fields[field] = negative ? -value : value;
      inNumber = false;
      value = 0;
      negative = false;
    };
    const endLine = () => {
      endNumber();
      if (field >= 1) {
        if (header) {
          rightSize = fields[0];
          leftSize = fields[1];
          matrix = new Int16Array(rightSize * leftSize);
          header = false;
        } else if (field >= 2) {
          const cost = fields[2];
          if (cost > 32767 || cost < -32768) outOfRange += 1;
          matrix[fields[0] * leftSize + fields[1]] = cost;
          filled += 1;
        }
      }
      field = 0;
    };
    for await (const chunk of fs.createReadStream(path.join(src, 'matrix.def'), { highWaterMark: 1 << 24 })) {
      for (let i = 0; i < chunk.length; i += 1) {
        const c = chunk[i];
        if (c >= 48 && c <= 57) {
          value = value * 10 + (c - 48);
          inNumber = true;
        } else if (c === 45) negative = true;
        else if (c === 32) {
          endNumber();
          field += 1;
        } else if (c === 10) endLine();
      }
    }
    endLine();
  }
  const bytes = Buffer.from(matrix.buffer);
  db.prepare('INSERT INTO matrix VALUES (?,?,?)').run(rightSize, leftSize, bytes);
  const gz = zlib.gzipSync(bytes, { level: 9 }).length;

  // How many right-id rows / left-id columns are exact copies of another (merging them loses nothing).
  const hash = (buffer) => crypto.createHash('md5').update(buffer).digest('hex');
  const rows = new Set();
  for (let r = 0; r < rightSize; r += 1) rows.add(hash(Buffer.from(matrix.buffer, r * leftSize * 2, leftSize * 2)));
  const cols = new Set();
  const col = new Int16Array(rightSize);
  for (let c = 0; c < leftSize; c += 1) {
    for (let r = 0; r < rightSize; r += 1) col[r] = matrix[r * leftSize + c];
    cols.add(hash(Buffer.from(col.buffer)));
  }
  db.close();
  const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
  console.log(
    [
      `matrix: ${rightSize} x ${leftSize} (${filled.toLocaleString()} cells given, ${outOfRange} outside Int16)`,
      `  raw Int16 ${mb(bytes.length)}, gzipped ${mb(gz)}`,
      `  distinct right rows ${rows.size}, distinct left columns ${cols.size} (merging duplicates: ${mb(rows.size * cols.size * 2)})`,
      `scratch file ${out}: ${mb(fs.statSync(out).size)}`,
    ].join('\n'),
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
