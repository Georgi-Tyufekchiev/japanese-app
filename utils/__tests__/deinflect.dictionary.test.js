/**
 * Round trip over every verb and adjective in the built dictionary: each form the conjugation table
 * shows must deinflect back to its dictionary word. Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const { conjugate } = require('../conjugation');
const { deinflect, matchesConjugation } = require('../deinflect');

const DICT_PATH = path.resolve(__dirname, '../../assets/dict.db');
const describeIfBuilt = fs.existsSync(DICT_PATH) ? describe : describe.skip;

describeIfBuilt('deinflection over the dictionary', () => {
  it('finds every conjugated form of every verb and adjective', () => {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(DICT_PATH, { readOnly: true, timeout: 10000 });
    const words = db.prepare('SELECT word, reading, conjugation FROM words WHERE conjugation IS NOT NULL').all();
    db.close();

    const misses = [];
    let checked = 0;
    for (const w of words) {
      // A noun + する is found as <noun>する (a する verb), then the noun.
      const term = w.conjugation === 'vs' ? `${w.word}する` : w.word;
      const code = w.conjugation === 'vs' ? 'vs-i' : w.conjugation;
      for (const form of conjugate(w.word, w.reading, w.conjugation)) {
        const pairs = [[form.reading, w.conjugation === 'vs' ? `${w.reading}する` : w.reading]];
        // ある's negative is plain ない: no kanji left to find 有る by, so only the reading is checked.
        if (form.written !== form.reading || w.word === w.reading) pairs.push([form.written, term]);
        for (const [text, base] of pairs) {
          checked += 1;
          const found = deinflect(text).some((d) => d.term === base && matchesConjugation(d.type, code));
          if (!found) misses.push(`${w.word} ${form.key}: ${text}`);
        }
      }
    }
    expect(checked).toBeGreaterThan(200000);
    expect(misses.slice(0, 20)).toEqual([]);
  });
});
