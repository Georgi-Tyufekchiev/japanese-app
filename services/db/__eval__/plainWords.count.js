/** @jest-environment node */
/**
 * `node scripts/plain-words.js` (scripts/plain-words.js), one part of the corpus: which meaning of each word with several the
 * human translations of the example sentences say (docs/japanese-quality.md 3). A word a rule settles is left out.
 */
const { writeFileSync } = require('node:fs');
const { createNodeDatabase } = require('../__testSupport__/nodeDatabase');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
const [PART, OF] = (process.env.PLAIN_PART ?? '0/1').split('/').map(Number);

it('counts the meanings the translations say', async () => {
  mockDb = createNodeDatabase();
  const { breakDownTexts } = require('../breakdown');
  const { stems } = require('../../../utils/fittingGloss');
  const { companionsOf } = require('../../../utils/companions');
  const { meansAlike } = require('../../../utils/glossLikeness');
  const { isListedPlain } = require('../../../utils/everydaySense');
  const { FLAG_AI } = require('../../../utils/exampleRanking');
  const rows = await mockDb.getAllAsync(`SELECT id, japanese, english FROM sentences WHERE id % ${OF} = ${PART} AND flags & ${FLAG_AI} = 0 AND english <> '' ORDER BY id`);
  const glossStems = new Map();
  const of = (word) => {
    if (!glossStems.has(word.id)) glossStems.set(word.id, word.senses.map((s) => s.glosses.map((g) => stems(g.replace(/\([^)]*\)/g, ' '))).filter((g) => g.length > 0)));
    return glossStems.get(word.id);
  };
  // which of its meanings come to the same as the first
  const alike = new Map();
  const first = (word) => {
    if (!alike.has(word.id)) alike.set(word.id, word.senses.map((s, at) => at === 0 || meansAlike(s.glosses.join('; '), word.senses[0].glosses.join('; '))));
    return alike.get(word.id);
  };
  const counts = {};
  for (let i = 0; i < rows.length; i += 500) {
    const part = rows.slice(i, i + 500);
    const broken = await breakDownTexts(part.map((r) => r.japanese));
    broken.forEach(({ pieces }, n) => {
      const english = new Set(stems(part[n].english));
      pieces.forEach((p, at) => {
        if (p.kind !== 'word' || p.settled || p.match.word.senses.length < 2) return;
        const fits = of(p.match.word).map((glosses) => glosses.some((g) => g.every((s) => english.has(s))));
        const count = (counts[p.match.word.id] ??= { word: p.match.word.word, listed: isListedPlain(p.match.word), n: 0, usual: 0, first: 0, other: 0, with: {} });
        // "front desk" says the second meaning of フロント, though "front" is in it: a longer gloss that holds the first one's words
        const longest = (sense) => Math.max(0, ...of(p.match.word)[sense].filter((g) => g.every((s) => english.has(s))).map((g) => g.length));
        const inside = fits.findIndex((fit, sense) => fit && !first(p.match.word)[sense] && of(p.match.word)[sense].some((g) => g.length > longest(0) && g.every((s) => english.has(s)) && of(p.match.word)[0].some((f) => f.length === longest(0) && f.every((s) => g.includes(s)))));
        if (fits[0] && inside > 0) fits[0] = false;
        const said = fits[0] ? 0 : inside > 0 ? inside : fits.indexOf(true);
        if (said === 0) count.first += 1;
        else if (said > 0) count.other += 1;
        const usual = fits.some((fit, sense) => fit && first(p.match.word)[sense]);
        count.n += 1;
        if (usual) count.usual += 1;
        for (const word of companionsOf(pieces, at)) {
          const pair = (count.with[word] ??= { n: 0, usual: 0, other: 0 });
          pair.n += 1;
          if (usual) pair.usual += 1;
          else if (said > 0) pair.other += 1;
        }
      });
    });
  }
  writeFileSync(process.env.PLAIN_OUT, JSON.stringify(counts));
}, 3_600_000);
