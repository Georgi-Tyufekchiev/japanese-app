/**
 * `npm run parser:eval` (with the others): the spoken-style probe lines of docs/breakdown.md 7.2 through the PC
 * pipeline (the analysis and the structure, as structure.parser-eval.js does): pieces, phrases, the card's labels,
 * type and notes. Written to .etl-cache/spoken-eval.txt; run before and after each spoken step (Q7, Q8) and diff.
 * Reading material, not a score. `SPOKEN_LINES=<file>` reads other lines, `SPOKEN_OUT=<name.txt>` writes beside it;
 * each word's furigana and English (what the reader shows under it) come on the `shown:` line.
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
const LINES = fs
  .readFileSync(process.env.SPOKEN_LINES ? path.resolve(process.env.SPOKEN_LINES) : path.join(__dirname, 'spoken-lines.txt'), 'utf8')
  .replace(/\r\n/g, '\n')
  .split('\n')
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith('#'));

const show = (p) =>
  p.kind === 'word'
    ? `${p.text}=${p.match.word.word}${p.match.steps.length ? `(${p.match.steps.join(' > ')})` : ''}`
    : p.kind === 'grammar'
      ? `${p.text}[${p.grammar.meaning}]`
      : p.kind === 'unknown'
        ? `${p.text}=?`
        : p.text;

const ruby = (p) => (p.furigana ?? []).map((f) => (f.reading ? `${f.text}(${f.reading})` : f.text)).join('');

(hasDictionary && fs.existsSync(WEIGHTS) && fs.existsSync(path.join(CACHE, 'parser/unidic-2.1.2.sqlite')) ? describe : describe.skip)('spoken', () => {
  it('writes the probe lines', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { analyse } = require('../../../utils/parse/lattice');
    const { sentenceCards } = require('../../../utils/sentenceCard');
    const { baseGloss, englishForm } = require('../../../utils/formEnglish');
    const isVerb = (c) => Boolean(c?.startsWith('v') && c !== 'vs');
    // As the reader's gloss() (reader/src/ui/gloss.ts).
    const english = ({ match: { word, steps } }) => {
      const first = word.senses[0]?.glosses[0] ?? word.meaning;
      const verb = isVerb(word.conjugation);
      return (steps.length > 0 && word.conjugation ? englishForm(first, steps, verb) : null) ?? baseGloss(first, verb);
    };
    const { openMorphDictionary } = require('../nodeDictionary');
    mockDb = createNodeDatabase();
    const NAMES = path.join(CACHE, 'names.db');
    if (fs.existsSync(NAMES)) await mockDb.runAsync('ATTACH DATABASE ? AS names', NAMES);
    const morph = openMorphDictionary('2.1.2');
    const trained = JSON.parse(fs.readFileSync(WEIGHTS, 'utf8'));
    const structure = { split: new Map(trained.split), attach: new Map(trained.attach) };
    const plain = await breakDownTexts(LINES);
    const parsed = await breakDownTexts(LINES, { analyse: (t) => analyse(t, morph), structure });
    const out = LINES.map((text, i) => {
      const b = parsed[i];
      const cards = sentenceCards(b.pieces, { phrases: b.phrases });
      const card = cards
        .map((c) => {
          const phrases = c.phrases.map((p) => `${p.text}[${p.label}${p.describes !== null ? ` ⇒${p.describes}` : ''}]`).join(' ');
          const extra = [`type: ${c.type.label} (${c.type.politeness})`, ...c.notes.map((n) => `note: ${n}`), ...c.points.map((pt) => `point: ${pt.pattern ?? '-'} ${pt.text}`)];
          return [phrases, ...extra].join('\n    ');
        })
        .join('\n  / ');
      return [
        text,
        `  phone:  ${plain[i].pieces.filter((p) => p.kind !== 'punctuation').map(show).join(' ')}`,
        `  pieces: ${b.pieces.filter((p) => p.kind !== 'punctuation').map(show).join(' ')}`,
        `  shown:  ${b.pieces.filter((p) => p.kind === 'word').map((p) => `${ruby(p) || p.text} “${english(p)}”`).join(' ')}`,
        `  card:   ${card}`,
      ].join('\n');
    });
    fs.writeFileSync(path.join(CACHE, process.env.SPOKEN_OUT ? path.basename(process.env.SPOKEN_OUT) : 'spoken-eval.txt'), out.join('\n\n') + '\n');
    morph.close();
  }, 300000);
});
