/**
 * The Tatoeba store (docs/tatoeba.md 8.3): the English choice, the signals, the assembly of lines, the split of the
 * Tanaka function into counting and storing, and that split against the old function on the pinned file.
 *
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const { countCorpus, countHeadwords, parseTanakaCorpus, storeSentences } = require('../sentences');
const { parseJmdictWords, proverbSpellings } = require('../jmdict');
const { FLAGS, MAX_STORED_LENGTH, SENTENCE_SCORE, proverbIndex, scoreSentence, tatoebaExtra } = require('../sentenceScore');
const { assembleLines, checkJapaneseCount, chooseEnglish, storeFigures } = require('../tatoebaStore');
const legacy = require('../__testSupport__/legacyTanakaCorpus');

const ROOT = path.resolve(__dirname, '../../..');
const CACHE = path.join(ROOT, '.etl-cache');
const DICT = path.join(ROOT, 'assets', 'dict.db');
const available = ['examples.utf.gz', 'JMdict_e.gz'].every((f) => fs.existsSync(path.join(CACHE, f))) && fs.existsSync(DICT);

describe('chooseEnglish', () => {
  const english = new Map([
    [10, 'Index English.'],
    [20, 'Base English.'],
    [30, 'Third.'],
    [40, 'Fourth.'],
  ]);

  it("takes the index's meaning id while it is still linked", () => {
    expect(chooseEnglish({ indexEnglishId: 10, linked: [40, 10], base: 20, english })).toEqual({ id: 10, text: 'Index English.', how: 'index' });
  });

  it('takes the base English sentence when the index id is no longer linked', () => {
    expect(chooseEnglish({ indexEnglishId: 10, linked: [30, 40], base: 20, english })).toEqual({ id: 20, text: 'Base English.', how: 'base' });
  });

  it('takes the lowest linked id otherwise, and only one that exists', () => {
    expect(chooseEnglish({ indexEnglishId: 10, linked: [40, 30, 99], english })).toEqual({ id: 30, text: 'Third.', how: 'lowest' });
    expect(chooseEnglish({ linked: [99], english })).toBeNull();
  });

  it('ignores a base that is not an English line, and a linked id whose English is missing', () => {
    expect(chooseEnglish({ indexEnglishId: 99, linked: [99, 40], base: 77, english })).toMatchObject({ id: 40, how: 'lowest' });
  });
});

describe('tatoebaExtra', () => {
  const W = SENTENCE_SCORE.tatoeba;
  const proverbs = proverbIndex(['猿も木から落ちる'], []);

  it('has no points for a line with no signal', () => {
    expect(tatoebaExtra({ japanese: '私は学生です。' })).toEqual({ points: 0, flags: 0 });
  });

  it('marks a tagged proverb the JMdict rule did not find, and does not count a proverb twice', () => {
    expect(tatoebaExtra({ tags: ['proverb'], japanese: '急がば回れ。' }, { proverbs })).toEqual({
      points: SENTENCE_SCORE.jmdictProverb,
      flags: FLAGS.proverb,
    });
    expect(tatoebaExtra({ tags: ['saying'], japanese: '猿も木から落ちる。' }, { proverbs })).toEqual({ points: 0, flags: 0 });
    expect(tatoebaExtra({ tags: ['idiom'], japanese: '急がば回れ。' }, { proverbs })).toEqual({ points: 0, flags: 0 });
  });

  it('gives the native owner the weight of a checked word, never on top of one', () => {
    expect(tatoebaExtra({ nativeOwner: true, japanese: 'x' }).points).toBe(-W.nativeOwner);
    expect(tatoebaExtra({ nativeOwner: true, checked: true, japanese: 'x' }).points).toBe(0);
  });

  it('ranks a "not ok" review lower and an ok one higher, the bad one winning', () => {
    expect(tatoebaExtra({ review: { up: 0, down: 1 }, japanese: 'x' }).points).toBe(W.reviewedBad);
    expect(tatoebaExtra({ review: { up: 3, down: 1 }, japanese: 'x' }).points).toBe(W.reviewedBad);
    expect(tatoebaExtra({ review: { up: 1, down: 0 }, japanese: 'x' }).points).toBe(-W.reviewedOk);
    expect(tatoebaExtra({ review: { up: 0, down: 0 }, japanese: 'x' }).points).toBe(0);
  });

  it('counts the tags that ask for a check once', () => {
    expect(tatoebaExtra({ tags: ['@needs native check', '@change'], japanese: 'x' }).points).toBe(W.needsCheck);
    expect(tatoebaExtra({ tags: ['@check copyright'], japanese: 'x' }).points).toBe(0);
  });

  it("ranks a learner's own unreviewed Japanese a little lower, never a native speaker's or a reviewed one", () => {
    const learner = { learnerOwner: true, original: true, japanese: 'x' };
    expect(tatoebaExtra(learner).points).toBe(W.learnerOriginal);
    expect(tatoebaExtra({ ...learner, original: false }).points).toBe(0);
    expect(tatoebaExtra({ ...learner, review: { up: 1, down: 0 } }).points).toBe(-W.reviewedOk);
    expect(tatoebaExtra({ nativeOwner: true, original: true, japanese: 'x' }).points).toBe(-W.nativeOwner);
  });

  it('ranks odd lines (old kana, the Bible, not a sentence) and lines about Tatoeba lower', () => {
    expect(tatoebaExtra({ tags: ['old kana', 'bible'], japanese: 'x' }).points).toBe(W.oddTag);
    expect(tatoebaExtra({ tags: ['old-fashioned'], japanese: 'x' }).points).toBe(0);
    expect(tatoebaExtra({ japanese: '人生で大切なことはすべてタトエバで学んだ。' }).points).toBe(W.aboutTatoeba);
  });

  it('reaches the score through scoreSentence', () => {
    const base = { japanese: '昨日図書館で本を読みました。', english: 'I read the book at the library yesterday.' };
    const plain = scoreSentence(base);
    const down = scoreSentence({ ...base, extra: tatoebaExtra({ review: { up: 0, down: 1 }, japanese: base.japanese }) });
    expect(plain.quality - down.quality).toBe(W.reviewedBad);
  });
});

describe('assembleLines and storeSentences', () => {
  const word = { id: 100, entSeq: 1, word: '学校', reading: 'がっこう', rank: 1 };
  const other = { id: 200, entSeq: 2, word: '先生', reading: 'せんせい', rank: 2 };
  const corpus = [
    'A: 私は毎日学校へ行きます。\tOld English one.#ID=11_1',
    'B: 学校',
    'A: 今日は学校が休みです。\tOld English two.#ID=12_2',
    'B: 学校~',
    'A: 消えた学校の文です。\tOld English three.#ID=13_3',
    'B: 学校',
  ].join('\n');
  const indexLines = countCorpus(corpus, [word, other]).lines;
  const tatoeba = {
    japanese: new Map([
      [1, { id: 1, text: '私は毎日学校に行きます。', owner: 'native' }],
      [2, { id: 2, text: '今日は学校が休みです。', owner: null }],
      // 3 is gone from Tatoeba.
      [4, { id: 4, text: '先生は学校で教えています。', owner: 'native' }],
    ]),
    english: new Map([
      [11, 'New English one.'],
      [12, 'New English two.'],
      [40, 'The teacher teaches at school.'],
    ]),
    links: new Map([
      [1, [11]],
      [2, [12]],
      [4, [40]],
    ]),
    base: new Map(),
    tags: new Map([[2, ['@check']]]),
    natives: new Set(['native']),
    reviews: new Map([[1, { up: 1, down: 0, unsure: 0, downBy: [] }]]),
  };
  const newLinks = new Map([[4, { words: [{ wordId: 200, surface: '先生' }, { wordId: 100, surface: '学校' }], unknown: 1 }]]);
  const wordsById = new Map([word, other].map((w) => [w.id, w]));

  it("takes Tatoeba's text and English, skips a deleted id, and adds the linked line", () => {
    const { lines, stats } = assembleLines({ indexLines, newLinks, wordsById, tatoeba });
    expect(lines.map((l) => [l.id, l.origin])).toEqual([
      [1, 'index'],
      [2, 'index'],
      [4, 'new'],
    ]);
    expect(lines[0]).toMatchObject({ japanese: '私は毎日学校に行きます。', english: 'New English one.' });
    expect(lines[2]).toMatchObject({ english: 'The teacher teaches at school.', unknown: 1, checked: false });
    expect(lines[2].tokens.map((t) => t.surface)).toEqual(['先生', '学校']);
    expect(stats).toMatchObject({ index: 3, deleted: 1, corrected: 1, newLines: 1 });
    expect(stats.signals).toMatchObject({ nativeOwner: 2, reviewedOk: 1, needsCheck: 1 });
  });

  it('stores them under the same selection rule and reports which are new', () => {
    const { lines } = assembleLines({ indexLines, newLinks, wordsById, tatoeba });
    const usage = new Map([[100, 3]]);
    const { sentences, sentenceWords, newIds } = storeSentences(lines, [word, other], usage);
    expect(sentences.map((s) => s.id)).toEqual([1, 2, 4]);
    expect([...newIds]).toEqual([4]);
    expect(sentenceWords.filter((sw) => sw.sentenceId === 4).map((sw) => sw.wordId).sort()).toEqual([100, 200]);
    expect(storeFigures({ sentences, sentenceWords, newIds }, [word, other])).toMatchObject({ sentences: 3, fromNew: 1, links: 4 });
  });

  it('counts a line with unknown pieces against its quality', () => {
    const { lines } = assembleLines({ indexLines, newLinks, wordsById, tatoeba });
    const line = lines[2];
    const usage = new Map([[100, 1], [200, 1]]);
    const withUnknown = storeSentences([{ ...line, tokens: [...line.tokens] }], [word, other], usage).lineScores.get(line.japanese);
    const without = storeSentences([{ ...line, unknown: 0, tokens: [...line.tokens] }], [word, other], usage).lineScores.get(line.japanese);
    expect(withUnknown.quality).toBe(without.quality - SENTENCE_SCORE.hardWord);
  });

  it('does not store a line over 100 characters (code points)', () => {
    const usage = new Map([[100, 1]]);
    const tokens = [{ surface: '学校', word }];
    const line = (id, japanese) => ({ id, japanese, english: 'School.', tokens, checked: false });
    const long = `学校${'あ'.repeat(97)}。`; // 100 characters
    const tooLong = `学校${'あ'.repeat(98)}。`; // 101
    expect(Array.from(long)).toHaveLength(MAX_STORED_LENGTH);
    const kept = storeSentences([line(1, long)], [word], usage);
    expect(kept.sentences.map((s) => s.id)).toEqual([1]);
    const cut = storeSentences([line(1, tooLong), line(2, `${tooLong}よ`)], [word], usage);
    expect(cut.sentences).toEqual([]);
    expect(cut.stats.tooLong).toBe(2);
    // Counted in code points, not UTF-16 units: an astral character is one.
    const astral = storeSentences([line(3, `学校${'𠮟'.repeat(97)}。`)], [word], usage);
    expect(astral.sentences.map((s) => s.id)).toEqual([3]);
    expect(storeSentences([line(1, tooLong)], [word], usage, { maxLength: Infinity }).sentences).toHaveLength(1);
  });
});

describe('counting and storing apart', () => {
  it('give what parseTanakaCorpus gives', () => {
    const word = { id: 100, entSeq: 1, word: '学校', reading: 'がっこう', rank: 1 };
    const corpus = ['A: 私は毎日学校へ行きます。\tI go to school every day.#ID=1_1', 'B: 学校', 'A: 学校です。\tIt is a school.#ID=2_2', 'B: 学校'].join('\n');
    const whole = parseTanakaCorpus(corpus, [word]);
    const counted = countCorpus(corpus, [word]);
    const stored = storeSentences(counted.lines, [word], counted.usage);
    expect(counted.usage).toEqual(whole.usage);
    expect(counted.bigrams).toEqual(whole.bigrams);
    expect(stored.sentences).toEqual(whole.sentences);
    expect(stored.sentenceWords).toEqual(whole.sentenceWords);
    expect(counted.lines[0]).toMatchObject({ id: 1, englishId: 1 });
  });

  it("counts a spelling kept as no word of its own for the entry's word, and the uses written in kana", () => {
    // The index writes 綺麗 as 奇麗; 止む is written やんだ as often as not.
    const kirei = { id: 300, entSeq: 3, word: '綺麗', reading: 'きれい', rank: 1, forms: ['綺麗', '奇麗', 'きれい'] };
    const yamu = { id: 400, entSeq: 4, word: '止む', reading: 'やむ', rank: 1, forms: ['止む', 'やむ'] };
    // Sentence 0 of the index is held out (EVAL_EVERY): its kana use is not counted, its use is.
    const sentence = (n, b) => [`A: 文${n}。\tLine ${n}.#ID=${n}_${n}`, `B: ${b}`];
    const corpus = [
      ...sentence(1, '止む{やんだ}'),
      ...sentence(2, '止む{やんだ} 奇麗{きれい}'),
      ...sentence(3, '止む{止んだ} 奇麗{綺麗}'),
      ...sentence(4, '止む 奇麗[01]{きれいな}'),
    ].join('\n');
    const counted = countCorpus(corpus, [kirei, yamu]);
    expect(Object.fromEntries(counted.usage)).toEqual({ 300: 3, 400: 4 });
    expect(Object.fromEntries(counted.kanaUsage)).toEqual({ 300: 2, 400: 1 });
    expect(counted.lines[1].tokens.map((t) => t.word?.id)).toEqual([400, 300]);
    expect(countCorpus(corpus, [kirei, yamu], new Set(), { perEntry: false }).usage.get(300)).toBeUndefined();
  });
});

const describeIfAvailable = available ? describe : describe.skip;

describeIfAvailable('against the old function on the pinned Tanaka file', () => {
  it('gives the same usage, word pairs, sentences, links and scores', () => {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(DICT, { readOnly: true, timeout: 10000 });
    const kanji = new Set(db.prepare('SELECT literal FROM kanji').all().map((k) => k.literal));
    db.close();
    const read = (name) => zlib.gunzipSync(fs.readFileSync(path.join(CACHE, name))).toString('utf8').replace(/\r\n/g, '\n');
    const corpus = read('examples.utf.gz');
    const jmdict = read('JMdict_e.gz');
    const words = parseJmdictWords(jmdict, (ch) => kanji.has(ch), countHeadwords(corpus));
    for (const w of words) w.vocabJlpt = null;
    const { proverb, idiom } = proverbSpellings(jmdict);
    const grammarTexts = new Set(['は', 'を', 'に', 'です']);
    // The old store had no length cut.
    const options = { proverbs: proverbIndex(proverb, idiom), kanjiLiterals: kanji, maxLength: Infinity };

    const before = legacy.parseTanakaCorpus(corpus, words, grammarTexts, options);
    // Counted per spelling, as the frozen copy does; per entry (the default since 30 November 2026) only adds uses.
    const counted = countCorpus(corpus, words, grammarTexts, { perEntry: false });
    const stored = storeSentences(counted.lines, words, counted.usage, options);
    const whole = countCorpus(corpus, words, grammarTexts);
    const perEntry = whole.usage;
    for (const [id, count] of counted.usage) expect(perEntry.get(id)).toBeGreaterThanOrEqual(count);
    const kirei = words.find((w) => w.word === '綺麗');
    expect(counted.usage.get(kirei.id) ?? 0).toBe(0);
    expect(perEntry.get(kirei.id)).toBeGreaterThan(200);

    expect(counted.usage).toEqual(before.usage);
    expect(counted.bigrams).toEqual(before.bigrams);
    expect(stored.sentences).toEqual(before.sentences);
    expect(stored.sentenceWords).toEqual(before.sentenceWords);
    expect(stored.stats).toEqual({ ...before.stats, tooLong: 0 });
    expect(stored.lineScores).toEqual(before.lineScores);
    // parseTanakaCorpus counts per entry, then stores.
    expect(parseTanakaCorpus(corpus, words, grammarTexts, options).sentences).toEqual(storeSentences(whole.lines, words, whole.usage, options).sentences);
    expect(before.sentences.length).toBeGreaterThan(50000);
  }, 600000);
});

describe('checkJapaneseCount', () => {
  it('fails loudly on too few Japanese sentences', () => {
    expect(() => checkJapaneseCount(0)).toThrow(/only 0 Japanese sentences/);
    expect(() => checkJapaneseCount(99999)).toThrow();
    expect(() => checkJapaneseCount(250000)).not.toThrow();
  });
});
