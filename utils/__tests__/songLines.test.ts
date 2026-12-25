import { LyricsError } from '../lyricTypes';
import { parseLrc } from '../lrc';
import { hasJapanese, normaliseRepeat, rawSongLines, songLinesFromLrc, songLinesFromParsed } from '../songLines';

// Invented lines only, never real lyrics.

describe('songLinesFromLrc', () => {
  it('turns synced lyrics into lines with times, Japanese flags and indexes', () => {
    const lines = songLinesFromLrc('[ti:Invented]\n[00:01.00]あおい そら\n[00:04.50]Hello sky\n[00:08.00]ひかり hello\n');
    expect(lines).toEqual([
      { i: 0, tMs: 1000, text: 'あおい そら', jp: true, repeat: 1, firstIndex: 0 },
      { i: 1, tMs: 4500, text: 'Hello sky', jp: false, repeat: 1, firstIndex: 1 },
      { i: 2, tMs: 8000, text: 'ひかり hello', jp: true, repeat: 1, firstIndex: 2 },
    ]);
  });

  it('groups identical lines: repeat is the group size, firstIndex the first line', () => {
    const lines = songLinesFromLrc(
      ['[00:01.00]うみへ いこう', '[00:04.00]ひとり きり', '[00:07.00]うみへ いこう！', '[00:10.00]ふたり', '[00:13.00]うみへいこう'].join('\n'),
    );
    expect(lines.map((l) => [l.repeat, l.firstIndex])).toEqual([
      [3, 0],
      [1, 1],
      [3, 0],
      [1, 3],
      [3, 0],
    ]);
  });

  it('a line with several time tags is the same line again', () => {
    const lines = songLinesFromLrc('[00:10.00][00:30.00]ららら\n[00:20.00]ことば\n');
    expect(lines.map((l) => [l.tMs, l.text, l.repeat, l.firstIndex])).toEqual([
      [10000, 'ららら', 2, 0],
      [20000, 'ことば', 1, 1],
      [30000, 'ららら', 2, 0],
    ]);
  });

  it('English repeats group too (case and punctuation ignored)', () => {
    const lines = songLinesFromLrc('[00:01.00]Oh, la la\n[00:03.00]Oh la la!\n[00:05.00]Something else\n');
    expect(lines.map((l) => l.repeat)).toEqual([2, 2, 1]);
    expect(lines.every((l) => !l.jp)).toBe(true);
  });

  it('drops lines with no lyric text, such as a music note', () => {
    const lines = songLinesFromLrc('[00:01.00]♪\n[00:02.00]あいう\n[00:03.00]♪ ♪\n[00:04.00]...\n[00:05.00]えお\n[00:06.00]\n');
    expect(lines.map((l) => [l.i, l.text])).toEqual([
      [0, 'あいう'],
      [1, 'えお'],
    ]);
  });

  it('keeps a music note that sits next to words', () => {
    expect(songLinesFromLrc('[00:01.00]♪ あいう ♪\n').map((l) => l.text)).toEqual(['♪ あいう ♪']);
  });

  it('plain, unsynced lyrics give lines with no time', () => {
    const lines = songLinesFromLrc('あいう\n\nHello there\n♪\nあいう\n');
    expect(lines).toEqual([
      { i: 0, tMs: null, text: 'あいう', jp: true, repeat: 2, firstIndex: 0 },
      { i: 1, tMs: null, text: 'Hello there', jp: false, repeat: 1, firstIndex: 1 },
      { i: 2, tMs: null, text: 'あいう', jp: true, repeat: 2, firstIndex: 0 },
    ]);
  });

  it('reads Windows line endings', () => {
    expect(songLinesFromLrc('[00:01.00]いち\r\n[00:02.00]に\r\n').map((l) => l.text)).toEqual(['いち', 'に']);
    expect(songLinesFromLrc('あ\r\nい\r\n').map((l) => l.text)).toEqual(['あ', 'い']);
  });

  it('returns no lines when nothing has lyric text, and throws on empty input', () => {
    expect(songLinesFromLrc('[00:01.00]♪\n[00:02.00]♪\n')).toEqual([]);
    expect(() => songLinesFromLrc('')).toThrow(LyricsError);
  });

  it('the credits a file begins with are no Japanese line, and keep their place', () => {
    const lines = songLinesFromLrc('[00:00.00]作词 : 見本 太郎\n[00:00.50]混音工程师：見本\n[00:01.00]きみは言った : おはよう\n[00:05.00]あおい そら');
    expect(lines.map((l) => [l.i, l.jp])).toEqual([[0, false], [1, false], [2, true], [3, true]]);
  });

  it('does not follow the offset tag of the file', () => {
    expect(songLinesFromLrc('[offset:-1500]\n[00:01.00]あおい そら')[0].tMs).toBe(1000);
  });

  it('works from already parsed lyrics', () => {
    const lines = songLinesFromParsed({ timing: 'Line', lines: [{ startMs: 500, endMs: 900, text: ' ことば  ひとつ ' }] });
    expect(lines).toEqual([{ i: 0, tMs: 500, text: 'ことば ひとつ', jp: true, repeat: 1, firstIndex: 0 }]);
  });
});

describe('helpers', () => {
  it('hasJapanese sees kana and kanji, not Latin or punctuation', () => {
    expect(hasJapanese('abc あ')).toBe(true);
    expect(hasJapanese('ア')).toBe(true);
    expect(hasJapanese('海')).toBe(true);
    expect(hasJapanese('Hello, world 123')).toBe(false);
    expect(hasJapanese('♪ …')).toBe(false);
  });

  it('normaliseRepeat ignores width, case, spaces and punctuation', () => {
    expect(normaliseRepeat('ＡＢｃ， de!')).toBe('abcde');
    expect(normaliseRepeat('うみ へ！')).toBe(normaliseRepeat('うみへ'));
  });

  it('puts the real letter for a look-alike some files have', () => {
    expect(songLinesFromLrc('[00:01.00]\u2f8f\u304f\u6bcf\u65e5')[0].text).toBe('\u884c\u304f\u6bce\u65e5'); // 行く毎日
  });
});

describe('rawSongLines', () => {
  const sources = [
    ['credits, ♪ rows, singer tags, repeats and an offset tag', '[offset:500]\n[00:00.50]作詞 : Invented\n[00:01.00]♪\n[00:02.00][ジ/ミ] あおい そら\n[00:03.00]...\n[00:04.00][00:09.00]ひかり\n[00:05.00]\n[00:06.00]Hello  sky\n'],
    ['plain lyrics', 'あおい そら\n\n♪\n[ミ] ひかり\nHello sky\n'],
  ] as const;

  it.each(sources)('%s: each kept line maps to its SongLine', (_name, source) => {
    const { texts, kept } = rawSongLines(source);
    const lines = songLinesFromLrc(source, 60_000);
    expect(texts).toEqual(parseLrc(source, undefined, { ignoreOffset: true }).lines.map((l) => l.text));
    expect([...kept.values()]).toEqual(lines.map((l) => l.i));
    for (const [raw, i] of kept) expect(texts[raw].replace(/\s+/g, ' ')).toContain(lines[i].text);
  });

  it('numbers the dropped lines too', () => {
    const { texts, kept } = rawSongLines(sources[0][1]);
    expect(texts).toEqual(['作詞 : Invented', '♪', '[ジ/ミ] あおい そら', '...', 'ひかり', 'Hello  sky', 'ひかり']);
    expect([...kept]).toEqual([[0, 0], [2, 1], [4, 2], [5, 3], [6, 4]]);
  });
});
