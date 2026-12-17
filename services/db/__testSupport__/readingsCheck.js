/**
 * The hand-judged readings of kana forms (services/db/__eval__/readings.heldout.json): which dictionary word a piece of the
 * breakdown must be matched to. Shared by the readings eval (services/db/__eval__/readings.eval.js, counts) and
 * breakdown.readings.integration.test.js (the dev lines must all pass).
 */
const fs = require('node:fs');
const path = require('node:path');

const FILE = path.resolve(__dirname, '../__eval__/readings.heldout.json');
const loadReadings = () => JSON.parse(fs.readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n'));

/**
 * The expectations of one line that the breakdown does not meet. An item is [surface, target]: "#" is a grammar piece, any
 * other target a word piece with that dictionary spelling; the piece's text contains the surface; a leading "!" means none.
 */
function failures(pieces, expect) {
  const out = [];
  for (const [surface, rawTarget] of expect) {
    const negative = rawTarget.startsWith('!');
    const target = negative ? rawTarget.slice(1) : rawTarget;
    const found = pieces.some((p) => p.text.includes(surface) && (target === '#' ? p.kind === 'grammar' : p.kind === 'word' && p.match.word.word === target));
    if (found === negative) out.push(`${surface} ${rawTarget}`);
  }
  return out;
}

module.exports = { loadReadings, failures };
