'use strict';
/**
 * A `MorphDictionary` (utils/parse/lattice.ts) over a scratch file made by `npm run parser:load`: lexicon rows
 * answered by an indexed query per batch, the whole connection matrix held as an Int16Array.
 */
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DIR = path.resolve(__dirname, '../../.etl-cache/parser');

function openMorphDictionary(version) {
  const db = new DatabaseSync(path.join(DIR, `unidic-${version}.sqlite`), { readOnly: true });
  const m = db.prepare('SELECT size_right, size_left, data FROM matrix').get();
  const leftSize = m.size_left;
  const matrix = new Int16Array(m.data.buffer, m.data.byteOffset, m.data.byteLength / 2);
  const classes = new Map(db.prepare('SELECT * FROM char_class').all().map((c) => [c.name, c]));
  const ranges = db.prepare('SELECT first, last, name FROM char_map').all();
  const unk = new Map();
  for (const u of db.prepare('SELECT * FROM unk').all()) {
    const entry = {
      surface: '', leftId: u.left_id, rightId: u.right_id, cost: u.cost, pos: u.pos,
      cType: u.c_type, cForm: u.c_form, kana: '', lemma: '',
    };
    unk.set(u.name, [...(unk.get(u.name) ?? []), entry]);
  }
  const maxSurfaceLength = db.prepare('SELECT MAX(LENGTH(surface)) AS n FROM lexicon').get().n;
  const select = db.prepare(
    'SELECT * FROM lexicon WHERE surface IN (SELECT value FROM json_each(?))',
  );
  const classCache = new Map();

  return {
    maxSurfaceLength: Math.min(maxSurfaceLength, 40),
    entries(surfaces) {
      const out = new Map();
      for (const r of select.all(JSON.stringify(surfaces))) {
        const entry = {
          surface: r.surface, leftId: r.left_id, rightId: r.right_id, cost: r.cost, pos: r.pos,
          cType: r.c_type, cForm: r.c_form, kana: r.kana, lemma: r.lemma,
        };
        const list = out.get(r.surface);
        if (list) list.push(entry);
        else out.set(r.surface, [entry]);
      }
      return out;
    },
    cost: (right, left) => matrix[right * leftSize + left],
    charClass(cp) {
      let name = classCache.get(cp);
      if (name === undefined) {
        name = 'DEFAULT';
        // Later definitions in char.def win.
        for (let i = ranges.length - 1; i >= 0; i -= 1) {
          if (cp >= ranges[i].first && cp <= ranges[i].last) {
            name = ranges[i].name;
            break;
          }
        }
        classCache.set(cp, name);
      }
      return name;
    },
    classInfo(name) {
      const c = classes.get(name) ?? classes.get('DEFAULT');
      return { invoke: c.invoke === 1, group: c.grp === 1, length: c.length };
    },
    unknownEntries: (name) => unk.get(name) ?? unk.get('DEFAULT') ?? [],
    close: () => db.close(),
  };
}

module.exports = { openMorphDictionary };
