import { describe, expect, it } from 'vitest';

import { parseLrc } from '../lrc';
import { LyricsError } from '../types';

describe('parseLrc', () => {
  it('reads timed lines, each ending where the next begins', () => {
    const song = parseLrc('[ti:夜に駆ける]\n[ar:YOASOBI]\n[00:12.50]一行目\n[00:15.00]二行目\n[01:02.5]三行目\n');
    expect(song.timing).toBe('Line');
    expect(song.lines).toEqual([
      { startMs: 12500, endMs: 15000, text: '一行目' },
      { startMs: 15000, endMs: 62500, text: '二行目' },
      { startMs: 62500, endMs: 67500, text: '三行目' },
    ]);
  });

  it("ends the last line at the song's length when it is known", () => {
    expect(parseLrc('[00:01.00]あ', 20_000).lines[0].endMs).toBe(20_000);
  });

  it('reads fractions as decimals (.5, .05 and .050)', () => {
    const times = parseLrc('[00:01.5]a\n[00:02.05]b\n[00:03.050]c\n[00:04]d').lines.map((l) => l.startMs);
    expect(times).toEqual([1500, 2050, 3050, 4000]);
  });

  it('repeats a line for several tags and sorts by time', () => {
    const song = parseLrc('[00:30.00][00:10.00]繰り返し\n[00:20.00]間');
    expect(song.lines.map((l) => [l.startMs, l.text])).toEqual([
      [10000, '繰り返し'],
      [20000, '間'],
      [30000, '繰り返し'],
    ]);
  });

  it('uses a line without text as the end of the one before it', () => {
    const song = parseLrc('[00:10.00]歌\n[00:14.00]\n[00:40.00]次');
    expect(song.lines).toEqual([
      { startMs: 10000, endMs: 14000, text: '歌' },
      { startMs: 40000, endMs: 45000, text: '次' },
    ]);
  });

  it('applies [offset:] in ms: positive makes the lyrics come sooner', () => {
    const song = parseLrc('[offset:+500]\n[00:10.00]歌\n[00:00.20]前');
    expect(song.lines.map((l) => l.startMs)).toEqual([0, 9500]);
  });

  it("reads the enhanced format's word tags", () => {
    const song = parseLrc('[00:10.00]<00:10.00>夜<00:10.50>に <00:11.00>駆ける\n[00:13.00]<00:13.00>次');
    expect(song.timing).toBe('Word');
    expect(song.lines[0].text).toBe('夜に 駆ける');
    expect(song.lines[0].words).toEqual([
      { startMs: 10000, endMs: 10500, text: '夜' },
      { startMs: 10500, endMs: 11000, text: 'に ' },
      { startMs: 11000, endMs: 13000, text: '駆ける' },
    ]);
  });

  it("keeps the words before the first word tag, sung from the line's time", () => {
    const song = parseLrc('[00:10.00]夜に <00:11.00>駆ける\n[00:13.00]<00:13.00>次');
    expect(song.lines[0].text).toBe('夜に 駆ける');
    expect(song.lines[0].words).toEqual([
      { startMs: 10000, endMs: 11000, text: '夜に ' },
      { startMs: 11000, endMs: 13000, text: '駆ける' },
    ]);
  });

  it('keeps the file at line timing when only some lines have word tags', () => {
    const song = parseLrc('[00:10.00]歌\n[00:12.00]<00:12.00>次');
    expect(song.timing).toBe('Line');
    expect(song.lines[1].text).toBe('次');
  });

  it('reads plain lyrics as text that does not follow the music', () => {
    const song = parseLrc('一行目\r\n\r\n二行目\r\n');
    expect(song.timing).toBe('None');
    expect(song.lines.map((l) => l.text)).toEqual(['一行目', '二行目']);
  });

  it('refuses empty files and files past the limits', () => {
    expect(() => parseLrc('')).toThrow(LyricsError);
    expect(() => parseLrc('[ar:x]\n[00:01.00]\n')).toThrow('empty');
    expect(() => parseLrc('x'.repeat(5 * 1024 * 1024 + 1))).toThrow('too large');
    const many = Array.from({ length: 10_001 }, (_, i) => `[${Math.floor(i / 60)}:${String(i % 60).padStart(2, '0')}.00]あ`).join('\n');
    expect(() => parseLrc(many)).toThrow('too many lines');
  });
});
