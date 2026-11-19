/**
 * `nearDuplicateKey` of the phone and the reader (`utils/exampleRanking.ts`) must be the ETL's
 * (`scripts/etl/sentenceScore.js`): a saved line and a corpus line meet by this key at query time, and the ETL
 * collapses the corpus by it (docs/example-sentences.md 3.5). Checked on every line of the labelled fixture.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const { nearDuplicateKey: etlKey } = require('../../scripts/etl/sentenceScore');
const { nearDuplicateKey } = require('../exampleRanking');

const FIXTURE = path.join(__dirname, '..', '..', 'scripts', 'etl', '__tests__', 'fixtures', 'example-sentences-labelled.tsv');

describe('nearDuplicateKey against the ETL', () => {
  const lines = fs
    .readFileSync(FIXTURE, 'utf8')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => line.split('\t')[3]);

  it('gives the same key on every line of the labelled fixture', () => {
    expect(lines.length).toBeGreaterThan(100);
    const different = lines.filter((japanese) => nearDuplicateKey(japanese) !== etlKey(japanese));
    expect(different).toEqual([]);
  });

  it('gives the same key on lines with width, punctuation and final particles to fold', () => {
    for (const japanese of ['誰かいる？', '誰かいるの？', '行くよね。', 'ＡＢＣ　です', '「いいね」', 'そうかな…', 'ああ・うん']) {
      expect(nearDuplicateKey(japanese)).toBe(etlKey(japanese));
    }
  });
});
