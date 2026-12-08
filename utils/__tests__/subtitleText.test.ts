import { spokenText } from '@/utils/subtitleText';

describe('spokenText (docs/breakdown.md 7.6.5)', () => {
  it('leaves a plain line alone', () => {
    const plain = spokenText('今日はいい天気ですね。');
    expect(plain).toMatchObject({ text: '今日はいい天気ですね。', parts: ['今日はいい天気ですね。'], tags: [], captions: [], captionOnly: false });
    expect(plain.from).toEqual(Array.from({ length: 11 }, (_, i) => i));
  });

  it('takes the speaker tags after a dialogue dash out, keeping the dashes and the parts apart', () => {
    expect(spokenText('-（部員）うわぁ キッツ～-（部員）かわいそう')).toMatchObject({
      text: '-うわぁ キッツ～-かわいそう',
      parts: ['うわぁ キッツ～', 'かわいそう'],
      tags: ['部員'],
      captionOnly: false,
    });
    expect(spokenText('-（新崎）ほな 俺ら行くわ　なっ？-（秋紀）あっ ウイッス')).toMatchObject({
      text: '-ほな 俺ら行くわ　なっ？-あっ ウイッス',
      tags: ['新崎', '秋紀'],
    });
    expect(spokenText('-（男性）へえ～\n-（伊藤）なっ？')).toMatchObject({ text: '-へえ～\n-なっ？', parts: ['へえ～', 'なっ？'] });
  });

  it('knows where the kept text came from, so readings can follow it', () => {
    const { text, from } = spokenText('-（秋紀）ウイッス');
    expect(text).toBe('-ウイッス');
    expect(from).toEqual([0, 5, 6, 7, 8]);
  });

  it('marks a row that is only a bracket as a caption, and a cue of only captions as caption-only', () => {
    expect(spokenText('（携帯電話のバイブレーター）')).toMatchObject({ text: '', captions: ['（携帯電話のバイブレーター）'], tags: [], captionOnly: true });
    expect(spokenText('(クローゼットの開閉音)\n何だ？')).toMatchObject({ text: '何だ？', captionOnly: false, captions: ['(クローゼットの開閉音)'] });
    expect(spokenText('-（大河）-（リン）')).toMatchObject({ text: '', captionOnly: true });
    expect(spokenText('何だ？\n（物音）')).toMatchObject({ text: '何だ？', captionOnly: false });
  });

  it('keeps 〈 〉 (text on a screen or a phone), brackets with no Japanese, and brackets inside speech', () => {
    expect(spokenText('〈それってユンギョルの見解でしょ〉')).toMatchObject({ text: '〈それってユンギョルの見解でしょ〉', captionOnly: false });
    expect(spokenText('-(door slams)')).toMatchObject({ text: '-(door slams)', captionOnly: false, tags: [] });
    expect(spokenText('彼は（笑）と言った')).toMatchObject({ text: '彼は（笑）と言った', tags: [] });
    // A row's first bracket without a dash is the reader's speaker label (subtitles/clean.ts), not this.
    expect(spokenText('（大河）うん')).toMatchObject({ text: '（大河）うん', tags: [] });
  });

  it('is not caption-only when nothing was taken out', () => {
    expect(spokenText('…')).toMatchObject({ text: '…', captionOnly: false });
    expect(spokenText('')).toMatchObject({ text: '', captionOnly: false });
  });
});
