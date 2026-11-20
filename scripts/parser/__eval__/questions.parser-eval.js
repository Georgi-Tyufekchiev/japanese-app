/**
 * `npm run parser:eval` (with the others): questions without a question mark (docs/breakdown.md 7.5). Songs never have
 * ？ and many subtitle lines don't, so the card must tell a question from its words. Gold: the Tanaka sentences of
 * dict.db that are one sentence, with the final ？ / 。 / ！ taken off; the card's type "question" against
 * whether the English ends in "?" (the Japanese is no gold: Tanaka ends most questions in か。, not ？). SAMPLE=dev (odd
 * ids, for tuning) or test (even ids). Written to
 * .etl-cache/questions-eval-<sample>.txt: the figures, then every sentence read as a question and every missed one.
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
const SAMPLE = process.env.SAMPLE === 'test' ? 'test' : 'dev';
/** Wondering (〜だろう, 〜かしら) is listed, not scored: its English is often "I wonder …", with no "?". */
const ASKING = new Set(['question']);

(hasDictionary ? describe : describe.skip)('questions without a mark', () => {
  it('reads them from the words', async () => {
    const { breakDownTexts } = require('../../../services/db/breakdown');
    const { sentenceCards } = require('../../../utils/sentenceCard');
    mockDb = createNodeDatabase();
    const rows = await mockDb.getAllAsync('SELECT id, japanese, english FROM sentences WHERE (flags & 256) = 0 AND id % 2 = ? ORDER BY id', SAMPLE === 'dev' ? 1 : 0);
    // One sentence, ending in one mark.
    const items = rows
      .map((r) => ({ ja: r.japanese.trim(), en: (r.english ?? '').trim() }))
      .filter(({ ja, en }) => /^[^。？！?!]+[。？！?!]$/.test(ja) && en && !/[?!.]["”']?\s+\S/.test(en))
      .map(({ ja, en }) => ({ text: ja.slice(0, -1), gold: /\?["”']?$/.test(en) }));
    const hits = [];
    const wondering = [];
    const misses = [];
    let tp = 0;
    let fp = 0;
    let fn = 0;
    for (let from = 0; from < items.length; from += 400) {
      const batch = items.slice(from, from + 400);
      const results = await breakDownTexts(batch.map((i) => i.text));
      results.forEach((b, k) => {
        const cards = sentenceCards(b.pieces);
        const asked = cards.length > 0 && ASKING.has(cards[cards.length - 1].type.kind);
        const { text, gold } = batch[k];
        if (asked && gold) tp += 1;
        if (asked && !gold) fp += 1;
        if (!asked && gold) fn += 1;
        if (cards[cards.length - 1]?.type.kind === 'wondering') wondering.push(`${gold ? '?' : '.'} ${text}`);
        if (asked) hits.push(`${gold ? '✓' : '✗'} ${text}  [${cards[cards.length - 1].type.label}]`);
        else if (gold) misses.push(`  ${text}  [${cards[cards.length - 1]?.type.label}]`);
      });
    }
    const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(1)}%` : '-');
    const head = [
      `${SAMPLE}: ${items.length} sentences, ${tp + fn} questions`,
      `read as a question: ${tp + fp}, precision ${pct(tp, tp + fp)}, recall ${pct(tp, tp + fn)}`,
    ];
    fs.writeFileSync(path.join(CACHE, `questions-eval-${SAMPLE}.txt`), [...head, '', '== read as a question', ...hits, '', '== wondering (not scored)', ...wondering, '', '== questions missed', ...misses].join('\n') + '\n');
    console.log(head.join('\n'));
  }, 1800000);
});
