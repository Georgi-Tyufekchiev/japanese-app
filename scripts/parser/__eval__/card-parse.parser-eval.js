/**
 * `npm run parser:eval` (with the others): what the phrase parse changes on the sentence card (docs/breakdown.md 6.6).
 * Over every `EVERY`th sentence of the Tanaka corpus (10 by default) it builds the card with and without the parse and
 * counts the sentences where the sentence type or an adverb's negative note differs. Written to
 * .etl-cache/card-parse.txt for reading: there is no gold data for either, so these are read by hand. Every card's type,
 * phrase labels and notes, without the parse (the phone) and with it, go to .etl-cache/card-labels.txt, to diff before and
 * after a card rule changes (docs/breakdown.md 7.5). Needs `npm run parser:train`.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../../../services/db/__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../../../services/db/connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const CACHE = path.resolve(__dirname, '../../../.etl-cache');
const WEIGHTS = path.join(CACHE, 'parser/structure.json');
const EVERY = Number(process.env.EVERY ?? 10);

(hasDictionary && fs.existsSync(WEIGHTS) && fs.existsSync(path.join(CACHE, 'parser/unidic-2.1.2.sqlite')) ? describe : describe.skip)('card with the parse', () => {
  it('counts what changes', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { analyse } = require('../../../utils/parse/lattice');
    const { sentenceCards } = require('../../../utils/sentenceCard');
    const { openMorphDictionary } = require('../nodeDictionary');
    mockDb = createNodeDatabase();
    const morph = openMorphDictionary('2.1.2');
    const trained = JSON.parse(fs.readFileSync(WEIGHTS, 'utf8'));
    const structure = { split: new Map(trained.split), attach: new Map(trained.attach) };
    const options = { analyse: (t) => analyse(t, morph), structure };
    const rows = await mockDb.getAllAsync('SELECT japanese FROM sentences WHERE (flags & 256) = 0 AND id % ? = 0 ORDER BY id', EVERY);

    const types = new Map(); // "wish → statement" -> [text]
    const negations = { same: 0, bothFlip: [], onlyParse: [], onlyLegacy: [] };
    let cards = 0;
    const labels = [];
    const describe = (c) => `${c.type.label} | ${c.phrases.map((p) => `${p.text}[${p.label}]`).join(' ')}${c.notes.length ? ` | ${c.notes.join(' ')}` : ''}`;
    for (let from = 0; from < rows.length; from += 400) {
      const batch = rows.slice(from, from + 400);
      const results = await breakDownTexts(batch.map((r) => r.japanese), options);
      results.forEach((b, i) => {
        const without = sentenceCards(b.pieces, {});
        const withParse = sentenceCards(b.pieces, { phrases: b.phrases });
        labels.push(`${batch[i].japanese}\n  phone: ${without.map(describe).join(' / ')}\n  pc:    ${withParse.map(describe).join(' / ')}`);
        without.forEach((card, k) => {
          cards += 1;
          const other = withParse[k];
          if (card.type.kind !== other.type.kind) {
            const key = `${card.type.kind} → ${other.type.kind}`;
            (types.get(key) ?? types.set(key, []).get(key)).push(card.text);
          }
          const neg = (c) => c.notes.filter((n) => /negative/.test(n)).join(' | ');
          const a = neg(card);
          const p = neg(other);
          if (a === p) negations.same += a ? 1 : 0;
          else if (!a) negations.onlyParse.push(`${card.text}\n    ${p}`);
          else if (!p) negations.onlyLegacy.push(`${card.text}\n    ${a}`);
          else negations.bothFlip.push(`${card.text}\n    legacy: ${a}\n    parse:  ${p}`);
        });
      });
    }

    const lines = [`Tanaka sentences: ${rows.length} (every ${EVERY}th), ${cards} cards`, '', 'Sentence type, without the parse → with it:'];
    for (const [key, list] of [...types].sort((x, y) => y[1].length - x[1].length)) lines.push(`  ${key}: ${list.length}`);
    lines.push('', `Negative notes: same ${negations.same}, only with the parse ${negations.onlyParse.length}, only without ${negations.onlyLegacy.length}, different ${negations.bothFlip.length}`);
    const detail = [];
    for (const [key, list] of types) detail.push('', `== type ${key} (${list.length})`, ...list.slice(0, 40));
    for (const [label, list] of [['negative note only with the parse', negations.onlyParse], ['negative note only without the parse', negations.onlyLegacy], ['negative note differs', negations.bothFlip]]) {
      detail.push('', `== ${label} (${list.length})`, ...list.slice(0, 40));
    }
    fs.writeFileSync(path.join(CACHE, 'card-parse.txt'), [...lines, ...detail].join('\n'));
    fs.writeFileSync(path.join(CACHE, 'card-labels.txt'), labels.join('\n') + '\n');
    console.log(lines.join('\n'));
    morph.close();
  }, 1800000);
});
