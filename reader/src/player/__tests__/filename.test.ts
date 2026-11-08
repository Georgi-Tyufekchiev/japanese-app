import { describe, expect, it } from 'vitest';

import { describeFile, isVideoName, neighbour, siblingSubtitle, videosIn } from '../filename';

describe('describeFile', () => {
  it.each([
    ['[SubsPlease] Sousou no Frieren - 03 (1080p) [ABCD1234].mkv', 'Sousou no Frieren', null, 3],
    ['[Group] Show Name - 12v2 [BD 1080p x265].mkv', 'Show Name', null, 12],
    ['Frieren.S01E03.1080p.WEB-DL.mkv', 'Frieren', 1, 3],
    ['Show Name S2E10.mp4', 'Show Name', 2, 10],
    ['葬送のフリーレン 第3話.mp4', '葬送のフリーレン', null, 3],
    ['葬送のフリーレン　第３話　旅立ち.mp4', '葬送のフリーレン', null, 3],
    ['Some_Show_Episode_05.mp4', 'Some Show', null, 5],
    ['Some_Show_07.webm', 'Some Show', null, 7],
    ['Movie Title (2019).mkv', 'Movie Title (2019)', null, null],
    ['Movie.Title.2019.1080p.BluRay.x264.mkv', 'Movie Title 2019', null, null],
  ])('%s', (file, show, season, episode) => {
    expect(describeFile(file)).toMatchObject({ show, season, episode });
  });

  it('titles an episode with its number and a film with its name', () => {
    expect(describeFile('[G] Show - 03.mkv').title).toBe('Show · 3');
    expect(describeFile('Show S2E10.mp4').title).toBe('Show · S2 10');
    expect(describeFile('Movie Title (2019).mkv').title).toBe('Movie Title (2019)');
  });

  it('has no show when the name is only an episode number', () => {
    expect(describeFile('第3話.mp4')).toMatchObject({ show: null, episode: 3, title: '第3話 · 3' });
  });
});

describe('the files of a folder', () => {
  const files = ['Show - 10.mkv', 'Show - 2.mkv', 'Show - 1.mkv', 'Show - 1.ass', 'Show - 1.srt', 'notes.txt', 'Other - 1.mkv'];

  it('puts the videos in watching order, episode 2 before 10', () => {
    expect(videosIn(files)).toEqual(['Other - 1.mkv', 'Show - 1.mkv', 'Show - 2.mkv', 'Show - 10.mkv']);
    expect(isVideoName('a.MKV') && isVideoName('b.mp4') && !isVideoName('c.srt')).toBe(true);
  });

  it('walks the current show only', () => {
    expect(neighbour(files, 'Show - 1.mkv', 1)).toBe('Show - 2.mkv');
    expect(neighbour(files, 'Show - 2.mkv', 1)).toBe('Show - 10.mkv');
    expect(neighbour(files, 'Show - 10.mkv', 1)).toBeNull();
    expect(neighbour(files, 'Show - 1.mkv', -1)).toBeNull();
    expect(neighbour(files, 'Show - 10.mkv', -1)).toBe('Show - 2.mkv');
    expect(neighbour(files, 'gone.mkv', 1)).toBeNull();
  });

  it('finds the subtitle file beside a video: same name, Japanese tag first, ASS over SRT', () => {
    expect(siblingSubtitle(files, 'Show - 1.mkv')).toBe('Show - 1.ass');
    expect(siblingSubtitle(['A.mkv', 'A.en.srt', 'A.ja.srt', 'A.ass'], 'A.mkv')).toBe('A.ja.srt');
    expect(siblingSubtitle(['A.mkv', 'A.en.srt'], 'A.mkv')).toBe('A.en.srt');
    expect(siblingSubtitle(['A.mkv', 'AB.srt'], 'A.mkv')).toBeNull();
    expect(siblingSubtitle(['a.MKV', 'A.SRT'], 'a.MKV')).toBe('A.SRT');
  });
});
