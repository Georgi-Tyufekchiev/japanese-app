import { parseRubyText, rubyPlainText, rubySpokenText, toRubyText } from '../ruby';

describe('parseRubyText', () => {
  it('annotates single kanji', () => {
    expect(parseRubyText('私[わたし]は学[がく]生[せい]です')).toEqual([
      { text: '私', reading: 'わたし' },
      { text: 'は' },
      { text: '学', reading: 'がく' },
      { text: '生', reading: 'せい' },
      { text: 'です' },
    ]);
  });

  it('covers the whole kanji run before the bracket', () => {
    expect(parseRubyText('これは日本語[にほんご]です')).toEqual([
      { text: 'これは' },
      { text: '日本語', reading: 'にほんご' },
      { text: 'です' },
    ]);
  });

  it('stops the base at kana (okurigana and prefixes)', () => {
    expect(parseRubyText('お茶[ちゃ]を飲[の]む')).toEqual([
      { text: 'お' },
      { text: '茶', reading: 'ちゃ' },
      { text: 'を' },
      { text: '飲', reading: 'の' },
      { text: 'む' },
    ]);
  });

  it('accepts full-width brackets from the iOS Japanese keyboard', () => {
    expect(parseRubyText('漢字［かんじ］')).toEqual([{ text: '漢字', reading: 'かんじ' }]);
  });

  it('uses | to mark a base that includes kana', () => {
    expect(parseRubyText('|お母さん[おかあさん]が来[き]た')).toEqual([
      { text: 'お母さん', reading: 'おかあさん' },
      { text: 'が' },
      { text: '来', reading: 'き' },
      { text: 'た' },
    ]);
  });

  it('includes 々 in kanji runs', () => {
    expect(parseRubyText('時々[ときどき]')).toEqual([{ text: '時々', reading: 'ときどき' }]);
  });

  it('keeps unusable brackets as plain text', () => {
    expect(parseRubyText('はい[yes]')).toEqual([{ text: 'はい[yes]' }]);
    expect(parseRubyText('漢字[かんじ')).toEqual([{ text: '漢字[かんじ' }]);
    expect(parseRubyText('漢字[]です')).toEqual([{ text: '漢字[]です' }]);
    expect(parseRubyText('')).toEqual([]);
  });
});

describe('toRubyText', () => {
  it.each(['私[わたし]は学[がく]生[せい]です', 'お茶[ちゃ]を飲[の]む', '|お母さん[おかあさん]が来[き]た', '漢字'])(
    'round-trips %s',
    (text) => {
      expect(toRubyText(parseRubyText(text))).toBe(text);
    },
  );

  it('adds a marker when plain kanji precede an annotated base', () => {
    const segments = [{ text: '日本' }, { text: '語', reading: 'ご' }];
    expect(parseRubyText(toRubyText(segments))).toEqual(segments);
  });
});

describe('plain and spoken text', () => {
  const segments = parseRubyText('私[わたし]は学生[がくせい]です');

  it('strips readings for display', () => {
    expect(rubyPlainText(segments)).toBe('私は学生です');
  });

  it('substitutes readings for speech', () => {
    expect(rubySpokenText(segments)).toBe('わたしはがくせいです');
  });
});
