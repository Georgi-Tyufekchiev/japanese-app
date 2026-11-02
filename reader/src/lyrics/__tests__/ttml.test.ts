import { describe, expect, it } from 'vitest';

import { LyricsError } from '../types';
import { parseTtml, parseTtmlTime } from '../ttml';

// Hand-written in the shape of Apple Music's lyrics (docs/pc-reader.md 4.6.1); no real lyrics in the repo (15).
const WORD = `<?xml version="1.0" encoding="UTF-8"?>
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:itunes="http://music.apple.com/lyric-ttml-internal" xmlns:ttm="http://www.w3.org/ns/ttml#metadata" itunes:timing="Word" xml:lang="ja">
<head><metadata><ttm:agent type="person" xml:id="v1"/><iTunesMetadata xmlns="http://music.apple.com/lyric-ttml-internal"><songwriters><songwriter>Test Writer</songwriter><songwriter>Other &amp; Co</songwriter></songwriters><translations/></iTunesMetadata></metadata></head>
<body dur="1:05.000">
<div begin="0.5" end="9.2" itunes:songPart="Verse">
<p begin="0.5" end="4.2" itunes:key="L1" ttm:agent="v1"><span begin="0.5" end="1.0">夜</span><span begin="1.0" end="2.25">に</span><span begin="2.25" end="4.2">駆ける</span></p>
<p begin="4.5" end="9.2" itunes:key="L2" ttm:agent="v1"><span begin="4.5" end="5.0">sing</span> <span begin="5.0" end="9.2">along</span></p>
</div>
<div begin="1:02.500" end="1:05.000" itunes:songPart="Chorus">
<p begin="1:02.500" end="1:05.000" itunes:key="L3"><span begin="1:02.500" end="1:03.000">もう</span><span begin="1:03.000" end="1:05.000" ttm:role="x-bg">(ああ)</span></p>
</div>
</body></tt>`;

const LOCALISED = WORD.replace(
  '<translations/>',
  '<translations><translation xml:lang="en"><text for="L1">Running into the night</text></translation></translations><transliterations><transliteration xml:lang="ja-Latn"><text for="L1"><span begin="0.5" end="1.0">yo</span><span begin="1.0" end="2.25">ni</span><span begin="2.25" end="4.2">kakeru</span></text></transliteration></transliterations>',
);

describe('parseTtmlTime', () => {
  it('reads seconds, minutes and hours, with or without an s', () => {
    expect(parseTtmlTime('12')).toBe(12000);
    expect(parseTtmlTime('0.5')).toBe(500);
    expect(parseTtmlTime('12.345s')).toBe(12345);
    expect(parseTtmlTime('1:02.500')).toBe(62500);
    expect(parseTtmlTime('1:02:03.250')).toBe(3723250);
  });

  it('refuses what is not a time', () => {
    for (const bad of [undefined, '', 'soon', '1:2:3:4', '1.5:00', '-3', '1:xx']) expect(parseTtmlTime(bad)).toBeNull();
  });
});

describe('parseTtml', () => {
  it('reads word-timed lines with their words, song parts and singers', () => {
    const song = parseTtml(WORD);
    expect(song.timing).toBe('Word');
    expect(song.language).toBe('ja');
    expect(song.songwriters).toEqual(['Test Writer', 'Other & Co']);
    expect(song.lines).toHaveLength(3);
    expect(song.lines[0]).toEqual({
      startMs: 500,
      endMs: 4200,
      text: '夜に駆ける',
      part: 'Verse',
      agent: 'v1',
      words: [
        { startMs: 500, endMs: 1000, text: '夜' },
        { startMs: 1000, endMs: 2250, text: 'に' },
        { startMs: 2250, endMs: 4200, text: '駆ける' },
      ],
    });
  });

  it('keeps the space between words, and the words join into the line', () => {
    const line = parseTtml(WORD).lines[1];
    expect(line.text).toBe('sing along');
    expect(line.words!.map((w) => w.text).join('')).toBe(line.text);
    expect(line.words![0].text).toBe('sing ');
  });

  it('keeps background voices beside the line, not in its text or words, with minute times', () => {
    const line = parseTtml(WORD).lines[2];
    expect(line.startMs).toBe(62500);
    expect(line.part).toBe('Chorus');
    expect(line.text).toBe('もう');
    expect(line.words!.map((w) => w.text)).toEqual(['もう']);
    expect(line.background).toBe('(ああ)');
  });

  it("reads Apple's wrapped background voice beside the line, and a line that is only one as the line", () => {
    const ttml = `<tt xmlns="http://www.w3.org/ns/ttml" itunes:timing="Word"><body><div>
<p begin="1.0" end="3.0"><span begin="1.0" end="2.0">君と</span><span ttm:role="x-bg"><span begin="1.5" end="2.5">(ずっと</span><span begin="2.5" end="3.0">)</span></span></p>
<p begin="4.0" end="5.0"><span ttm:role="x-bg"><span begin="4.0" end="5.0">(ああ)</span></span></p>
</div></body></tt>`;
    const [first, second] = parseTtml(ttml).lines;
    expect(first).toMatchObject({ text: '君と', background: '(ずっと)' });
    expect(second.text).toBe('(ああ)');
    expect(second.background).toBeUndefined();
  });

  it('attaches romaji to the syllable groups with the same times, and the English line', () => {
    const line = parseTtml(LOCALISED).lines[0];
    expect(line.romaji).toBe('yonikakeru');
    expect(line.words!.map((w) => w.romaji)).toEqual(['yo', 'ni', 'kakeru']);
    expect(line.translation).toBe('Running into the night');
    expect(parseTtml(LOCALISED).lines[1].translation).toBeUndefined();
  });

  it('reads line timing, where the lines have text and no spans', () => {
    const song = parseTtml(
      '<tt xmlns:itunes="x" itunes:timing="Line"><body><div><p begin="1.0" end="3.0">一行目</p><p begin="3.5">二行目&#x3002;</p><p begin="9">三行目</p></div></body></tt>',
    );
    expect(song.timing).toBe('Line');
    expect(song.lines).toEqual([
      { startMs: 1000, endMs: 3000, text: '一行目' },
      { startMs: 3500, endMs: 9000, text: '二行目。' },
      { startMs: 9000, endMs: 9000, text: '三行目' },
    ]);
  });

  it('reads unsynced lyrics as text that does not follow the music', () => {
    const song = parseTtml('<tt itunes:timing="None"><body><div><p>一行目</p><p>二行目</p></div></body></tt>');
    expect(song.timing).toBe('None');
    expect(song.lines.map((l) => l.text)).toEqual(['一行目', '二行目']);
  });

  it('puts lines in time order and drops empty ones', () => {
    const song = parseTtml('<tt itunes:timing="Line"><body><div><p begin="5" end="6">後</p><p begin="1" end="2"> </p><p begin="2" end="3">先</p></div></body></tt>');
    expect(song.lines.map((l) => l.text)).toEqual(['先', '後']);
  });

  it('refuses what is not TTML or is broken', () => {
    expect(() => parseTtml('[00:01.00]hello')).toThrow(LyricsError);
    expect(() => parseTtml('<html><body/></html>')).toThrow('not a TTML');
    expect(() => parseTtml('<tt><body><div><p>unclosed</div></body></tt>')).toThrow(LyricsError);
    expect(() => parseTtml(`<tt>${'<a>'.repeat(100)}</tt>`)).toThrow('nested too deeply');
  });

  it('refuses files past the limits', () => {
    expect(() => parseTtml('x'.repeat(5 * 1024 * 1024 + 1))).toThrow('too large');
    const many = `<tt itunes:timing="Line"><body><div>${'<p begin="1" end="2">あ</p>'.repeat(10_001)}</div></body></tt>`;
    expect(() => parseTtml(many)).toThrow('too many lines');
  });
});
