/** @jest-environment node */
/**
 * Common words written in kana, as Reels has them (`__testSupport__/kanaWords.js`, docs/japanese-quality.md 5). Read-only. Run it with
 * `node scripts/japanese-quality/report.mjs`. REPORT_HALF: 0 is for tuning, 1 is held out. REPORT_OUT: the JSON to write.
 */
const fs = require('node:fs');
const { createNodeDatabase } = require('../__testSupport__/nodeDatabase');
const { measureKana } = require('../__testSupport__/kanaWords');
let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

it('measures common words in kana', async () => {
  mockDb = createNodeDatabase();
  const { counts, wrongs } = await measureKana({ half: Number(process.env.REPORT_HALF ?? 0) });
  fs.writeFileSync(process.env.REPORT_OUT, `${JSON.stringify({ ...counts, wrongs: wrongs.map((w) => w.text) }, null, 1)}\n`);
}, 300000);
