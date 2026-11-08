import { describe, expect, it } from 'vitest';

import { parseAss } from '../ass';
import { decodeSubtitleBytes } from '../decode';
import { FILE_TEXT_MAX, clampOffset, episodeKey, memoryKeys, offsetToStartAt, readFileMemory, showKey } from '../fileMemory';
import { isSubtitleName, parseSubtitleBytes, parseSubtitleText, sniffFormat } from '../file';
import { parseSrt } from '../srt';
import { cueIndexAt, shiftCues } from '../timing';
import { MAX_CUES, SubtitleError } from '../types';
import { parseVtt } from '../vtt';

// Hand-written in each format's shape (no real subtitles in the repo: pc-reader.md 15).
const SRT = `1\r\n00:00:01,000 --> 00:00:03,500\r\nおはようございます。\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,250\r\n<i>今日は</i>\r\n{\\an8}いい天気ですね。\r\n\r\n3\r\n00:01:00,5 --> 01:00:00,000\r\nA &amp; B\r\n\r\nnot a cue\r\n`;

const VTT = `WEBVTT - 日本語\n\nNOTE this is a note\n\nSTYLE\n::cue { color: red }\n\nintro\n00:01.000 --> 00:03.500 line:90%\n<v 太郎>おはよう</v>\n\n00:00:04.000 --> 00:00:06.000\n<c.yellow>今日は</c><00:00:05.000><c>いい天気</c>\n`;

const ASS = `[Script Info]\nTitle: x\n\n[V4+ Styles]\nFormat: Name, Fontname\nStyle: Default,Arial\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:03.50,Default,,0,0,0,,おはよう、{\\i1}みんな{\\i0}\\Nげんき？\nDialogue: 0,0:00:01.00,0:00:03.50,Default,,0,0,0,,おはよう、{\\i1}みんな{\\i0}\\Nげんき？\nDialogue: 1,0:00:04.00,0:00:05.00,Sign,,0,0,0,,{\\pos(10,10)}Tokyo Station\nDialogue: 1,0:00:04.00,0:00:05.00,Sign,,0,0,0,,{\\p1}m 0 0 l 100 0 100 100{\\p0}駅\nComment: 0,0:00:06.00,0:00:07.00,Default,,0,0,0,,これはコメント\nDialogue: 0,0:00:08.00,0:00:10.00,Karaoke,,0,0,0,,{\\k20}さ{\\k30}く{\\k20}ら\nDialogue: 0,0:00:11.00,0:00:12.00,Default,,0,0,0,,はい\\hそう、です\n`;

const utf16 = (text: string, littleEndian: boolean, bom: boolean) => {
  const units = [...(bom ? '﻿' : ''), ...text].flatMap((ch) => {
    const code = ch.codePointAt(0)!;
    const pair = code > 0xffff ? [0xd800 + ((code - 0x10000) >> 10), 0xdc00 + ((code - 0x10000) & 0x3ff)] : [code];
    return pair;
  });
  const bytes = new Uint8Array(units.length * 2);
  units.forEach((u, i) => {
    bytes[i * 2 + (littleEndian ? 0 : 1)] = u & 0xff;
    bytes[i * 2 + (littleEndian ? 1 : 0)] = u >> 8;
  });
  return bytes;
};

describe('decodeSubtitleBytes', () => {
  const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
  const SJIS = new Uint8Array([...ascii('1\n00:00:01,000 --> 00:00:02,000\n'), 0x82, 0xb1, 0x82, 0xf1, 0x82, 0xc9, 0x82, 0xbf, 0x82, 0xcd, 0x0a]);
  const EUC = new Uint8Array([...ascii('1\n00:00:01,000 --> 00:00:02,000\n'), 0xa4, 0xb3, 0xa4, 0xf3, 0xa4, 0xcb, 0xa4, 0xc1, 0xa4, 0xcf, 0x0a]);

  it('reads UTF-8 with and without a byte-order mark', () => {
    const plain = new TextEncoder().encode('こんにちは');
    expect(decodeSubtitleBytes(plain)).toBe('こんにちは');
    expect(decodeSubtitleBytes(new Uint8Array([0xef, 0xbb, 0xbf, ...plain]))).toBe('こんにちは');
  });

  it('reads UTF-16 of either order, with or without a byte-order mark', () => {
    const text = '1\n00:00:01,000 --> 00:00:02,000\nこんにちは\n';
    for (const little of [true, false]) {
      for (const bom of [true, false]) expect(decodeSubtitleBytes(utf16(text, little, bom))).toBe(text);
    }
  });

  it('reads Shift_JIS and EUC-JP files', () => {
    expect(decodeSubtitleBytes(SJIS)).toContain('こんにちは');
    expect(decodeSubtitleBytes(EUC)).toContain('こんにちは');
  });

  it('keeps a UTF-8 file with a stray byte as UTF-8, not Shift_JIS mojibake', () => {
    const lines = Array.from({ length: 30 }, (_, i) => `${i + 1}\n00:00:${String(i).padStart(2, '0')},000 --> 00:00:${String(i).padStart(2, '0')},900\n今日はいい天気ですね。\n\n`).join('');
    const bytes = new TextEncoder().encode(lines);
    const damaged = new Uint8Array(bytes.length + 1);
    damaged.set(bytes.slice(0, 120), 0);
    damaged[120] = 0x92;
    damaged.set(bytes.slice(120), 121);
    const text = decodeSubtitleBytes(damaged);
    expect(text.split('今日はいい天気ですね。').length - 1).toBeGreaterThanOrEqual(29);
  });

  it('refuses a file that is too large to be subtitles', () => {
    expect(() => decodeSubtitleBytes(new Uint8Array(8 * 1024 * 1024 + 1))).toThrow(SubtitleError);
  });

  it('turns the bytes of a Shift_JIS .srt into cues', () => {
    const bytes = new Uint8Array([...[...'1\n00:00:01,000 --> 00:00:02,000\n'].map((c) => c.charCodeAt(0)), 0x82, 0xb1, 0x82, 0xf1, 0x0a]);
    expect(parseSubtitleBytes(bytes)).toEqual([{ startMs: 1000, endMs: 2000, text: 'こん' }]);
  });
});

describe('parseSrt', () => {
  it('reads times, joins markup away, decodes entities and skips blocks without a timing line', () => {
    expect(parseSrt(SRT)).toEqual([
      { startMs: 1000, endMs: 3500, text: 'おはようございます。' },
      { startMs: 4000, endMs: 6250, text: '今日は\nいい天気ですね。' },
      { startMs: 60_500, endMs: 3_600_000, text: 'A & B' },
    ]);
  });

  it('sorts lines, fixes an end before its start and refuses too many lines', () => {
    const cues = parseSrt('1\n00:00:05,000 --> 00:00:01,000\nあ\n\n2\n00:00:02,000 --> 00:00:03,000\nい\n');
    expect(cues.map((c) => c.text)).toEqual(['い', 'あ']);
    expect(cues[1].endMs).toBe(5000);
    const many = Array.from({ length: MAX_CUES + 1 }, (_, i) => `${i}\n00:00:00,000 --> 00:00:01,000\n行${i}\n`).join('\n');
    expect(() => parseSrt(many)).toThrow(SubtitleError);
  });
});

describe('cue separation', () => {
  it('does not merge cues split by a line with spaces in it, or by no blank line at all', () => {
    const spaced = '1\n00:00:01,000 --> 00:00:02,000\nあ\n  \n2\n00:00:03,000 --> 00:00:04,000\nい\n';
    expect(parseSrt(spaced).map((c) => c.text)).toEqual(['あ', 'い']);
    const missing = '1\n00:00:01,000 --> 00:00:02,000\nあ\n2\n00:00:03,000 --> 00:00:04,000\nい\nう\n3\n00:00:05,000 --> 00:00:06,000\nえ';
    expect(parseSrt(missing).map((c) => c.text)).toEqual(['あ', 'い\nう', 'え']);
    const vtt = 'WEBVTT\n\n00:01.000 --> 00:02.000\nあ\n  \n00:03.000 --> 00:04.000\nい\n00:05.000 --> 00:06.000\nう\n';
    expect(parseVtt(vtt).map((c) => c.text)).toEqual(['あ', 'い', 'う']);
  });

  it('keeps a number that is part of a line', () => {
    expect(parseSrt('1\n00:00:01,000 --> 00:00:02,000\n3\n').map((c) => c.text)).toEqual(['3']);
    expect(parseSrt('1\n00:00:01,000 --> 00:00:02,000\n部屋は\n101\n\n').map((c) => c.text)).toEqual(['部屋は\n101']);
  });
});

describe('parseVtt', () => {
  it('skips the header, notes and styles, takes hours as optional and drops tags', () => {
    expect(parseVtt(VTT)).toEqual([
      { startMs: 1000, endMs: 3500, text: 'おはよう' },
      { startMs: 4000, endMs: 6000, text: '今日はいい天気' },
    ]);
  });
});

describe('parseAss', () => {
  it('reads dialogue by its columns, drops tags, signs, drawings and comments, and merges stacked copies', () => {
    expect(parseAss(ASS)).toEqual([
      { startMs: 1000, endMs: 3500, text: 'おはよう、みんな\nげんき？' },
      { startMs: 8000, endMs: 10_000, text: 'さくら' },
      { startMs: 11_000, endMs: 12_000, text: 'はい そう、です' },
    ]);
  });

  it('keeps commas in the text and works without a Format line', () => {
    const cues = parseAss('[Events]\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,あ,い,う\n');
    expect(cues).toEqual([{ startMs: 1000, endMs: 2000, text: 'あ,い,う' }]);
  });

  it('reads centiseconds as hundredths of a second', () => {
    const cues = parseAss('[Events]\nFormat: Start, End, Text\nDialogue: 0:00:01.5,0:00:02.05,あ\n');
    expect(cues[0]).toMatchObject({ startMs: 1500, endMs: 2050 });
  });
});

describe('parseSubtitleText', () => {
  it('finds the format from the content, whatever the file is called', () => {
    expect(sniffFormat(VTT)).toBe('vtt');
    expect(sniffFormat(ASS)).toBe('ass');
    expect(sniffFormat(SRT)).toBe('srt');
    expect(parseSubtitleText(VTT)).toHaveLength(2);
    expect(parseSubtitleText(`﻿${ASS}`)).toHaveLength(3);
  });

  it('says so when a file has no usable lines', () => {
    expect(() => parseSubtitleText('hello')).toThrow('No subtitle lines');
    expect(() => parseSubtitleText('[Events]\nDialogue: 0,0:00:01.00,0:00:02.00,Default,,0,0,0,,English only\n')).toThrow('No Japanese lines');
  });

  it('accepts the extensions the drop takes', () => {
    expect(['a.SRT', 'a.vtt', 'a.ass', 'a.ssa'].every(isSubtitleName)).toBe(true);
    expect(isSubtitleName('a.lrc') || isSubtitleName('a.mp4')).toBe(false);
  });
});

describe('timing correction', () => {
  const cues = [
    { startMs: 1000, endMs: 2000, text: 'あ' },
    { startMs: 3000, endMs: 4000, text: 'い' },
  ];

  it('shifts both ends, never before the start of the video, and leaves the input alone', () => {
    expect(shiftCues(cues, 500)).toEqual([
      { startMs: 1500, endMs: 2500, text: 'あ' },
      { startMs: 3500, endMs: 4500, text: 'い' },
    ]);
    expect(shiftCues(cues, -1500)[0]).toMatchObject({ startMs: 0, endMs: 500 });
    expect(cues[0].startMs).toBe(1000);
    expect(cueIndexAt(shiftCues(cues, 500), 2400)).toBe(0);
    expect(cueIndexAt(cues, 2400)).toBe(-1);
  });

  it('sets a file from the line the learner says starts now', () => {
    expect(offsetToStartAt(65_000, 60_000)).toBe(5000);
    expect(offsetToStartAt(0, 60_000)).toBe(-60_000);
    expect(clampOffset(1e9)).toBe(600_000);
  });
});

describe('file memory', () => {
  it('never trusts what storage returns', () => {
    expect(readFileMemory({ offsetMs: 1e9, hasText: 'yes' })).toEqual({});
    expect(readFileMemory({ offsetMs: 1500.4, hasText: true, name: 'a.srt', text: 'never kept in the list' })).toEqual({
      offsetMs: 1500,
      hasText: true,
      name: 'a.srt',
    });
    expect(readFileMemory(null)).toEqual({});
    expect(FILE_TEXT_MAX).toBeGreaterThan(400_000);
  });

  it('keys an episode by site and video, and a show only on sites that have series', () => {
    expect(memoryKeys({ site: 'netflix', show: 'Frieren', videoId: '81234' })).toEqual({
      episode: episodeKey('netflix', '81234'),
      show: showKey('netflix', 'Frieren'),
    });
    expect(memoryKeys({ site: 'youtube', show: 'Some channel', videoId: 'abc' }).show).toBeNull();
    expect(memoryKeys({ site: 'youtube', show: null, videoId: null })).toEqual({ episode: null, show: null });
  });
});
