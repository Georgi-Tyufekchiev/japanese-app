import { deflateSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { parseSubtitleText } from '../file';
import { NoSubtitleTracks, isMatroska, isMatroskaName, readMkvSubtitles, trackScore } from '../mkv';
import { SubtitleError } from '../types';
import { blockGroup, cluster, concat, memorySource, mkvFile, simpleBlock, track } from './mkvBuilder';

const VIDEO = track({ number: 1, type: 1, codec: 'V_MPEG4/ISO/AVC' });
const AUDIO = track({ number: 2, type: 2, codec: 'A_AAC', language: 'jpn' });
/** A video frame that must never be read. */
const frame = () => new Uint8Array(40_000).fill(7);

const ASS_HEADER = '[Script Info]\nScriptType: v4.00+\n\n[V4+ Styles]\nFormat: Name, Fontname\nStyle: Default,Arial\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text';

async function read(bytes: Uint8Array) {
  const source = memorySource(bytes);
  const result = await readMkvSubtitles(source);
  return { result: result!, source };
}

describe('subtitles inside an MKV (V9)', () => {
  it('reads a text track as an .srt, adds the cluster time, and never reads the video', async () => {
    const subs = track({ number: 3, type: 17, codec: 'S_TEXT/UTF8', language: 'jpn' });
    const file = mkvFile({
      tracks: [VIDEO, AUDIO, subs],
      clusters: [
        cluster(0, [simpleBlock(1, 0, frame()), blockGroup(3, 1000, '今日は天気がいいですね。', 2500), simpleBlock(1, 20, frame())]),
        cluster(5000, [simpleBlock(1, 0, frame()), blockGroup(3, 250, 'はい、そうです。\n\nそれでは。', 1500), simpleBlock(1, 40, frame())]),
      ],
    });
    const { result, source } = await read(file);
    expect(result.track.number).toBe(3);
    expect(parseSubtitleText(result.text)).toEqual([
      { startMs: 1000, endMs: 3500, text: '今日は天気がいいですね。' },
      { startMs: 5250, endMs: 6750, text: 'はい、そうです。\nそれでは。' },
    ]);
    expect(source.bytesRead).toBeLessThan(file.length / 4);
  });

  it('reads an ASS track: the header from the codec private, the lines from the blocks (commas in the text kept)', async () => {
    const subs = track({ number: 2, type: 17, codec: 'S_TEXT/ASS', language: 'jpn', private: ASS_HEADER });
    const file = mkvFile({
      tracks: [VIDEO, subs],
      clusters: [
        cluster(0, [
          blockGroup(2, 1500, '0,0,Default,,0,0,0,,こんにちは、世界。\\Nお元気ですか', 2000),
          blockGroup(2, 4000, '1,0,Default,,0,0,0,,{\\an8}はい、元気です。', 1000),
        ]),
      ],
    });
    const { result } = await read(file);
    expect(result.text).toContain('Style: Default,Arial');
    expect(parseSubtitleText(result.text)).toEqual([
      { startMs: 1500, endMs: 3500, text: 'こんにちは、世界。\nお元気ですか' },
      { startMs: 4000, endMs: 5000, text: 'はい、元気です。' },
    ]);
  });

  it('uses the track times in the file’s timecode scale, and a line without a length lasts until the next', async () => {
    const subs = track({ number: 2, type: 17, codec: 'S_TEXT/UTF8', language: 'ja' });
    // Scale 100 000 ns: 10 ticks are 1 ms.
    const file = mkvFile({
      tracks: [subs],
      timecodeScale: 100_000,
      clusters: [cluster(10_000, [simpleBlock(2, 0, 'ひとつめ'), simpleBlock(2, 20_000, 'ふたつめ')])],
    });
    const cues = parseSubtitleText((await read(file)).result.text);
    expect(cues.map((c) => [c.startMs, c.endMs, c.text])).toEqual([
      [1000, 3000, 'ひとつめ'],
      [3000, 8000, 'ふたつめ'],
    ]);
  });

  it('undoes zlib compression and header stripping of a track’s blocks', async () => {
    const zlibbed = track({ number: 2, type: 17, codec: 'S_TEXT/UTF8', language: 'jpn', encoding: 'zlib' });
    const file = mkvFile({
      tracks: [zlibbed],
      clusters: [cluster(0, [blockGroup(2, 100, deflateSync(Buffer.from('圧縮された字幕です。')), 1000)])],
    });
    expect(parseSubtitleText((await read(file)).result.text)[0].text).toBe('圧縮された字幕です。');

    const prefix = [...new TextEncoder().encode('0,0,Default,,0,0,0,,')];
    const stripped = track({ number: 2, type: 17, codec: 'S_TEXT/ASS', language: 'jpn', private: ASS_HEADER, encoding: { strip: prefix } });
    const file2 = mkvFile({ tracks: [stripped], clusters: [cluster(0, [blockGroup(2, 100, '省略された頭です。', 1000)])] });
    expect(parseSubtitleText((await read(file2)).result.text)[0].text).toBe('省略された頭です。');
  });

  it('picks the Japanese track over English, the full one over signs, and a default over a forced one', async () => {
    const english = track({ number: 2, type: 17, codec: 'S_TEXT/UTF8', language: 'eng', name: 'English' });
    const signs = track({ number: 3, type: 17, codec: 'S_TEXT/UTF8', language: 'jpn', name: 'Signs & Songs', forced: true });
    const full = track({ number: 4, type: 17, codec: 'S_TEXT/UTF8', language: 'jpn', name: '日本語' });
    const file = mkvFile({
      tracks: [VIDEO, english, signs, full],
      clusters: [
        cluster(0, [
          blockGroup(2, 0, 'Hello there.', 1000),
          blockGroup(3, 0, '看板', 1000),
          blockGroup(4, 0, 'こんにちは。', 1000),
          blockGroup(4, 1000, 'さようなら。', 1000),
        ]),
      ],
    });
    const { result } = await read(file);
    expect(result.track.number).toBe(4);
    expect(result.tracks.map((t) => t.number)).toEqual([2, 3, 4]);
  });

  it('takes an unlabelled track only when it holds Japanese', async () => {
    const unlabelled = track({ number: 2, type: 17, codec: 'S_TEXT/UTF8' });
    const english = mkvFile({ tracks: [unlabelled], clusters: [cluster(0, [blockGroup(2, 0, 'Only English.', 1000)])] });
    await expect(readMkvSubtitles(memorySource(english))).rejects.toThrow('no Japanese subtitles');
    const japanese = mkvFile({ tracks: [unlabelled], clusters: [cluster(0, [blockGroup(2, 0, 'ラベルのない字幕。', 1000)])] });
    expect((await read(japanese)).result.track.number).toBe(2);
  });

  it('says what the file has when there is nothing to read, without walking the video', async () => {
    const files = [
      [mkvFile({ tracks: [VIDEO, AUDIO], clusters: [cluster(0, [simpleBlock(1, 0, frame())])] }), 'no subtitle tracks'],
      [
        mkvFile({
          tracks: [VIDEO, track({ number: 3, type: 17, codec: 'S_HDMV/PGS', language: 'jpn' })],
          clusters: [cluster(0, [simpleBlock(1, 0, frame()), simpleBlock(3, 0, new Uint8Array(100))])],
        }),
        'pictures (HDMV/PGS)',
      ],
      [
        mkvFile({
          tracks: [VIDEO, track({ number: 3, type: 17, codec: 'S_TEXT/UTF8', language: 'eng', name: 'English' })],
          clusters: [cluster(0, [blockGroup(3, 0, 'Hello.', 1000)])],
        }),
        'it has: English',
      ],
    ] as const;
    for (const [file, message] of files) {
      const error = await readMkvSubtitles(memorySource(file)).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(SubtitleError);
      expect((error as Error).message).toContain(message);
    }
    const none = memorySource(files[0][0]);
    await readMkvSubtitles(none).catch(() => undefined);
    expect(none.bytesRead).toBeLessThan(8192);
  });

  it('reads a live recording’s Segment and clusters of unknown size', async () => {
    const subs = track({ number: 2, type: 17, codec: 'S_TEXT/UTF8', language: 'jpn' });
    const file = mkvFile({
      tracks: [VIDEO, subs],
      unknownSegment: true,
      clusters: [
        cluster(0, [simpleBlock(1, 0, frame()), blockGroup(2, 500, '最初の行。', 1000)], true),
        cluster(4000, [blockGroup(2, 100, '次の行。', 1000), simpleBlock(1, 30, frame())], true),
      ],
    });
    expect(parseSubtitleText((await read(file)).result.text).map((c) => [c.startMs, c.text])).toEqual([
      [500, '最初の行。'],
      [4100, '次の行。'],
    ]);
  });

  it('reads as far as a truncated file goes', async () => {
    const subs = track({ number: 2, type: 17, codec: 'S_TEXT/UTF8', language: 'jpn' });
    const file = mkvFile({
      tracks: [VIDEO, subs],
      clusters: [cluster(0, [blockGroup(2, 100, '残った行。', 1000)]), cluster(5000, [simpleBlock(1, 0, frame()), blockGroup(2, 0, '消えた行。', 1000)])],
    });
    const cut = file.slice(0, file.length - 20_000);
    expect(parseSubtitleText((await read(cut)).result.text).map((c) => c.text)).toEqual(['残った行。']);
  });

  it('reads a file cut inside an element header as far as it goes', async () => {
    const subs = track({ number: 2, type: 17, codec: 'S_TEXT/UTF8', language: 'jpn' });
    const file = mkvFile({ tracks: [subs], clusters: [cluster(0, [blockGroup(2, 100, '残った行。', 1000)]), cluster(5000, [blockGroup(2, 0, '消えた行。', 1000)])] });
    // The second cluster's id is 1F 43 B6 75: keep three of its four bytes.
    let at = -1;
    for (let i = file.length - 1; i > 3; i--) if (file[i] === 0x75 && file[i - 1] === 0xb6 && file[i - 2] === 0x43 && file[i - 3] === 0x1f) { at = i - 3; break; }
    expect(at).toBeGreaterThan(0);
    const cut = file.slice(0, at + 3);
    expect(parseSubtitleText((await read(cut)).result.text).map((c) => c.text)).toEqual(['残った行。']);
  });

  it('says nothing is there with its own error when a file has no subtitle track at all', async () => {
    const file = mkvFile({ tracks: [VIDEO, AUDIO], clusters: [cluster(0, [simpleBlock(1, 0, frame())])] });
    await expect(readMkvSubtitles(memorySource(file))).rejects.toBeInstanceOf(NoSubtitleTracks);
  });

  it('refuses what is not Matroska, and gives up when told to', async () => {
    await expect(readMkvSubtitles(memorySource(concat([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70])))).rejects.toThrow('not a Matroska');
    const subs = track({ number: 2, type: 17, codec: 'S_TEXT/UTF8', language: 'jpn' });
    const file = mkvFile({ tracks: [subs], clusters: [cluster(0, [blockGroup(2, 0, '行。', 1000)])] });
    expect(await readMkvSubtitles(memorySource(file), () => true)).toBeNull();
  });

  it('recognises Matroska by its header and by the file name', () => {
    expect(isMatroska(Uint8Array.from([0x1a, 0x45, 0xdf, 0xa3, 1]))).toBe(true);
    expect(isMatroska(Uint8Array.from([0, 0, 0, 24]))).toBe(false);
    expect(isMatroskaName('Show - 03.MKV')).toBe(true);
    expect(isMatroskaName('Show - 03.mp4')).toBe(false);
  });

  it('scores a track by its labels', () => {
    const t = (language: string, name = '', isDefault = true, isForced = false) => trackScore({ language, name, isDefault, isForced });
    expect(t('jpn')).toBeGreaterThan(t('jpn', '', true, true));
    expect(t('jpn')).toBeGreaterThan(t('jpn', 'Signs & Songs'));
    expect(t('jpn')).toBeGreaterThan(t('und'));
    expect(t('eng')).toBe(-1);
    expect(t('eng', '日本語')).toBeGreaterThan(0);
    expect(t('ja-JP')).toBeGreaterThan(t('und'));
  });
});
