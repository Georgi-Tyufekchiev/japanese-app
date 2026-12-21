import { parseSongList, pickBestMatch, type MatchCandidate } from '../songList';

const VIDEO = 'dQw4w9WgXcQ';
const cand = (over: Partial<MatchCandidate> & { id?: number }): MatchCandidate & { id: number } => ({
  id: 1,
  title: 'Fanfare',
  artist: 'TWICE',
  album: '',
  hasSynced: true,
  instrumental: false,
  ...over,
});

describe('parseSongList', () => {
  it('reads "Artist - Title" and a bare title, which takes the artist above it, else TWICE', () => {
    expect(parseSongList('Fanfare\nBTS - Dynamite\nButter')).toEqual([
      { artist: 'TWICE', title: 'Fanfare', videoId: null },
      { artist: 'BTS', title: 'Dynamite', videoId: null },
      { artist: 'BTS', title: 'Butter', videoId: null },
    ]);
  });

  it('takes a YouTube link after a title, and a link on its own line for the line above', () => {
    const list = parseSongList(`TWICE - Fanfare https://youtu.be/${VIDEO}?si=x\nCandy Pop\nhttps://www.youtube.com/watch?v=${VIDEO}\nMore & More`);
    expect(list.map((e) => [e.title, e.videoId])).toEqual([
      ['Fanfare', VIDEO],
      ['Candy Pop', VIDEO],
      ['More & More', null],
    ]);
  });

  it('drops numbering, bullets, blank lines and Windows line ends; an en dash splits too', () => {
    const list = parseSongList('1. TWICE – Fanfare\r\n\r\n- Candy Pop,\r\n  3) Breakthrough  ');
    expect(list.map((e) => [e.artist, e.title])).toEqual([
      ['TWICE', 'Fanfare'],
      ['TWICE', 'Candy Pop'],
      ['TWICE', 'Breakthrough'],
    ]);
  });

  it('keeps a hyphen inside a word (no spaces around it) as part of the title', () => {
    expect(parseSongList('Bell-bottom')).toEqual([{ artist: 'TWICE', title: 'Bell-bottom', videoId: null }]);
  });

  it('an empty text is an empty list', () => {
    expect(parseSongList('  \n ')).toEqual([]);
  });
});

describe('pickBestMatch', () => {
  const entry = { artist: 'TWICE', title: 'Fanfare', videoId: null };

  it('prefers a synced result over an unsynced one', () => {
    expect(pickBestMatch([cand({ id: 1, hasSynced: false }), cand({ id: 2 })], entry)?.id).toBe(2);
  });

  it('prefers the Japanese version among synced results', () => {
    expect(pickBestMatch([cand({ id: 1, album: 'Korean album' }), cand({ id: 2, title: 'Fanfare (Japanese ver.)' }), cand({ id: 3, album: '#TWICE' })], entry)?.id).toBe(2);
  });

  it('prefers the same artist, and ignores instrumentals and other titles', () => {
    expect(pickBestMatch([cand({ id: 1, artist: 'Someone else' }), cand({ id: 2 })], entry)?.id).toBe(2);
    expect(pickBestMatch([cand({ id: 1, instrumental: true }), cand({ id: 2, title: 'Something else' })], entry)).toBeNull();
  });

  it('matches without caring for case, spaces or punctuation', () => {
    expect(pickBestMatch([cand({ id: 7, title: 'Candy  Pop!' })], { ...entry, title: 'candy pop' })?.id).toBe(7);
  });

  it('breaks ties with LRCLIB order', () => {
    expect(pickBestMatch([cand({ id: 5 }), cand({ id: 6 })], entry)?.id).toBe(5);
  });
});
