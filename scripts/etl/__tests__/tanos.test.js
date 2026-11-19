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
