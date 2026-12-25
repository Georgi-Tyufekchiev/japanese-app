import { describe, expect, it } from 'vitest';

import { songLinesFromLrc } from '@/utils/songLines';

import { parseLrc } from '../../../lyrics/lrc';

/**
 * An occurrence index is the Reader's: the raw place in `parseLrc`'s lines. The phone cleans and renumbers the same
 * lines (`songLinesFromLrc`), so its `SongLine.i` is not one. Pinned here for the import of a later batch.
 */
const LRC = [
  '[offset:500]',
  '[00:00.00]作詞: 山田太郎',
  '[00:01.00]♪',
  '[00:02.00][00:08.00]空へ歌うよ',
  '[00:03.00]',
  '[00:04.00]',
  '[00:05.00][ジ/ミ] 君の声',
  '[00:06.00]La la la',
].join('\r\n');

const RAW = ['作詞: 山田太郎', '♪', '空へ歌うよ', '[ジ/ミ] 君の声', 'La la la', '空へ歌うよ'];

describe('one LRC, read by the Reader and by the phone', () => {
  it('gives the same text sequence with or without the offset tag', () => {
    expect(parseLrc(LRC).lines.map((l) => l.text)).toEqual(RAW);
    expect(parseLrc(LRC, 10_000, { ignoreOffset: true }).lines.map((l) => l.text)).toEqual(RAW);
  });

  it('differs on the phone: no row without letters, no singer tag, its own numbers', () => {
    expect(songLinesFromLrc(LRC).map((l) => [l.i, l.text, l.jp])).toEqual([
      [0, '作詞: 山田太郎', false],
      [1, '空へ歌うよ', true],
      [2, '君の声', true],
      [3, 'La la la', false],
      [4, '空へ歌うよ', true],
    ]);
  });
});
