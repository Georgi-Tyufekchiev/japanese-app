/**
 * @jest-environment node
 */
const fs = require('node:fs');
const path = require('node:path');

const { buildVocabIndex, cellVariants, matchRow, oldRowEntries, parseTanosVocab, vocabLevels } = require('../tanos');

const page = (rows) => `<html><body><table width="100%" border="1"><tr><th>Kanji</th><th>Hiragana</th><th>English</th></tr>${rows}</table></body></html>`;
const row = (kanji, kana, english = 'x') =>
  `<tr><td>${kanji ? `<a class="nounderline" href="/v?vocabid=1">${kanji}</a>` : ''}</td><td><a class="nounderline" href="/v?vocabid=1">${kana}</a></td><td>${english}</td></tr>`;

const word = (entSeq, index, spelling, reading, forms) => ({ id: entSeq * 100 + index, entSeq, word: spelling, reading, forms });

describe('cellVariants', () => {
  it('splits on separators, drops ～ and the light verb する', () => {
    expect(cellVariants('見る  観る')).toEqual(['見る', '観る']);
    expect(cellVariants('いき/ゆき')).toEqual(['いき', 'ゆき']);
    expect(cellVariants('きゅう / く')).toEqual(['きゅう', 'く']);
    expect(cellVariants('はいけん・する')).toEqual(['はいけん']);
    expect(cellVariants('～ちゅう')).toEqual(['ちゅう']);
    expect(cellVariants('')).toEqual([]);
  });

  it('expands a bracketed ending', () => {
    expect(cellVariants('あたたか(い)')).toEqual(['あたたか', 'あたたかい']);
  });
});

describe('parseTanosVocab', () => {
  it('reads three-cell rows, skipping the links row, and decodes entities', () => {
    const html = page(
      `<tr><td colspan="3"><a href="/download.csv">Download</a></td></tr><tr><td>download</td><td>links</td><td>here</td></tr>` +
        row('見る  観る', 'みる', 'to see') +
        row('', 'あそこ', 'over there') +
        row('案内', 'あんない・する', 'guide &amp; show'),
    );
    expect(parseTanosVocab(html)).toEqual([
      { kanji: ['見る', '観る'], kana: ['みる'], meaning: 'to see' },
      { kanji: [], kana: ['あそこ'], meaning: 'over there' },
      { kanji: ['案内'], kana: ['あんない'], meaning: 'guide & show' },
    ]);
  });

  it('keeps an empty meaning as an empty string', () => {
    expect(parseTanosVocab(page(row('', 'みる', '  ')))).toEqual([{ kanji: [], kana: ['みる'], meaning: '' }]);
  });
});

describe('vocabLevels', () => {
  const words = [
    word(1, 0, '見る', 'みる', ['見る', '観る', 'みる']),
    word(2, 0, '会う', 'あう', ['会う', '逢う', 'あう']),
    word(3, 0, '遭う', 'あう', ['遭う', '遇う', 'あう']),
    word(4, 99, 'あそこ', 'あそこ', ['あそこ', '彼処']),
    word(5, 0, '案内', 'あんない', ['案内', 'あんない']),
    word(6, 0, '開く', 'あく', ['開く', 'あく']),
    word(7, 0, '空く', 'あく', ['空く', 'あく']),
    word(8, 99, 'ふつう', 'ふつう', ['ふつう']),
  ];

  it('matches an entry through a kanji and a kana variant, every homograph of the kana', () => {
    const { levels } = vocabLevels({ 5: page(row('見る  観る', 'みる') + row('会う', 'あう') + row('案内', 'あんない・する')) }, words);
    expect([...levels]).toEqual([[1, 5], [2, 5], [5, 5]]); // 遭う shares あう but not a kanji variant
  });

  it('matches a homograph on both entries when both are listed', () => {
    const { levels } = vocabLevels({ 4: page(row('会う  遭う', 'あう')) }, words);
    expect([...levels.keys()].sort()).toEqual([2, 3]);
  });

  it('matches kana-only rows to a kana-only word, else the single entry with the form', () => {
    const { levels } = vocabLevels({ 5: page(row('', 'あそこ') + row('', 'ふつう') + row('', 'あく') + row('', 'みる')) }, words);
    expect([...levels.keys()].sort()).toEqual([1, 4, 8]); // あく is two entries: no match
  });

  it('gives a row on two lists the easier level and counts unmatched rows', () => {
    const pages = { 5: page(row('開く', 'あく')), 3: page(row('開く', 'あく') + row('無い', 'ないない')) };
    const result = vocabLevels(pages, words);
    expect(result.levels.get(6)).toBe(5);
    expect(result).toMatchObject({ rows: 3, matched: 2 });
  });
});

describe('vocabLevels with homographs', () => {
  const entry = (entSeq, index, spelling, reading, extra = {}) => ({ ...word(entSeq, index, spelling, reading, [spelling, reading]), common: true, usage: 0, ...extra });

  it('puts a kana row on the common homograph, not the rare entries spelt the same', () => {
    const words = [
      entry(10, 99, 'コップ', 'コップ', { usage: 59 }),
      entry(11, 99, 'コップ', 'コップ', { common: false }),
      entry(12, 99, 'コップ', 'コップ', { common: false, usage: 3 }),
    ];
    const { levels, wordLevels } = vocabLevels({ 5: page(row('', 'コップ')) }, words);
    expect([...levels]).toEqual([[10, 5]]);
    expect([...wordLevels]).toEqual([[1099, 5]]);
  });

  it('keeps every common homograph, and the most used when none is common', () => {
    const common = [entry(20, 99, 'そう', 'そう', { usage: 500 }), entry(21, 99, 'そう', 'そう', { usage: 389 }), entry(22, 99, 'そう', 'そう', { common: false })];
    expect([...vocabLevels({ 4: page(row('', 'そう')) }, common).levels.keys()]).toEqual([20, 21]);
    const rare = [entry(30, 99, 'あら', 'あら', { common: false, usage: 5 }), entry(31, 99, 'あら', 'あら', { common: false, usage: 1 }), entry(32, 99, 'あら', 'あら', { common: false, usage: 5 })];
    expect([...vocabLevels({ 1: page(row('', 'あら')) }, rare).levels.keys()]).toEqual([30, 32]);
  });

  it('takes the entry used far more than the others for a kana row with no kana-only word (ある)', () => {
    const words = [
      entry(40, 0, '有る', 'ある', { usage: 6137, forms: ['有る', '在る', 'ある'] }),
      entry(40, 1, '在る', 'ある', { usage: 0, forms: ['有る', '在る', 'ある'] }),
      entry(41, 0, '或る', 'ある', { usage: 0, forms: ['或る', 'ある'] }),
    ];
    const { levels, wordLevels } = vocabLevels({ 5: page(row('', 'ある')), 2: page(row('在る', 'ある')) }, words);
    expect([...levels]).toEqual([[40, 5]]); // not 或る (41)
    expect(wordLevels.get(4000)).toBe(5); // 有る: used
    expect(wordLevels.get(4001)).toBe(2); // 在る: only named by the N2 row
    expect(wordLevels.has(4100)).toBe(false);
  });

  it('does not guess between homographs that are about as used', () => {
    const words = [entry(50, 0, '開く', 'あく', { usage: 100 }), entry(51, 0, '空く', 'あく', { usage: 60 })];
    expect(vocabLevels({ 5: page(row('', 'あく')) }, words).levels.size).toBe(0);
  });

  it('gives the level to the spellings the row names and the ones in use, not every variant', () => {
    const forms = ['会う', '逢う', '遭う', 'あう'];
    const words = [
      entry(60, 0, '会う', 'あう', { usage: 800, forms }),
      entry(60, 1, '逢う', 'あう', { usage: 0, forms }),
      entry(60, 2, '遭う', 'あう', { usage: 0, forms }),
    ];
    expect([...vocabLevels({ 5: page(row('会う', 'あう')) }, words).wordLevels]).toEqual([[6000, 5]]);
    expect([...vocabLevels({ 4: page(row('会う  遭う', 'あう')) }, words).wordLevels.keys()].sort()).toEqual([6000, 6002]);
  });

  it('still gives an entry its level when the row spells it another way', () => {
    const words = [entry(70, 0, '御苦労様', 'ごくろうさま', { forms: ['御苦労様', 'ご苦労さま', 'ごくろうさま'] }), entry(70, 1, 'ご苦労さま', 'ごくろうさま', { forms: ['御苦労様', 'ご苦労さま', 'ごくろうさま'] })];
    expect([...vocabLevels({ 2: page(row('ご苦労さま', 'ごくろうさま')) }, words).wordLevels.keys()]).toEqual([7001]);
    const noName = vocabLevels({ 2: page(row('お苦労様', 'ごくろうさま')) }, [{ ...words[0], forms: ['お苦労様', ...words[0].forms] }]);
    expect([...noName.wordLevels.keys()]).toEqual([7000]);
  });
});

/** Invented records shaped like the ETL's. The meanings in these rows are examples: the real page's cells have not been seen. */
const sensed = (entSeq, spelling, reading, glosses, extra = {}) => ({
  id: entSeq * 100 + (spelling === reading ? 99 : 0),
  entSeq,
  word: spelling,
  reading,
  forms: [...new Set([spelling, reading])],
  senses: glosses.map((g) => ({ pos: [], glosses: [].concat(g), misc: [] })),
  common: true,
  usage: 0,
  ...extra,
});
const HOMOGRAPHS = [
  sensed(1, '鍵', 'かぎ', ['key', 'lock'], { usage: 122 }),
  sensed(2, 'かぎ', 'かぎ', ['hook', 'hook bracket (quotation mark)'], { common: false, usage: 2 }),
  sensed(3, '成る', 'なる', [['to become', 'to get'], 'to result in'], { usage: 1500, forms: ['成る', 'なる'] }),
  sensed(4, 'なる', 'なる', ['that is in', 'that is called'], { common: false, usage: 10 }),
  sensed(5, '鳴る', 'なる', ['to sound', 'to ring'], { usage: 145, forms: ['鳴る', 'なる'] }),
  sensed(6, '段々', 'だんだん', ['gradually', 'steps'], { usage: 3, forms: ['段々', 'だんだん'] }),
  sensed(7, 'だんだん', 'だんだん', ['thank you'], { common: false }),
  sensed(8, '掛ける', 'かける', ['to hang up (e.g. a coat on the wall)', 'to put on', 'to make (a call)'], { usage: 287, forms: ['掛ける', 'かける'] }),
  sensed(9, 'かける', 'かける', ['to suspend between two points', 'to build (a bridge)'], { common: false, usage: 12 }),
  sensed(10, '欠ける', 'かける', ['to chip', 'to be missing'], { usage: 56, forms: ['欠ける', 'かける'] }),
  sensed(11, '掛かる', 'かかる', ['to take (a resource, e.g. time or money)', 'to hang'], { usage: 465, forms: ['掛かる', 'かかる'] }),
  sensed(12, 'かかる', 'かかる', ['to contract (a disease)'], { usage: 68 }),
  sensed(13, 'コート', 'コート', ['coat', 'coating'], { usage: 131 }),
  sensed(14, 'コート', 'コート', ['court (e.g. tennis, volleyball)'], { usage: 7 }),
  sensed(15, '雨', 'あめ', ['rain', 'rainy day'], { usage: 997, forms: ['雨', 'あめ'] }),
  sensed(16, 'あめ', 'あめ', ['(hard) candy', 'toffee'], { usage: 4 }),
];
const levelled = (rows) => [...vocabLevels({ 5: page(rows) }, HOMOGRAPHS).levels.keys()].sort((a, b) => a - b);

describe('a kana row told apart by its meaning', () => {
  it.each([
    ['かぎ', 'key', [1]],
    ['かぎ', 'hook', [2]],
    ['なる', 'to become', [3]],
    ['だんだん', 'gradually', [6]],
    ['だんだん', 'thanks', [7]],
    ['かける', 'to hang; to call', [8]],
    ['かかる', 'to take time or money', [11]],
    ['コート', 'coat, tennis court', [13, 14]],
    ['あめ', 'rain', [15]],
    ['あめ', 'candy', [16]],
  ])('%s "%s"', (kana, meaning, expected) => {
    expect(levelled(row('', kana, meaning))).toEqual(expected);
  });

  it('keeps two rows of one reading apart', () => {
    expect(levelled(row('', 'あめ', 'rain') + row('', 'あめ', 'candy'))).toEqual([15, 16]);
  });

  it('falls back to the old rule when no part matches any candidate', () => {
    const index = buildVocabIndex(HOMOGRAPHS);
    for (const kana of ['かぎ', 'なる', 'かける', 'あめ']) {
      const parsed = { kanji: [], kana: [kana], meaning: 'zebra' };
      expect([...matchRow(parsed, index)]).toEqual([...oldRowEntries(parsed, index).keys()]);
    }
  });

  it('takes a meaning with one candidate', () => {
    const words = [sensed(20, '鞄', 'かばん', ['bag'], { forms: ['鞄', 'かばん'] })];
    expect([...vocabLevels({ 5: page(row('', 'かばん', 'a bag')) }, words).wordLevels]).toEqual([[2000, 5]]);
  });

  it('names the kana spelling of a kanji entry where there is one', () => {
    const words = [sensed(30, '鍵', 'かぎ', ['key'], { usage: 5 }), { ...sensed(30, 'かぎ', 'かぎ', ['key']), id: 3001, usage: 0 }];
    expect([...vocabLevels({ 5: page(row('', 'かぎ', 'key')) }, words).wordLevels.keys()].sort()).toEqual([3000, 3001]);
  });

  it('leaves a row with kanji as it was, whatever the meaning says', () => {
    expect(levelled(row('掛ける', 'かける', 'to build a bridge'))).toEqual([8]);
  });

  it('gives duplicate rows on two lists the easier level', () => {
    const { levels } = vocabLevels({ 5: page(row('', 'かぎ', 'key')), 3: page(row('', 'かぎ', 'key')) }, HOMOGRAPHS);
    expect([...levels]).toEqual([[1, 5]]);
  });

  it('lists the rows whose entries differ from the old rule, sorted', () => {
    const { decisions } = vocabLevels(
      { 5: page(row('', 'なる', 'to become') + row('', 'かぎ', 'key') + row('', 'かぎ', 'hook') + row('掛ける', 'かける', 'to hang')), 4: page(row('', 'あめ', 'zebra')) },
      HOMOGRAPHS,
    );
    expect(decisions).toEqual([
      { level: 5, kana: ['かぎ'], meaning: 'key', from: [2], to: [1] },
      { level: 5, kana: ['なる'], meaning: 'to become', from: [4], to: [3] },
    ]);
  });
});

const DICT = path.resolve(__dirname, '../../../assets/dict.db');
const describeIfBuilt = fs.existsSync(DICT) ? describe : describe.skip;

/** The words of the bundled dictionary, shaped like the ETL's records. */
function dictWords() {
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(DICT, { readOnly: true, timeout: 10000 });
  const forms = new Map();
  for (const { form, word_id: id } of db.prepare('SELECT form, word_id FROM word_forms').all()) {
    if (!forms.has(id)) forms.set(id, []);
    forms.get(id).push(form);
  }
  const words = db
    .prepare('SELECT id, word, reading, senses, usage, common FROM words')
    .all()
    .map((w) => ({ ...w, entSeq: Math.floor(w.id / 100), common: w.common === 1, senses: JSON.parse(w.senses), forms: [w.word, w.reading, ...(forms.get(w.id) ?? [])] }));
  db.close();
  return words;
}

describeIfBuilt('the five kana rows against the words of dict.db', () => {
  let words;
  beforeAll(() => {
    words = dictWords();
  }, 60000);

  // Example meanings, not the page's.
  it.each([
    ['かぎ', 'key', 1260490],
    ['なる', 'to become', 1375610],
    ['だんだん', 'gradually', 1597350],
    ['かける', 'to hang; to call', 1207610],
    ['かかる', 'to take time or money', 1207590],
  ])('%s "%s"', (kana, meaning, entSeq) => {
    expect([...vocabLevels({ 5: page(row('', kana, meaning)) }, words).levels.keys()]).toEqual([entSeq]);
  });
});

const REVIEWED = require('../data/tanosReviewed.json');

describe('rows the dictionary spells another way', () => {
  const words = [
    sensed(40, '散歩', 'さんぽ', ['walk', 'stroll'], { usage: 248 }),
    sensed(41, 'コピー', 'コピー', ['copy'], { usage: 28 }),
    sensed(42, '愛する', 'あいする', ['to love'], { usage: 100 }),
    sensed(43, '愛', 'あい', ['love'], { usage: 200 }),
    sensed(44, 'する', 'する', ['to do'], { usage: 9000 }),
    sensed(45, '妻', 'つま', ['wife'], { usage: 286 }),
    sensed(46, '妻', 'つま', ['gable'], { common: false }),
    sensed(47, '都', 'と', ['metropolis'], { common: false, usage: 2 }),
    sensed(48, '次', 'つぎ', ['next'], { usage: 50 }),
    sensed(49, '次', 'つぎ', ['patch'], { common: false, usage: 3 }),
  ];
  const run = (rows) => {
    const { levels, decisions } = vocabLevels({ 5: page(rows) }, words);
    expect(decisions).toEqual([]);
    return [...levels.keys()].sort();
  };

  it('finds the noun of a する verb, and leaves a verb of its own and する itself', () => {
    expect(run(row('散歩', 'さんぽする', 'to stroll'))).toEqual([40]);
    expect(run(row('', 'コピーする', 'to copy'))).toEqual([41]);
    expect(run(row('愛する', 'あいする', 'to love'))).toEqual([42]);
    expect(run(row('', 'する', 'to do'))).toEqual([44]);
  });

  it('gives nothing to an unused word spelt like an everyday one, and keeps one that is used or alone', () => {
    expect(run(row('妻', 'つま', 'my wife'))).toEqual([45]);
    expect(run(row('次', 'つぎ', 'next'))).toEqual([48, 49]);
    expect(run(row('都', 'と', 'metropolitan'))).toEqual([47]);
  });
});

describe('the reviewed rows', () => {
  const review = (kana, meaning, entries) => ({ level: 5, kana: [kana], meaning, entries, why: 'x' });

  it('decide before the rules, and are not listed for review again', () => {
    const pages = { 5: page(row('', 'かぎ', 'key') + row('', 'なる', 'to become')) };
    const { levels, decisions } = vocabLevels(pages, HOMOGRAPHS, [review('かぎ', 'key', [1, 2])]);
    expect([...levels.keys()].sort()).toEqual([1, 2, 3]);
    expect(decisions.map((d) => d.kana)).toEqual([['なる']]);
  });

  it('with no entry, give nothing a level', () => {
    const { levels, matched } = vocabLevels({ 5: page(row('', 'かぎ', 'key')) }, HOMOGRAPHS, [review('かぎ', 'key', [])]);
    expect(levels.size).toBe(0);
    expect(matched).toBe(0);
  });

  it('hold only for their own level, kanji, kana and meaning', () => {
    const mine = [review('かぎ', 'key', [2])];
    const run = (pages) => vocabLevels(pages, HOMOGRAPHS, mine);
    expect([...run({ 4: page(row('', 'かぎ', 'key')) }).levels.keys()]).toEqual([1]);
    expect([...run({ 5: page(row('', 'かぎ', 'lock')) }).levels.keys()]).toEqual([1]);
    const withKanji = [{ ...review('かぎ', 'key', [2]), kanji: ['鍵'] }];
    expect([...vocabLevels({ 5: page(row('鍵', 'かぎ', 'key')) }, HOMOGRAPHS, withKanji).levels.keys()]).toEqual([2]);
    const other = run({ 5: page(row('鍵', 'かぎ', 'key')) });
    expect([...other.levels.keys()]).toEqual([1]);
    expect(other.staleReviews).toEqual(mine);
  });

  it('stop the build when they name an entry the dictionary does not have', () => {
    expect(() => vocabLevels({ 5: page(row('', 'かぎ', 'key')) }, HOMOGRAPHS, [review('かぎ', 'key', [999])])).toThrow(/かぎ.*999/);
  });
});

describeIfBuilt('tanosReviewed.json over the words of dict.db', () => {
  let words;
  let levels;
  beforeAll(() => {
    words = dictWords();
    const pages = {};
    for (const r of REVIEWED) pages[r.level] = (pages[r.level] ?? '') + row((r.kanji ?? []).join('/'), r.kana.join('/'), r.meaning);
    for (const level of Object.keys(pages)) pages[level] = page(pages[level]);
    const result = vocabLevels(pages, words, REVIEWED);
    expect(result.decisions).toEqual([]);
    expect(result.staleReviews).toEqual([]);
    levels = result.wordLevels;
  }, 60000);

  it('names each row once, with a reason, and only entries read as the row says', () => {
    expect(new Set(REVIEWED.map((r) => JSON.stringify([r.level, r.kanji, r.kana, r.meaning]))).size).toBe(REVIEWED.length);
    for (const r of REVIEWED) {
      expect(r.why).toBeTruthy();
      for (const entry of r.entries) {
        const forms = words.filter((w) => w.entSeq === entry).flatMap((w) => w.forms);
        expect([r.kana, entry, r.kana.some((k) => forms.includes(k) || forms.includes(k.replace(/と$/, '')))]).toEqual([r.kana, entry, true]);
      }
    }
  });

  it.each([
    ['いい', 282069099, 5],
    ['良い', 160582000, 5],
    ['お祖父さん', 100232000, 5],
    ['おじさん', 226149099, 5],
    ['誰か', 141684000, 5],
    ['ゆっくり', 101305099, 5],
    ['真ん中', 160435000, 4],
    ['ああ (ah)', 156544099, 4],
    ['より', 101319099, 5],
    ['方', 151693000, 5],
    ['キロ', 104261099, 5],
    ['鍵', 126049000, 5],
    ['成る', 137561000, 5],
    ['段々', 159735000, 5],
    ['掛ける', 120761000, 5],
    ['掛かる', 120759000, 5],
    ['箸', 147641000, 5],
    ['履く', 160726000, 5],
    ['上げる', 135232000, 4],
    ['ミス (mistake)', 113065099, 3],
    ['そっと (softly)', 100681099, 3],
    ['せめて (at least)', 100657099, 2],
  ])('%s keeps or gets its level', (_, id, level) => {
    expect(levels.get(id)).toBe(level);
  });

  it.each([
    ['かぎ (hook)', 163296099],
    ['なる (archaic)', 213826099],
    ['だんだん (thank you)', 254618099],
    ['挙げる', 286481800],
    ['率土', 155123000],
    ['攻め手', 167516000],
    ['と', 100849099],
    ['し', 208664099],
    ['カード (curd)', 284832599],
    ['ファン (fun)', 284412799],
  ])('%s takes no level from these rows', (_, id) => {
    expect(levels.has(id)).toBe(false);
  });
});

describe('the N5 words to review after a build', () => {
  const { levelWarnings, validateDictionaryFile } = require('../validate');
  const MUST = [126049000, 137561000, 159735000, 120761000, 120759000, 282069099, 160582000, 100042099, 101319099, 104261099, 123741000, 147641000, 160726000, 151267000, 130362000, 226149099];
  const MUST_NOT = [163296099, 213826099, 254618099];
  const run = (levels) => {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(':memory:');
    db.exec('CREATE TABLE words (id INTEGER PRIMARY KEY, vocab_jlpt INTEGER)');
    for (const [id, level] of levels) db.prepare('INSERT INTO words VALUES (?, ?)').run(id, level);
    const out = levelWarnings(db);
    db.close();
    return out;
  };

  it('says nothing when the everyday words are N5 and their homographs are not', () => {
    expect(run([...MUST.map((id) => [id, 5]), ...MUST_NOT.map((id) => [id, null])])).toEqual([]);
  });

  it('warns, without failing, for each word that is otherwise', () => {
    const warnings = run([...MUST.map((id, i) => [id, i === 0 ? 3 : 5]), ...MUST_NOT.map((id, i) => [id, i === 0 ? 5 : null])]);
    expect(warnings).toHaveLength(2);
    expect(warnings.every((w) => w.startsWith('review: '))).toBe(true);
    expect(warnings.join('\n')).toMatch(/126049000.*\n.*163296099/);
    expect(typeof validateDictionaryFile).toBe('function');
  });
});
