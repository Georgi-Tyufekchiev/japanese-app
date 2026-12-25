import { isYouTubeId, parseYouTubeId, youTubeLinkIn } from '../youtubeId';

const ID = 'dQw4w9WgXcQ';

describe('parseYouTubeId', () => {
  it('reads the usual link shapes', () => {
    expect(parseYouTubeId(`https://www.youtube.com/watch?v=${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube.com/watch?feature=share&v=${ID}&t=42`)).toBe(ID);
    expect(parseYouTubeId(`https://m.youtube.com/watch?v=${ID}#t=1`)).toBe(ID);
    expect(parseYouTubeId(`https://youtu.be/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://youtu.be/${ID}?si=abc123`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube.com/shorts/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube.com/embed/${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube.com/live/${ID}?feature=share`)).toBe(ID);
    expect(parseYouTubeId(`https://music.youtube.com/watch?v=${ID}&list=RDAMVM${ID}`)).toBe(ID);
    expect(parseYouTubeId(`https://www.youtube-nocookie.com/embed/${ID}`)).toBe(ID);
  });

  it('takes a link without a scheme, with spaces round it, and a bare id', () => {
    expect(parseYouTubeId(`youtube.com/watch?v=${ID}`)).toBe(ID);
    expect(parseYouTubeId(`  youtu.be/${ID}  `)).toBe(ID);
    expect(parseYouTubeId(ID)).toBe(ID);
    expect(parseYouTubeId(`  ${ID}\n`)).toBe(ID);
  });

  it('is null for anything else', () => {
    expect(parseYouTubeId('')).toBeNull();
    expect(parseYouTubeId('   ')).toBeNull();
    expect(parseYouTubeId('hello')).toBeNull();
    expect(parseYouTubeId(null)).toBeNull();
    expect(parseYouTubeId(undefined)).toBeNull();
    expect(parseYouTubeId(42)).toBeNull();
    expect(parseYouTubeId('https://www.youtube.com/')).toBeNull();
    expect(parseYouTubeId('https://www.youtube.com/watch?v=short')).toBeNull();
    expect(parseYouTubeId(`https://www.youtube.com/watch?v=${ID}x`)).toBeNull();
    expect(parseYouTubeId(`https://example.com/watch?v=${ID}`)).toBeNull();
    expect(parseYouTubeId(`https://notyoutube.com/watch?v=${ID}`)).toBeNull();
    expect(parseYouTubeId(`https://vimeo.com/${ID}`)).toBeNull();
  });
});

describe('isYouTubeId', () => {
  it('accepts exactly 11 safe characters', () => {
    expect(isYouTubeId(ID)).toBe(true);
    expect(isYouTubeId('a_b-c_d-e_f')).toBe(true);
    expect(isYouTubeId(`${ID}x`)).toBe(false);
    expect(isYouTubeId('abc"def<ghi')).toBe(false);
    expect(isYouTubeId(null)).toBe(false);
  });
});

describe('youTubeLinkIn', () => {
  it('finds the link among other words, and none in a song name', () => {
    expect(youTubeLinkIn('Song https://youtu.be/dQw4w9WgXcQ?si=a now')).toBe('https://youtu.be/dQw4w9WgXcQ?si=a');
    expect(youTubeLinkIn('music.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('music.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(youTubeLinkIn('https://www.youtube.com/@someone')).toBe('https://www.youtube.com/@someone');
    // eleven letters are a song here, not a video id
    for (const name of ['Blackbirdss', 'YOASOBI 夜に駆ける', 'youtube song', '']) expect(youTubeLinkIn(name)).toBeNull();
  });
});
