/**
 * Throwaway helper for the PC song prototypes (docs/songs.md 9; scripts/prototypes/songsData.js sets the env vars):
 * SONGS_PROTO_IN is a JSON file {"lines": [text, ...]}, SONGS_PROTO_OUT receives {"lines": [[piece, ...], ...]}, the
 * breakdown of each line under the current assets/dict.db (the 2.1.2 hybrid variant when .etl-cache has it).
 * Without the env vars this file does nothing, and it is not an `npm test` file (only `*.eval.js` under `__eval__`).
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const IN = process.env.SONGS_PROTO_IN;
const OUT = process.env.SONGS_PROTO_OUT;
const HYBRID_FILE = path.resolve(__dirname, '../../../.etl-cache/parser/unidic-2.1.2.sqlite');
const BATCH = 100;
const GLOSS_MAX = 40;

const clip = (s) => (s.length > GLOSS_MAX ? `${s.slice(0, GLOSS_MAX - 1).trimEnd()}…` : s);

function glossOf(piece) {
  if (piece.kind === 'word') {
    const { word } = piece.match;
    const first = word.senses && word.senses[0] && word.senses[0].glosses.length > 0 ? word.senses[0].glosses.slice(0, 2).join('; ') : word.meaning;
    return first ? clip(first) : null;
  }
  if (piece.kind === 'grammar') return piece.grammar.meaning ? clip(piece.grammar.meaning) : null;
  return null;
}

/** Furigana segments as plain data; the reading of the piece is the segments joined (null when no kanji has one). */
function readingOf(furigana) {
  if (!furigana.some((s) => s.reading)) return null;
  return furigana.map((s) => s.reading || s.text).join('');
}

function sungOf(piece) {
  if (!piece.sung || piece.sung.length === 0) return null;
  if (piece.sung.length === 1 && piece.sung[0].text === piece.text) return piece.sung[0].reading;
  return piece.sung.map((s) => `${s.text}=${s.reading}`).join(' ');
}

function toPiece(p) {
  if (p.kind === 'punctuation') {
    return { surface: p.text, reading: null, kind: 'punct', wordId: null, gloss: null, sung: null, furigana: [{ text: p.text, reading: null }] };
  }
  const furigana = p.furigana.map((s) => ({ text: s.text, reading: s.reading || null }));
  return {
    surface: p.text,
    reading: readingOf(p.furigana),
    kind: p.kind,
    wordId: p.kind === 'word' ? p.match.word.id : null,
    gloss: glossOf(p),
    sung: sungOf(p),
    furigana,
  };
}

(IN && OUT && hasDictionary ? describe : describe.skip)('song prototype data', () => {
  it('breaks the lines down', async () => {
    mockDb = createNodeDatabase();
    const { breakDownTexts } = require('../breakdown');
    const { lines } = JSON.parse(fs.readFileSync(IN, 'utf8'));
    const options = {};
    if (fs.existsSync(HYBRID_FILE)) {
      const { analyse } = require('../../../utils/parse/lattice');
      const { openMorphDictionary } = require('../../../scripts/parser/nodeDictionary');
      const morph = openMorphDictionary('2.1.2');
      options.analyse = (text) => analyse(text, morph);
    }
    const out = [];
    for (let i = 0; i < lines.length; i += BATCH) {
      const results = await breakDownTexts(lines.slice(i, i + BATCH), options);
      for (const r of results) out.push(r.pieces.map(toPiece));
    }
    fs.writeFileSync(OUT, JSON.stringify({ hybrid: !!options.analyse, lines: out }));
    console.log(`songs prototype: ${lines.length} lines, ${options.analyse ? 'hybrid' : 'plain'} breakdown`);
  }, 600000);
});
