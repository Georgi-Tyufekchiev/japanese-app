/**
 * Compares utils/parse/lattice.ts (over the UniDic 2.1.2 scratch file) with MeCab (fugashi + unidic-lite) on the
 * GSD test text, token for token. A difference is either our bug (connection index order, unknown-word rules) or
 * one of unidic-lite's documented edits; the listed examples tell which. Run first:
 *   .etl-cache/parser/venv/Scripts/python -I scripts/parser/oracle.py .etl-cache/parser/ja_gsd-ud-test.conllu .etl-cache/parser/oracle-test.json
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { analyse } = require('../../../utils/parse/lattice');
const { openMorphDictionary } = require('../nodeDictionary');

const DIR = path.resolve(__dirname, '../../../.etl-cache/parser');
const ORACLE = path.join(DIR, 'oracle-test.json');
const CONLLU = path.join(DIR, 'ja_gsd-ud-test.conllu');

function texts(file) {
  const out = [];
  let tokens = [];
  for (const line of fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n')) {
    if (line === '') {
      if (tokens.length) out.push(tokens.join(''));
      tokens = [];
    } else if (!line.startsWith('#')) {
      const f = line.split('\t');
      if (/^\d+$/.test(f[0])) tokens.push(f[1]);
    }
  }
  if (tokens.length) out.push(tokens.join(''));
  return out;
}

(fs.existsSync(ORACLE) && fs.existsSync(path.join(DIR, 'unidic-2.1.2.sqlite')) ? describe : describe.skip)(
  'lattice vs MeCab',
  () => {
    it('measures', () => {
      const dict = openMorphDictionary('2.1.2');
      const oracle = JSON.parse(fs.readFileSync(ORACLE, 'utf8'));
      const all = texts(CONLLU);
      let same = 0;
      let tokensOurs = 0;
      let tokensOracle = 0;
      const examples = [];
      all.forEach((text, i) => {
        const ours = analyse(text, dict).map((m) => m.surface);
        tokensOurs += ours.length;
        tokensOracle += oracle[i].length;
        if (ours.join(' ') === oracle[i].join(' ')) same += 1;
        else if (examples.length < 12) examples.push(`ours   ${ours.join(' | ')}\n  mecab  ${oracle[i].join(' | ')}`);
      });
      console.log(
        `lattice vs MeCab on ${all.length} sentences: identical ${same} (${Math.round((1000 * same) / all.length) / 10}%), ` +
          `tokens ours ${tokensOurs} / mecab ${tokensOracle}\n${examples.join('\n')}`,
      );
      dict.close();
    }, 600000);
  },
);
