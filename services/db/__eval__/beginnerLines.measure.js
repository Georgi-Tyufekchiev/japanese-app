/** @jest-environment node */
/**
 * Measures what the hand-checked beginner lines come out as (docs/japanese-quality.md 4): the words a song line gets wrong
 * (cut, reading, meaning) and how many of those a Reels quiz would grade, and the same for the plain breakdown. No pass or
 * fail; `beginnerLines.integration.test.js` pins the results. Run:
 *   npx jest --testMatch "**\/__eval__/beginnerLines.measure.js"
 * PROBE_SET=beginnerLinesHeldOut takes the lines no rule may be tuned on; PROBE_OUT=<file> writes there, not to the console.
 */
const { createNodeDatabase } = require('../__testSupport__/nodeDatabase');
const { measure, readLines } = require('../__testSupport__/beginnerLines');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

it('measures the beginner lines', async () => {
  mockDb = createNodeDatabase();
  const lines = readLines(process.env.PROBE_SET || 'beginnerLines');
  const { song, plain } = await measure(lines);
  const report = [['song', song], ['plain', plain]].map(([name, { counts, wrong }]) => `${name} ${JSON.stringify(counts)}\n${wrong.map((w) => w.text).join('\n')}`).join('\n') + '\n';
  if (process.env.PROBE_OUT) require('fs').writeFileSync(process.env.PROBE_OUT, report);
  else process.stdout.write(report);
}, 120000);
