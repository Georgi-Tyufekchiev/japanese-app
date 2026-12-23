import { lineTime, savedLineClip, savedLineKey, savedLineSource, savedLineUrl } from '../savedLines';

describe('saved lines', () => {
  const line = { sourceKind: 'youtube', sourceRef: 'IxcAKhB3_HI', startMs: 62_500, wordId: 1234500, text: '昨日は映画を見た。' } as const;

  it('keys a line by its video, moment, word and text, the same everywhere', () => {
    expect(savedLineKey(line)).toBe(savedLineKey({ ...line }));
    expect(savedLineKey(line)).toMatch(/^youtube:IxcAKhB3_HI:62500:1234500:[0-9a-f]{8}$/);
    expect(savedLineKey({ ...line, wordId: null })).not.toBe(savedLineKey(line));
    expect(savedLineKey({ ...line, text: '今日は映画を見た。' })).not.toBe(savedLineKey(line));
  });

  it('links to the video at that second, where a link can say it', () => {
    expect(savedLineUrl(line)).toBe('https://www.youtube.com/watch?v=IxcAKhB3_HI&t=62s');
    expect(savedLineUrl({ sourceKind: 'netflix', sourceRef: '81234567', startMs: 5000 })).toBe('https://www.netflix.com/watch/81234567?t=5');
    expect(savedLineUrl({ sourceKind: 'youtube', sourceRef: 'javascript:alert(1)', startMs: 0 })).toBeNull();
    expect(savedLineUrl({ sourceKind: 'file', sourceRef: 'ep1.mkv', startMs: 0 })).toBeNull();
    // An Apple Music song links to its page (no time, no storefront: Apple sends the listener to their own).
    expect(savedLineUrl({ sourceKind: 'song', sourceRef: '1490256995', startMs: 62000 })).toBe('https://music.apple.com/song/1490256995');
    expect(savedLineUrl({ sourceKind: 'song', sourceRef: '../evil', startMs: 0 })).toBeNull();
    expect(savedLineUrl({ sourceKind: 'song', sourceRef: 'lrclib:12', startMs: 0 })).toBeNull();
  });

  it('says where it is from', () => {
    expect(lineTime(62_500)).toBe('1:02');
    expect(lineTime(3_723_000)).toBe('1:02:03');
    expect(savedLineSource({ sourceKind: 'youtube', sourceTitle: 'Enjoy Japanese', startMs: 62_500 })).toBe('Enjoy Japanese · YouTube · 1:02');
  });

  it('shows no time and links an http(s) address for web pages and texts', () => {
    const web = { sourceKind: 'web', sourceRef: 'https://example.com/a?b=1', sourceTitle: 'Blog', startMs: 0 } as const;
    expect(savedLineSource(web)).toBe('Blog · Web page');
    expect(savedLineUrl(web)).toBe('https://example.com/a?b=1');
    expect(savedLineSource({ ...web, sourceKind: 'text', sourceTitle: 'From a photo', startMs: null })).toBe('From a photo · Text');
    expect(savedLineUrl({ ...web, sourceKind: 'text' })).toBe('https://example.com/a?b=1');
    expect(savedLineUrl({ ...web, sourceRef: 'javascript:alert(1)' })).toBeNull();
    expect(savedLineUrl({ ...web, sourceRef: 'notes.txt' })).toBeNull();
    expect(savedLineSource({ sourceKind: 'youtube', sourceTitle: 'T', startMs: 0 })).toBe('T · YouTube · 0:00');
  });
});

describe('the part of the video a line is in', () => {
  const line = { sourceKind: 'youtube' as const, sourceRef: 'dQw4w9WgXcQ', startMs: 60_000, endMs: 64_000 };
  it('a YouTube line with its times; a long one is cut', () => {
    expect(savedLineClip(line)).toEqual({ videoId: 'dQw4w9WgXcQ', startMs: 60_000, endMs: 64_000 });
    expect(savedLineClip({ ...line, endMs: 200_000 })?.endMs).toBe(75_000);
  });
  it('no clip without a video, or without times (lyrics with no timing are kept as 0 to 0)', () => {
    expect(savedLineClip({ ...line, sourceKind: 'song', sourceRef: 'lrclib:1' })).toBeNull();
    expect(savedLineClip({ ...line, startMs: 0, endMs: 0 })).toBeNull();
    expect(savedLineClip({ ...line, endMs: null })).toBeNull();
  });
});
