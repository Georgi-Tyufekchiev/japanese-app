/**
 * @jest-environment node
 */
const { cellVariants, parseTanosVocab, vocabLevels } = require('../tanos');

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
      { kanji: ['見る', '観る'], kana: ['みる'] },
      { kanji: [], kana: ['あそこ'] },
      { kanji: ['案内'], kana: ['あんない'] },
    ]);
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
