/**
 * The example-sentence quality score (docs/example-sentences.md 3) against the hand-labelled fixture, scored with the
 * ETL's own pipeline: JMdict words, the corpus usage ranks, JMdict's proverb spellings. Skipped when the ETL cache or
 * the built dict.db (for the kanji list) is missing, as the other ETL integration tests are.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const { countHeadwords, parseTanakaCorpus } = require('../sentences');
const { parseJmdictWords, proverbSpellings } = require('../jmdict');
const { FLAGS, SENTENCE_SCORE, nearDuplicateKey, proverbIndex, scoreSentence } = require('../sentenceScore');

const ROOT = path.resolve(__dirname, '../../..');
const CACHE = path.join(ROOT, '.etl-cache');
const DICT = path.join(ROOT, 'assets', 'dict.db');
const FIXTURE = path.join(__dirname, 'fixtures', 'example-sentences-labelled.tsv');
const available = ['examples.utf.gz', 'JMdict_e.gz'].every((f) => fs.existsSync(path.join(CACHE, f))) && fs.existsSync(DICT);

describe('scoreSentence', () => {
  const word = (surface, extra = {}) => ({ surface, usageRank: 10, pos: ['n'], glosses: new Set(), ...extra });

  it('keeps a plain good line high, and a casual command only a little lower', () => {
    const base = { english: 'I read the book at the library yesterday.', words: [word('図書館'), word('読む', { pos: ['v5m'] })] };
    const plain = scoreSentence({ ...base, japanese: '昨日図書館で本を読みました。' });
    expect(plain.quality).toBeGreaterThanOrEqual(65);
    expect(plain.flags).toBe(0);
    const command = scoreSentence({ ...base, english: 'Read the book at the library.', japanese: '図書館で本を読んでくれ。' });
    expect(command.flags & FLAGS.command).toBeTruthy();
    expect(SENTENCE_SCORE.command).toBe(5);
    expect(command.quality).toBeGreaterThanOrEqual(plain.quality - 10);
    expect(command.filtered).toBe(false);
  });

  it('marks a JMdict proverb and a saying in the English, and ranks them lower', () => {
    const proverbs = proverbIndex(['花より団子']);
    const english = 'A loaf of bread is better than the songs of birds.';
    const marked = scoreSentence({ japanese: '花より団子。', english, words: [word('花'), word('団子')] }, { proverbs });
    expect(marked.flags & FLAGS.proverb).toBeTruthy();
    expect(marked.quality).toBeLessThan(40);
    const english2 = scoreSentence({ japanese: '猿も木から落ちるものだ。', english: 'Many a man has fallen from a tree.', words: [] });
    expect(english2.flags & FLAGS.proverb).toBeTruthy();
  });

  it('filters violence and sex but not their false friends', () => {
    expect(scoreSentence({ japanese: '彼は殺された。', english: 'He was killed.' }).filtered).toBe(true);
    expect(scoreSentence({ japanese: '彼女は裸だ。', english: 'She is nude.' }).reasons).toContain('sex');
    expect(scoreSentence({ japanese: '時間をつぶしている。', english: 'I am killing time.' }).filtered).toBe(false);
    expect(scoreSentence({ japanese: '殺虫剤を買った。', english: 'I bought some pesticide.' }).filtered).toBe(false);
    expect(scoreSentence({ japanese: '肉眼で見える。', english: 'It can be seen with the naked eye.' }).filtered).toBe(false);
  });

  it('counts hard words and unknown words, at most three', () => {
    const easy = scoreSentence({ japanese: '私は学校へ行きます。', english: 'I go to school every day.', words: [word('学校')] });
    const hard = scoreSentence({
      japanese: '私は学校へ行きます。',
      english: 'I go to school every day.',
      words: [word('学校', { usageRank: 9000 }), word('私', { usageRank: undefined })],
      unknownWords: 5,
    });
    expect(easy.quality - hard.quality).toBe(SENTENCE_SCORE.hardWord * SENTENCE_SCORE.hardWordsMax);
  });

  it('gives lines that differ only by a final particle one near-duplicate key', () => {
    expect(nearDuplicateKey('誰かいる？')).toBe(nearDuplicateKey('誰かいるの？'));
    expect(nearDuplicateKey('誰かいる？')).not.toBe(nearDuplicateKey('誰もいない？'));
  });
});

const describeIfAvailable = available ? describe : describe.skip;

describeIfAvailable('the labelled fixture', () => {
  let rows;
  let scored;
  let result;

  beforeAll(() => {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(DICT, { readOnly: true, timeout: 10000 });
    const kanji = new Set(db.prepare('SELECT literal FROM kanji').all().map((k) => k.literal));
    db.close();
    const read = (name) => zlib.gunzipSync(fs.readFileSync(path.join(CACHE, name))).toString('utf8').replace(/\r\n/g, '\n');
    const corpus = read('examples.utf.gz');
    const jmdict = read('JMdict_e.gz');
    const words = parseJmdictWords(jmdict, (ch) => kanji.has(ch), countHeadwords(corpus));
    const { proverb, idiom } = proverbSpellings(jmdict);
    result = parseTanakaCorpus(corpus, words, new Set(), { proverbs: proverbIndex(proverb, idiom), kanjiLiterals: kanji });

    rows = fs
      .readFileSync(FIXTURE, 'utf8')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const [label, reason, from, japanese] = line.split('\t');
        return { label, reason, from, japanese };
      });
    scored = rows.map((row) => ({ ...row, ...result.lineScores.get(row.japanese) }));
  }, 300000);

  const isViolenceOrSex = (r) => r.label === 'violence' || r.label === 'sex';
  const good = (r) => r.label === 'good';

  /** Precision, recall and the ranking AUC of "good" among the rows the filter is not meant to catch. */
  function separation(subset) {
    const kept = subset.filter((r) => !isViolenceOrSex(r));
    const above = kept.filter((r) => !r.filtered && r.quality >= 60);
    const truePositives = above.filter(good).length;
    const positives = kept.filter(good);
    const negatives = kept.filter((r) => !good(r));
    let wins = 0;
    for (const p of positives) for (const n of negatives) wins += p.quality > n.quality ? 1 : p.quality === n.quality ? 0.5 : 0;
    return {
      rows: kept.length,
      precision: truePositives / above.length,
      recall: truePositives / positives.length,
      auc: wins / (positives.length * negatives.length),
    };
  }

  it('finds every labelled row in the corpus', () => {
    expect(rows.length).toBeGreaterThan(500);
    expect(scored.filter((r) => r.quality === undefined).map((r) => r.japanese)).toEqual([]);
  });

  it('the violence and sex filter: recall at least 0.9, precision at least 0.85', () => {
    const tp = scored.filter((r) => r.filtered && isViolenceOrSex(r)).length;
    const fp = scored.filter((r) => r.filtered && !isViolenceOrSex(r)).length;
    const fn = scored.filter((r) => !r.filtered && isViolenceOrSex(r)).length;
    const precision = tp / (tp + fp);
    const recall = tp / (tp + fn);
    console.log(`filter (violence + sex): precision ${precision.toFixed(2)} (${tp}/${tp + fp}), recall ${recall.toFixed(2)} (${tp}/${tp + fn})`);
    expect(recall).toBeGreaterThanOrEqual(0.9);
    expect(precision).toBeGreaterThanOrEqual(0.85);
  });

  it('good against the rest at a cut of 60: all rows 0.83 / 0.88, the held-out check rows 0.80 / 0.85', () => {
    const all = separation(scored);
    const check = separation(scored.filter((r) => r.from === 'check'));
    const show = (name, m) =>
      console.log(`${name}: ${m.rows} rows, precision ${m.precision.toFixed(2)}, recall ${m.recall.toFixed(2)}, AUC ${m.auc.toFixed(3)}`);
    show('good vs rest, all rows', all);
    show('good vs rest, check rows', check);
    expect(all.precision).toBeGreaterThanOrEqual(0.83);
    expect(all.recall).toBeGreaterThanOrEqual(0.88);
    expect(check.precision).toBeGreaterThanOrEqual(0.8);
    expect(check.recall).toBeGreaterThanOrEqual(0.85);
  });

  it('marks proverbs reliably (the word page tags them later)', () => {
    const proverbs = scored.filter((r) => r.label === 'proverb');
    const marked = proverbs.filter((r) => r.flags & FLAGS.proverb).length;
    const wrong = scored.filter((r) => good(r) && r.flags & FLAGS.proverb).length;
    console.log(`proverb flag: ${marked}/${proverbs.length} proverbs, ${wrong}/${scored.filter(good).length} good lines`);
    expect(marked / proverbs.length).toBeGreaterThanOrEqual(0.8);
    expect(wrong / scored.filter(good).length).toBeLessThanOrEqual(0.03);
  });

  it('keeps casual commands (only violence and sex are dropped) and ranks harsh lines below the good ones', () => {
    const harsh = scored.filter((r) => r.label === 'harsh');
    expect(harsh.filter((r) => r.filtered).length).toBeLessThanOrEqual(1);
    const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
    expect(median(harsh.map((r) => r.quality))).toBeLessThan(median(scored.filter(good).map((r) => r.quality)));
  });

  it('stores nothing filtered, and every stored line has its score', () => {
    const stored = new Set(result.sentences.map((s) => s.japanese));
    expect(scored.filter((r) => r.filtered && stored.has(r.japanese)).map((r) => r.japanese)).toEqual([]);
    for (const s of result.sentences.slice(0, 2000)) {
      expect(s.quality).toBeGreaterThanOrEqual(0);
      expect(s.quality).toBeLessThanOrEqual(100);
      expect(Number.isInteger(s.flags)).toBe(true);
    }
  });

  it('keeps up to 4 sentences per word and 12 for N5-N4 words', () => {
    const perWord = new Map();
    for (const link of result.sentenceWords) perWord.set(link.wordId, (perWord.get(link.wordId) ?? 0) + 1);
    expect(Math.max(...perWord.values())).toBeLessThanOrEqual(12);
  });
});
