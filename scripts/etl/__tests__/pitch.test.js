/**
 * @jest-environment node
 */
const { accentsFor, foldKana, parseAccents } = require('../pitch');

const accents = (lines) => parseAccents(lines.join('\n'));
const word = (spelling, reading, pos = []) => ({ word: spelling, reading, senses: [{ pos }] });

describe('parseAccents', () => {
  it('keys kana words by themselves and drops lines without an accent', () => {
    const map = accents(['バス\t\t1', '食べる\tたべる\t2', '空\t\t', '\t\t3', 'どれ\t\t0,2,0']);
    expect([...map.keys()]).toEqual(['バス|バス', '食べる|たべる', 'どれ|どれ']);
    expect(accentsFor(map, word('どれ', 'どれ'))).toEqual([0, 2]);
  });

  it('reads \r\n lines', () => {
    expect(accentsFor(accents(['食べる\tたべる\t2\r', 'バス\t\t1\r']), word('食べる', 'たべる'))).toEqual([2]);
  });
});

describe('accentsFor', () => {
  it('finds the exact spelling and reading first', () => {
    const map = accents(['缶詰\tかんづめ\t0', '缶詰\tカンづめ\t3,4']);
    expect(accentsFor(map, word('缶詰', 'かんづめ'))).toEqual([0]);
  });

  it('falls back to the reading with katakana read as hiragana', () => {
    const map = accents(['缶詰\tカンづめ\t3,4', '缶\tカン\t1']);
    expect(accentsFor(map, word('缶詰', 'かんづめ'))).toEqual([3, 4]);
    expect(accentsFor(map, word('缶', 'かん'))).toEqual([1]);
    expect(accentsFor(map, word('缶詰', 'かんずめ'))).toBeNull();
  });

  it('folds a katakana word read in katakana too', () => {
    const map = accents(['コップ\t\t1']);
    expect(accentsFor(map, word('コップ', 'コップ'))).toEqual([1]);
    expect(accentsFor(map, word('コップ', 'こっぷ'))).toEqual([1]);
  });

  it('is null when Kanjium has neither', () => {
    expect(accentsFor(accents(['缶詰\tカンづめ\t3,4']), word('缶', 'かん'))).toBeNull();
  });

  it('leaves out a downstep past the last mora (a slip in the list)', () => {
    expect(accentsFor(accents(['言論機関\tげんろんきかん\t8,7']), word('言論機関', 'げんろんきかん'))).toEqual([7]);
    expect(accentsFor(accents(['茶\tちゃ\t2']), word('茶', 'ちゃ'))).toBeNull();
  });

  it('puts the accents of the word\'s own class first when Kanjium tags them', () => {
    const map = accents(['２つ\tふたつ\t(副)0,(名)3', 'がらがら\t\t(副)1,(形動)0,(名)3,4,0']);
    expect(accentsFor(map, word('２つ', 'ふたつ', ['n']))).toEqual([3, 0]);
    expect(accentsFor(map, word('２つ', 'ふたつ', ['adv']))).toEqual([0, 3]);
    expect(accentsFor(map, word('がらがら', 'がらがら', ['adj-na']))).toEqual([0, 1, 3, 4]);
    expect(accentsFor(map, word('がらがら', 'がらがら', ['n', 'adv']))).toEqual([1, 0, 3, 4]);
  });

  it('keeps Kanjium\'s order when no tag fits the word, or there are no tags', () => {
    const map = accents(['２つ\tふたつ\t(副)0,(名)3', '食べる\tたべる\t2,0']);
    expect(accentsFor(map, word('２つ', 'ふたつ', ['v1']))).toEqual([0, 3]);
    expect(accentsFor(map, word('２つ', 'ふたつ'))).toEqual([0, 3]);
    expect(accentsFor(map, word('食べる', 'たべる', ['v1']))).toEqual([2, 0]);
  });

  it('reads tags with several classes and a leading untagged run', () => {
    const map = accents(['かちかち\t\t(形動)0,(副;名)1', 'お手前\tおてまえ\t(名)2,(代)2,0']);
    expect(accentsFor(map, word('かちかち', 'かちかち', ['n']))).toEqual([1, 0]);
    expect(accentsFor(map, word('お手前', 'おてまえ', ['pn']))).toEqual([2, 0]);
  });
});

describe('foldKana', () => {
  it('turns katakana into hiragana and leaves the rest', () => {
    expect(foldKana('カンづめ')).toBe('かんづめ');
    expect(foldKana('ビーおー')).toBe('びーおー');
    expect(foldKana('３D')).toBe('３D');
  });
});
