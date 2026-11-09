/**
 * `npm run parser:eval`: scores the morphological analyser (utils/parse/lattice.ts over a UniDic scratch file)
 * against UD Japanese-GSD: segmentation F1 over character spans, then, on tokens both sides agree on, part of
 * speech, lemma and reading accuracy. `PARSER=2.1.2|3.1.1` picks the dictionary, `SPLIT=test|dev|train` the
 * file (test by default; never tune on it), `LIMIT=n` the first n sentences. Not part of `npm test`.
 * Needs `npm run parser:fetch` and `npm run parser:load`. docs/breakdown.md 6.3.
 *
 * Readings are compared with UnidicInfo's first field (lForm) in hiragana, not with the pronunciation, which
 * writes long vowels with ー (トーキョー).
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const { analyse, toHiragana } = require('../../../utils/parse/lattice');
const { openMorphDictionary } = require('../nodeDictionary');

const DIR = path.resolve(__dirname, '../../../.etl-cache/parser');
const VERSION = process.env.PARSER ?? '2.1.2';
const SPLIT = process.env.SPLIT ?? 'test';
const LIMIT = Number(process.env.LIMIT ?? 0);
const FILE = path.join(DIR, `ja_gsd-ud-${SPLIT}.conllu`);
const SCRATCH = path.join(DIR, `unidic-${VERSION}.sqlite`);
const LAST_RUN = path.join(DIR, `eval-${VERSION}-${SPLIT}.json`);

function parseConllu(text) {
  const sentences = [];
  let tokens = [];
  for (const line of text.replace(/\r\n/g, '\n').split('\n')) {
    if (line.trim() === '') {
      if (tokens.length) sentences.push(tokens);
      tokens = [];
    } else if (!line.startsWith('#')) {
      const f = line.split('\t');
      if (/^\d+$/.test(f[0])) {
        const info = /UnidicInfo=([^|]*)/.exec(f[9])?.[1] ?? '';
        tokens.push({ form: f[1], lemma: f[2], xpos: f[4], kana: toHiragana(info.split(',')[0] ?? '') });
      }
    }
  }
  if (tokens.length) sentences.push(tokens);
  return sentences;
}

const pct = (a, b) => (b === 0 ? 0 : Math.round((1000 * a) / b) / 10);
// GSD writes 助動詞-助動詞 where UniDic 2.1.2 has just 助動詞: compare level 2 only where both have one.
const pos2 = (parts) => (parts[0] === '助動詞' ? '助動詞' : parts.slice(0, 2).join('-'));

(fs.existsSync(FILE) && fs.existsSync(SCRATCH) ? describe : describe.skip)(`morphology vs GSD ${SPLIT}`, () => {
  it('measures', () => {
    const dict = openMorphDictionary(VERSION);
    let sentences = parseConllu(fs.readFileSync(FILE, 'utf8'));
    if (LIMIT > 0) sentences = sentences.slice(0, LIMIT);
    const t = { gold: 0, ours: 0, hit: 0, pos1: 0, pos2: 0, lemma: 0, reading: 0, readingChecked: 0 };
    const confusions = new Map();
    const started = Date.now();
    for (const tokens of sentences) {
      // GSD tokens joined are the text; offsets are then UTF-16 positions in it.
      const text = tokens.map((k) => k.form).join('');
      const spans = new Map();
      let at = 0;
      for (const k of tokens) {
        spans.set(`${at}-${at + k.form.length}`, k);
        at += k.form.length;
      }
      const ours = analyse(text, dict);
      t.gold += tokens.length;
      t.ours += ours.length;
      for (const m of ours) {
        const gold = spans.get(`${m.start}-${m.start + m.surface.length}`);
        if (!gold) continue;
        t.hit += 1;
        const goldPos = gold.xpos.split('-');
        if (goldPos[0] === m.pos[0]) t.pos1 += 1;
        if (pos2(goldPos) === pos2(m.pos)) t.pos2 += 1;
        else {
          const key = `${gold.form} gold ${pos2(goldPos)} / ours ${pos2(m.pos)}`;
          confusions.set(key, (confusions.get(key) ?? 0) + 1);
        }
        if (m.lemma === gold.lemma) t.lemma += 1;
        if (gold.kana) {
          t.readingChecked += 1;
          if (m.reading === gold.kana) t.reading += 1;
        }
      }
    }
    const ms = Date.now() - started;
    const precision = t.hit / t.ours;
    const recall = t.hit / t.gold;
    const figures = {
      sentences: sentences.length,
      segmentationF1: Math.round((1000 * 2 * precision * recall) / (precision + recall)) / 10,
      segmentationPrecision: pct(t.hit, t.ours),
      segmentationRecall: pct(t.hit, t.gold),
      pos1Accuracy: pct(t.pos1, t.hit),
      pos2Accuracy: pct(t.pos2, t.hit),
      lemmaAccuracy: pct(t.lemma, t.hit),
      readingAccuracy: pct(t.reading, t.readingChecked),
      msPerSentence: Math.round((10 * ms) / sentences.length) / 10,
    };
    const last = fs.existsSync(LAST_RUN) ? JSON.parse(fs.readFileSync(LAST_RUN, 'utf8')) : null;
    const delta = (key) => {
      if (!last || typeof last[key] !== 'number') return '';
      const d = Math.round(10 * (figures[key] - last[key])) / 10;
      return d === 0 ? '  (=)' : `  (${d > 0 ? '+' : ''}${d})`;
    };
    const top = [...confusions].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, c]) => `${k}×${c}`).join('\n  ');
    console.log(
      [
        `UniDic ${VERSION} vs GSD ${SPLIT}, ${figures.sentences} sentences (${figures.msPerSentence} ms each)`,
        `  segmentation F1:   ${figures.segmentationF1}%${delta('segmentationF1')}  (P ${figures.segmentationPrecision}, R ${figures.segmentationRecall})`,
        `  POS (level 1):     ${figures.pos1Accuracy}%${delta('pos1Accuracy')}`,
        `  POS (levels 1-2):  ${figures.pos2Accuracy}%${delta('pos2Accuracy')}`,
        `  lemma:             ${figures.lemmaAccuracy}%${delta('lemmaAccuracy')}`,
        `  reading:           ${figures.readingAccuracy}%${delta('readingAccuracy')}`,
        `Most frequent POS disagreements:\n  ${top}`,
      ].join('\n'),
    );
    fs.writeFileSync(LAST_RUN, JSON.stringify({ ...figures, at: new Date().toISOString() }, null, 1));
    dict.close();
  }, 900000);
});
