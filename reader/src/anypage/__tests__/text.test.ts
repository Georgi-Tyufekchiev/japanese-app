import { describe, expect, it } from 'vitest';

import { placeFor } from '../place';
import { assemble, hasJapanese, locate, pieceAt, sentenceAt, sourceRefOf, splitSentences, startOf, type Chunk } from '../text';

const parts = (text: string) => splitSentences(text).map((s) => text.slice(s.start, s.end));

describe('assemble', () => {
  it('joins the nodes of a block and keeps where each one begins', () => {
    const a = { id: 'a' };
    const b = { id: 'b' };
    const { text, segments } = assemble<typeof a>([
      { text: '日本語を', node: a },
      { text: '勉強する。', node: b },
    ]);
    expect(text).toBe('日本語を勉強する。');
    expect(startOf(segments, b)).toBe(4);
    expect(locate(segments, 5)).toEqual({ node: b, offset: 1 });
    expect(locate(segments, 4)).toEqual({ node: b, offset: 0 });
    expect(locate(segments, 4, true)).toEqual({ node: a, offset: 4 });
  });

  it('turns a break into a newline, once, and not at the start', () => {
    const chunks: Chunk<string>[] = [{ break: true }, { text: '一', node: 'x' }, { break: true }, { break: true }, { text: '二', node: 'y' }];
    expect(assemble(chunks).text).toBe('一\n二');
  });
});

describe('splitSentences', () => {
  it('cuts after 。！？ and keeps the closing brackets with the sentence', () => {
    expect(parts('今日は雨です。明日は晴れるでしょう！「本当？」と彼は言った。')).toEqual([
      '今日は雨です。',
      '明日は晴れるでしょう！',
      '「本当？」',
      'と彼は言った。',
    ]);
  });

  it('cuts at a newline and drops what has no Japanese', () => {
    expect(parts('見出し\n\nHello world.\n本文です。')).toEqual(['見出し', '本文です。']);
  });

  it('keeps !! and ?! together', () => {
    expect(parts('すごい！！次へ')).toEqual(['すごい！！', '次へ']);
  });

  it('cuts a very long run at a comma near the limit, never inside a surrogate pair', () => {
    const long = ('あ'.repeat(120) + '、').repeat(6);
    const cuts = splitSentences(long, 500);
    expect(cuts.length).toBeGreaterThan(1);
    expect(cuts.every((s) => s.end - s.start <= 500)).toBe(true);
    expect(cuts.map((s) => long.slice(s.start, s.end)).join('')).toBe(long);
    const emoji = '𠮟'.repeat(400);
    for (const s of splitSentences(emoji, 501)) {
      const piece = emoji.slice(s.start, s.end);
      expect(piece).toBe(Array.from(piece).join(''));
    }
  });

  it('does not take the dots of a number or an address for the end of a sentence', () => {
    expect(parts('価格は3.5円です。')).toEqual(['価格は3.5円です。']);
  });
});

describe('sentenceAt', () => {
  const text = '一つ目の文です。二つ目の文です。';
  it('finds the sentence that holds the offset, with its own offsets', () => {
    expect(sentenceAt(text, 2)).toEqual({ start: 0, end: 8 });
    expect(sentenceAt(text, 9)).toEqual({ start: 8, end: 16 });
  });
  it('is null outside any Japanese sentence', () => {
    expect(sentenceAt('English only.\n日本語。', 3)).toBeNull();
  });
});

describe('pieceAt', () => {
  const pieces = [
    { kind: 'word', start: 0, text: '日本語' },
    { kind: 'grammar', start: 3, text: 'を' },
    { kind: 'punctuation', start: 4, text: '、' },
    { kind: 'word', start: 5, text: '勉強' },
  ];
  it('picks the piece the offset falls in', () => {
    expect(pieceAt(pieces, 1)).toBe(0);
    expect(pieceAt(pieces, 3)).toBe(1);
    expect(pieceAt(pieces, 6)).toBe(3);
  });
  it('is -1 on punctuation and outside the sentence', () => {
    expect(pieceAt(pieces, 4)).toBe(-1);
    expect(pieceAt(pieces, 9)).toBe(-1);
  });
});

describe('hasJapanese', () => {
  it('is true for kana and kanji only', () => {
    expect(hasJapanese('abc')).toBe(false);
    expect(hasJapanese('abc ー')).toBe(true);
    expect(hasJapanese('１２３')).toBe(false);
    expect(hasJapanese('日')).toBe(true);
  });
});

describe('sourceRefOf', () => {
  const allowed = /^[\w.:/?=&%-]+$/;
  it('drops the fragment and credentials and keeps the page', () => {
    expect(sourceRefOf('https://user:pw@news.example.jp/a/b?id=3#top')).toBe('https://news.example.jp/a/b?id=3');
  });
  it('percent-encodes what the database would refuse', () => {
    const ref = sourceRefOf('https://example.jp/記事/a+b~c(1)!?q=日本&x=@,;')!;
    expect(ref).toMatch(allowed);
    expect(ref).toContain('%E8%A8%98');
    expect(ref).toContain('%7E');
    expect(ref).toContain('%28');
  });
  it('is at most 200 characters and never cut inside an escape', () => {
    const ref = sourceRefOf('https://example.jp/' + '日'.repeat(100))!;
    expect(ref.length).toBeLessThanOrEqual(200);
    expect(ref).toMatch(allowed);
    expect(ref.endsWith('%')).toBe(false);
    expect(/%[0-9A-F]?$/i.test(ref) && !/%[0-9A-F]{2}$/i.test(ref)).toBe(false);
  });
  it('is null for an address that is not a web page', () => {
    expect(sourceRefOf('chrome://extensions')).toBeNull();
    expect(sourceRefOf('not a url')).toBeNull();
  });
});

describe('placeFor', () => {
  const view = { width: 1000, height: 800 };
  it('puts the card below the word when there is room', () => {
    expect(placeFor({ left: 100, right: 160, top: 100, bottom: 130 }, view)).toEqual({ left: 100, top: 138 });
  });
  it('puts it above the word near the bottom, anchored by its bottom edge', () => {
    expect(placeFor({ left: 100, right: 160, top: 700, bottom: 730 }, view)).toEqual({ left: 100, bottom: 108 });
  });
  it('keeps it inside the window at the right edge', () => {
    expect(placeFor({ left: 980, right: 1000, top: 100, bottom: 130 }, view).left).toBe(1000 - 540 - 8);
  });
});
