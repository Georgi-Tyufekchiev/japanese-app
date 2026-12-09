import type { Morpheme } from '@/utils/parse/lattice';
import { unidicName, unidicProperNoun, withUnidicNames } from '@/utils/parse/unidicNames';
import type { Piece } from '@/utils/sentence';
import { isSoundShape, markSounds } from '@/utils/sounds';

/** Pieces from "text:kind" parts laid end to end (u unknown, w word, g grammar, p punctuation). */
function pieces(...parts: string[]): Piece[] {
  let start = 0;
  return parts.map((part) => {
    const [text, kind] = part.split(':');
    const piece = (
      kind === 'p'
        ? { kind: 'punctuation', text, start }
        : kind === 'u'
          ? { kind: 'unknown', text, start, furigana: [{ text }] }
          : { kind: kind === 'g' ? 'grammar' : 'word', text, start, furigana: [{ text }], match: { word: { conjugation: null }, steps: [] } }
    ) as Piece;
    start += text.length;
    return piece;
  });
}
const sounds = (list: Piece[]) => markSounds(list).map((p) => (p.kind === 'unknown' && p.sound ? `${p.text}!` : p.text)).join(' ');

const morpheme = (surface: string, start: number, pos: string[], reading = ''): Morpheme => ({
  surface,
  start,
  pos,
  lemma: surface,
  reading,
  cType: '',
  cForm: '',
  unknown: false,
});

describe('sounds in spoken lines (docs/breakdown.md 7.6.1)', () => {
  it('knows the shapes of a sound', () => {
    for (const text of ['ん', 'っ', 'んー', 'うっ', 'くうっ', 'げほっ', 'ちょっ', 'どぉ', 'うう', 'ううっ', 'うぅ', 'んん', 'ギャアアアア', 'ハッ']) {
      expect([text, isSoundShape(text)]).toEqual([text, true]);
    }
    for (const text of ['がえ', 'いだ', 'ぼ', 'ちまえ', 'てりゃ', 'め', '近う', 'はっ薄', 'ゲーム', 'ABC']) {
      expect([text, isSoundShape(text)]).toEqual([text, false]);
    }
  });

  it('marks only unknown pieces that stand apart', () => {
    expect(sounds(pieces('うっ:u', '！:p'))).toBe('うっ! ！');
    expect(sounds(pieces('はっ:u', '薄:u', '刃:w'))).toBe('はっ! 薄 刃');
    expect(sounds(pieces('旦那様:w', 'ん:u', '？:p'))).toBe('旦那様 ん! ？');
    // ん inside a line is a contraction the breakdown missed (部屋ん中, いかないんだろ), and こっ before から is こっから.
    expect(sounds(pieces('部屋:w', 'ん:u', '中:w'))).toBe('部屋 ん 中');
    const [verb, n, mark] = pieces('してる:w', 'ん:u', '？:p');
    const explanatory = [{ ...verb, match: { word: { conjugation: 'v1' }, steps: [] } } as unknown as Piece, n, mark];
    expect(sounds(explanatory)).toBe('してる ん ？');
    expect(sounds(pieces('もう:w', ' :p', 'こっ:u', 'から:g'))).toBe('もう   こっ から');
    // Three kana only at the start, a small vowel ending only after one kana: レジィ and るせぇ are not sounds.
    expect(sounds(pieces('好:w', 'キダッ:u', '!!:p'))).toBe('好 キダッ !!');
    expect(sounds(pieces('レジィ:u', '!!:p'))).toBe('レジィ !!');
    expect(sounds(pieces('げほっ:u', '！:p'))).toBe('げほっ! ！');
    expect(sounds(pieces('刃:w', 'め:u', '…:p'))).toBe('刃 め …');
  });

  it('marks hiragana alone, stutters and a cry the dictionary half knows', () => {
    expect(sounds(pieces('ぐわ:u', '!!:p'))).toBe('ぐわ! !!');
    expect(sounds(pieces('ど:u', '…:p', ' :p', 'どうして:w'))).toBe('ど! …   どうして');
    expect(sounds(pieces('ど:u', '…:p', 'なぜ:w'))).toBe('ど! … なぜ');
    expect(sounds(pieces('う:u', 'おおーっ:w', '！:p'))).toBe('う! おおーっ ！');
    expect(sounds(pieces('う:u', 'おおーっ:w', 'と:g'))).toBe('う おおーっ と');
  });

  it('takes UniDic interjections that cover the piece exactly', () => {
    const list = pieces('あちゃー:u', 'こいつ:w');
    expect(markSounds(list, [morpheme('あちゃー', 0, ['感動詞', 'フィラー'])])[0]).toMatchObject({ sound: true });
    expect(markSounds(list, [morpheme('あちゃ', 0, ['感動詞', 'フィラー'])])[0]).not.toHaveProperty('sound');
  });

  it('wants a sound’s shape: ほな is a word cut short, laughter is a sound (7.6.4)', () => {
    expect(sounds(pieces('ほな:u', ' :p', '俺:w'))).toBe('ほな   俺');
    expect(sounds(pieces('へえ:u', '！:p'))).toBe('へえ! ！');
    expect(sounds(pieces('ぎゃ:u', '！:p'))).toBe('ぎゃ! ！');
    const list = pieces('ほな:u', ' :p');
    expect(markSounds(list, [morpheme('ほな', 0, ['感動詞', '一般'])])[0]).not.toHaveProperty('sound');
    for (const text of ['ハハハハッ', 'フフフフッ', 'うほほ', 'アタタタ']) expect([text, isSoundShape(text)]).toEqual([text, true]);
    expect(sounds(pieces('ハハハハッ:u', '…:p'))).toBe('ハハハハッ! …');
  });

  it('hears a short laugh and a laugh drawn out (7.6.7)', () => {
    for (const text of ['ハハ', 'へへ', 'ふふっ', 'フーフーフー', 'ハハハハハ']) expect([text, isSoundShape(text)]).toEqual([text, true]);
    // Two of a kana that is no laugh is no sound shape (ここ, ママ are words when the dictionary has them).
    for (const text of ['ここ', 'ママ', 'はひ']) expect([text, isSoundShape(text)]).toEqual([text, false]);
    expect(sounds(pieces('ハハ:u', '…:p'))).toBe('ハハ! …');
  });

  it('hears a laugh with っ, a stutter with っ or small kana, and a lone cry mora (7.6.8)', () => {
    for (const text of ['ハッハ', 'アッハハッ', 'あはは', 'うっうっ', 'ドゥルルルルル']) expect([text, isSoundShape(text)]).toEqual([text, true]);
    expect(sounds(pieces('ハハッ:u', 'いってらっしゃい:w'))).toBe('ハハッ! いってらっしゃい');
    expect(sounds(pieces('ギュー:u', 'いって:w'))).toBe('ギュー いって');
    expect(sounds(pieces('ギョ:u', '？:p'))).toBe('ギョ! ？');
  });

  it('leaves names alone', () => {
    const [name] = pieces('うっ:u');
    expect(markSounds([{ ...name, name: { readings: [], kinds: [] } } as Piece])[0]).not.toHaveProperty('sound');
  });
});

describe('names from UniDic (Onigi Reader)', () => {
  const person = (surface: string, start: number, kind: string, reading = '') => morpheme(surface, start, ['名詞', '固有名詞', '人名', kind], reading);

  it('names two or more kanji or katakana covered by people’s names, with a reading from one morpheme only', () => {
    expect(unidicName('佐藤', 0, [person('佐藤', 0, '姓', 'さとう')])).toEqual({ readings: ['さとう'], kinds: ['surname'] });
    expect(unidicName('憂太', 0, [person('憂', 0, '名', 'ゆう'), person('太', 1, '名', 'ふとし')])).toEqual({ readings: [], kinds: [] });
    expect(unidicName('ケン', 0, [person('ケン', 0, '名', 'けん')])).toEqual({ readings: [], kinds: ['given'] });
  });

  it('does not name one kanji, a place, a guess or a span the morphemes do not fit', () => {
    expect(unidicName('勉', 0, [person('勉', 0, '名', 'つとむ')])).toBeUndefined();
    expect(unidicName('タヒチ', 0, [morpheme('タヒチ', 0, ['名詞', '固有名詞', '地名', '国'])])).toBeUndefined();
    expect(unidicName('佐藤', 0, [{ ...person('佐藤', 0, '姓'), unknown: true }])).toBeUndefined();
    expect(unidicName('佐藤', 0, [person('佐藤さ', 0, '姓')])).toBeUndefined();
  });

  it('reads one proper noun of two kanji or more as a name or a place (7.6.8)', () => {
    expect(unidicProperNoun(0, 3, [morpheme('軽井沢', 0, ['名詞', '固有名詞', '地名', '一般'], 'カルイザワ')])).toEqual({ readings: ['かるいざわ'], kinds: ['place'] });
    expect(unidicProperNoun(0, 2, [person('山田', 0, '姓', 'ヤマダ')])).toEqual({ readings: ['やまだ'], kinds: ['surname'] });
    expect(unidicProperNoun(0, 1, [person('駿', 0, '名', 'シュン')])).toBeUndefined();
    expect(unidicProperNoun(0, 2, [person('山', 0, '姓'), person('田', 1, '名')])).toBeUndefined();
    expect(unidicProperNoun(0, 2, [morpheme('山田', 0, ['名詞', '普通名詞', '一般', ''])])).toBeUndefined();
  });

  it('wants katakana to be a whole run, not after a kanji', () => {
    const line = pieces('好:w', 'キダ:u');
    expect(withUnidicNames(line, [person('キダ', 1, '姓')])[1]).not.toHaveProperty('name');
    const alone = pieces('ケン:u', 'は:g');
    expect(withUnidicNames(alone, [person('ケン', 0, '名')])[0]).toMatchObject({ name: { kinds: ['given'] } });
  });
});
