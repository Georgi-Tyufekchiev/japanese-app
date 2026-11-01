import { describe, expect, it } from 'vitest';

import { readFromPage, BRIDGE } from '../bridge';
import { artistOfChannel, videoToSong, type VideoInfo } from '../song';

const info = (over: Partial<VideoInfo>): VideoInfo => ({ title: '', author: '', lengthSeconds: 261, category: 'Music', musicVideoType: '', ...over });

describe('videoToSong', () => {
  it('reads Artist「Song」 with the official-video noise removed', () => {
    expect(videoToSong(info({ title: 'YOASOBI「夜に駆ける」 Official Music Video', author: 'Ayase / YOASOBI' }))).toEqual({
      artist: 'YOASOBI',
      title: '夜に駆ける',
      durationMs: 261000,
    });
    expect(videoToSong(info({ title: 'Ado - 唱 (Official Music Video)', author: 'Ado' }))).toMatchObject({ artist: 'Ado', title: '唱' });
  });

  it('takes the song from a Topic channel as it is', () => {
    expect(videoToSong(info({ title: 'Lemon', author: '米津玄師 - Topic', musicVideoType: 'MUSIC_VIDEO_TYPE_ATV' }))).toMatchObject({
      artist: '米津玄師',
      title: 'Lemon',
    });
  });

  it('tells Artist - Song from Song - Artist by the channel, and offers both when it cannot', () => {
    expect(videoToSong(info({ title: 'Lemon - 米津玄師', author: '米津玄師' }))).toMatchObject({ artist: '米津玄師', title: 'Lemon' });
    expect(videoToSong(info({ title: 'A - B', author: 'Someone' }))).toMatchObject({
      artist: 'A',
      title: 'B',
      alternative: { artist: 'B', title: 'A' },
    });
  });

  it('uses the channel as the artist for a bare music title', () => {
    expect(videoToSong(info({ title: '【MV】群青', author: 'YOASOBI' }))).toMatchObject({ artist: 'YOASOBI', title: '群青' });
  });

  it('leaves ordinary videos alone', () => {
    expect(videoToSong(info({ title: '「呪術廻戦」感想 - 第1話', author: 'アニメ屋', category: 'Entertainment' }))).toBeNull();
    expect(videoToSong(info({ title: 'Part 1 - Intro', author: 'Teacher', category: 'Education' }))).toBeNull();
    expect(videoToSong(info({ title: '', author: 'x' }))).toBeNull();
  });
});

describe('artistOfChannel', () => {
  it('drops Topic, VEVO and Official', () => {
    expect(artistOfChannel('Ado - Topic')).toBe('Ado');
    expect(artistOfChannel('YOASOBIVEVO')).toBe('YOASOBI');
    expect(artistOfChannel('YOASOBI Official')).toBe('YOASOBI');
  });
});

describe('the video message', () => {
  const message = { bridge: BRIDGE, from: 'page', kind: 'video', videoId: 'abcdefghijk', title: 't', author: 'a', lengthSeconds: 200, category: 'Music', musicVideoType: '' };
  it('is accepted when well formed and refused otherwise', () => {
    expect(readFromPage(message)).not.toBeNull();
    expect(readFromPage({ ...message, lengthSeconds: -1 })).toBeNull();
    expect(readFromPage({ ...message, title: 'x'.repeat(301) })).toBeNull();
    expect(readFromPage({ ...message, author: 5 })).toBeNull();
  });
});
