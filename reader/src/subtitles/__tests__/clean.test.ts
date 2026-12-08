import { describe, expect, it } from 'vitest';

import { cleanCues, cleanLine } from '../clean';

// Hand-written lines in the shapes subtitles use (pc-reader.md 15: no real subtitles in the repo).
describe('cleanLine (pc-reader.md 6.5)', () => {
  it('leaves a plain line as it is', () => {
    expect(cleanLine('今日はいい天気ですね。')).toEqual({ text: '今日はいい天気ですね。', label: null, sounds: [], ruby: [] });
  });

  it('takes a speaker label at the start out of the text', () => {
    expect(cleanLine('（太郎）おはよう！')).toMatchObject({ text: 'おはよう！', label: '太郎' });
    expect(cleanLine('(花子) ただいま')).toMatchObject({ text: 'ただいま', label: '花子' });
  });

  it('keeps sound descriptions and music marks out of the breakdown, to show them', () => {
    expect(cleanLine('［拍手］ありがとうございます')).toMatchObject({ text: 'ありがとうございます', sounds: ['［拍手］'] });
    expect(cleanLine('〔笑〕本当に？')).toMatchObject({ text: '本当に？', sounds: ['〔笑〕'] });
    expect(cleanLine('♪～')).toMatchObject({ text: '～', sounds: ['♪'] });
    expect(cleanLine('♪♪ 君の名前を ♪')).toMatchObject({ text: '君の名前を', sounds: ['♪♪', '♪'] });
    expect(cleanLine('(door slams) どうしたの？')).toMatchObject({ text: 'どうしたの？', sounds: ['(door slams)'] });
  });

  it('drops a romaji line in brackets before the Japanese, but keeps a short sound', () => {
    expect(cleanLine('(Fureru kokoronai koto ba urusai koe ni) 触れる心無い言葉')).toMatchObject({ text: '触れる心無い言葉', sounds: [] });
    expect(cleanLine('(door slams) どうしたの？')).toMatchObject({ sounds: ['(door slams)'] });
    expect(cleanLine('(a long description of a sound)')).toMatchObject({ sounds: ['(a long description of a sound)'] });
  });

  it('knows sounds written in Japanese in round brackets, at the start or anywhere', () => {
    expect(cleanLine('（笑）本当に？')).toMatchObject({ text: '本当に？', label: null, sounds: ['（笑）'] });
    expect(cleanLine('そうですね（笑）')).toMatchObject({ text: 'そうですね', sounds: ['（笑）'] });
    expect(cleanLine('（拍手）ありがとう')).toMatchObject({ text: 'ありがとう', label: null, sounds: ['（拍手）'] });
    expect(cleanLine('（ドアの音）誰？')).toMatchObject({ text: '誰？', label: null, sounds: ['（ドアの音）'] });
    // Names stay speakers, and a reading stays a reading.
    expect(cleanLine('（天の声）始め！')).toMatchObject({ text: '始め！', label: '天の声', sounds: [] });
    expect(cleanLine('足音(あしおと)がした')).toMatchObject({ text: '足音がした', sounds: [] });
  });

  it('takes the speaker tags after a dialogue dash out, to show them as the label (utils/subtitleText.ts)', () => {
    expect(cleanLine('-（部員）うわぁ キッツ～-（部員）かわいそう')).toMatchObject({ text: '-うわぁ キッツ～-かわいそう', label: '部員', sounds: [] });
    expect(cleanLine('-（新崎）ほな 行くわ-（秋紀）あっ ウイッス')).toMatchObject({ text: '-ほな 行くわ-あっ ウイッス', label: '新崎・秋紀' });
    expect(cleanLine('-（男性）へえ～\n-（伊藤）なっ？')).toMatchObject({ text: '-へえ～-なっ？', label: '男性・伊藤' });
  });

  it('keeps a row of only a bracket out of the text, as a sound to show', () => {
    expect(cleanLine('（携帯電話のバイブレーター）')).toEqual({ text: '', label: null, sounds: ['（携帯電話のバイブレーター）'], ruby: [] });
    expect(cleanLine('（クローゼットの開閉音）\n誰だ？')).toMatchObject({ text: '誰だ？', label: null, sounds: ['（クローゼットの開閉音）'] });
    expect(cleanLine('〈それってユンギョルの見解でしょ〉')).toMatchObject({ text: '〈それってユンギョルの見解でしょ〉', label: null });
  });

  it('moves the readings with the text when a tag comes out', () => {
    expect(cleanLine('-（秋紀）漢字(かんじ)', [])).toMatchObject({ text: '-漢字', ruby: [{ start: 1, end: 3, reading: 'かんじ' }] });
    expect(cleanLine('-（秋紀）漢字', [{ start: 5, end: 7, reading: 'かんじ' }])).toMatchObject({ ruby: [{ start: 1, end: 3, reading: 'かんじ' }] });
  });

  it('takes a katakana reading in round brackets as a hint too', () => {
    expect(cleanLine('本気(マジ)だよ')).toMatchObject({ text: '本気だよ', ruby: [{ start: 0, end: 2, reading: 'マジ' }] });
  });

  it('turns a reading in brackets after kanji into a hint over the kanji', () => {
    expect(cleanLine('漢字(かんじ)を書く')).toEqual({
      text: '漢字を書く',
      label: null,
      sounds: [],
      ruby: [{ start: 0, end: 2, reading: 'かんじ' }],
    });
    expect(cleanLine('明日（あした）、渋谷（しぶや）で')).toMatchObject({
      text: '明日、渋谷で',
      ruby: [
        { start: 0, end: 2, reading: 'あした' },
        { start: 3, end: 5, reading: 'しぶや' },
      ],
    });
  });

  it('joins the lines of a cue, with a space only between Latin words', () => {
    expect(cleanLine('今日は\nいい天気')).toMatchObject({ text: '今日はいい天気' });
    expect(cleanLine('Bite size\nJapaneseです')).toMatchObject({ text: 'Bite size Japaneseです' });
  });

  it('does all of it in one line', () => {
    expect(cleanLine('（先生）［チャイム］\n授業(じゅぎょう)を始めます')).toEqual({
      text: '授業を始めます',
      label: '先生',
      sounds: ['［チャイム］'],
      ruby: [{ start: 0, end: 2, reading: 'じゅぎょう' }],
    });
  });

  it('finds a speaker at the start of any row, also once a sound row above is gone (Netflix captions)', () => {
    expect(cleanLine('（ドアが開く音）\n（花子）太郎くん', [{ start: 13, end: 15, reading: 'たろう' }])).toEqual({
      text: '太郎くん',
      label: '花子',
      sounds: ['（ドアが開く音）'],
      ruby: [{ start: 0, end: 2, reading: 'たろう' }],
    });
    expect(cleanLine('（太郎）行くぞ\n（花子）うん')).toMatchObject({ text: '行くぞうん', label: '太郎' });
    // Not at the start of a row: a reading, as before.
    expect(cleanLine('母（おかあさん）が来た')).toMatchObject({ text: '母が来た', label: null });
  });
});

describe('cleanCues', () => {
  it('keeps the times and adds the clean line', () => {
    const [cue] = cleanCues([{ startMs: 1000, endMs: 2000, text: '（太郎）［拍手］すごい' }]);
    expect(cue).toMatchObject({ startMs: 1000, endMs: 2000, text: 'すごい', clean: { label: '太郎', sounds: ['［拍手］'] } });
  });
});
