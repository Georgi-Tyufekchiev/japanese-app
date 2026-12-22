import { groupSongs } from '../songGroups';
import { readStarter } from '../songStarter';

const track = (n: number, title: string, lrclibId: number | null, artist = 'TWICE', extra: Record<string, unknown> = {}) => ({ n, artist, title, lrclibId, ...extra });
const list = readStarter({
  albums: [
    { title: 'First Album', year: 2018, tracks: [track(1, 'Alpha', 101), track(2, 'Beta', 102, 'TWICE', { videoId: 'sssssssssss', videoKind: 'audio' })] },
    { title: 'Second Album', year: 2023, tracks: [track(1, 'Gamma', 201), track(2, 'Alpha', 101)] },
    { title: 'Trio Album', year: 2024, tracks: [track(1, 'Delta', 301, 'MISAMO')] },
  ],
});
const song = (lrclibId: number, artist: string, title: string, videoId: string | null = null) => ({ lrclibId, artist, title, videoId });
const songs = [
  song(201, 'TWICE', 'Gamma'),
  song(900, 'Yuki', 'Tokyo Night', 'yyyyyyyyyyy'),
  song(102, 'TWICE', 'Beta'),
  song(999, 'TWICE', 'TWICE - alpha'), // another LRCLIB entry of the song: found by its name
  song(901, 'TWICE', 'Loose One'),
  song(301, 'MISAMO', 'Delta'),
  song(902, '', 'Nameless'),
];
const shape = (query?: string) => groupSongs(songs, list, query).map((g) => [g.title, ...g.songs.map((s) => `${s.n ?? '-'} ${s.song.title}`)]);

describe('groupSongs', () => {
  it('artists by name, their albums newest first in album order, then what is on no album', () => {
    expect(shape()).toEqual([
      ['Trio Album', '1 Delta'],
      ['Second Album', '1 Gamma'],
      ['First Album', '1 TWICE - alpha', '2 Beta'],
      ['TWICE', '- Loose One'],
      ['Yuki', '- Tokyo Night'],
      ['Other songs', '- Nameless'],
    ]);
  });

  it('an album has its artist, year and cover; an artist\'s own group has the picture of its first song', () => {
    const groups = groupSongs(songs, list);
    expect(groups.find((g) => g.title === 'First Album')).toMatchObject({ artist: 'TWICE', year: 2018, coverId: 'sssssssssss' });
    expect(groups.find((g) => g.title === 'Yuki')).toMatchObject({ artist: null, year: null, coverId: 'yyyyyyyyyyy' });
  });

  it('a search looks in the title, the artist and the album, every word, in any width or case', () => {
    expect(shape('gam')).toEqual([['Second Album', '1 Gamma']]);
    expect(shape('misamo')).toEqual([['Trio Album', '1 Delta']]);
    expect(shape('ＦＩＲＳＴ beta')).toEqual([['First Album', '2 Beta']]);
    expect(shape('nothing')).toEqual([]);
  });

  it('works without LRCLIB ids', () => {
    expect(groupSongs([{ artist: 'TWICE', title: 'Beta', videoId: null }], list)[0]).toMatchObject({ title: 'First Album', songs: [{ n: 2 }] });
  });
});

describe('the starter list that ships', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const shipped = readStarter(require('../../assets/songs-starter.json'));
  const tracks = shipped.albums.flatMap((a) => a.tracks);

  it('has the three MISAMO albums, and one entry for a song that is on two albums', () => {
    const misamo = shipped.albums.filter((a) => a.tracks[0].artist === 'MISAMO');
    expect(misamo.map((a) => [a.title, a.tracks.length])).toEqual([
      ['Masterpiece', 7],
      ['HAUTE COUTURE', 10],
      ['PLAY', 12],
    ]);
    for (const title of ['Identity', 'Do not touch']) {
      const same = tracks.filter((t) => t.artist === 'MISAMO' && t.title === title);
      expect(same).toHaveLength(2);
      expect({ ...same[0], n: 0 }).toEqual({ ...same[1], n: 0 });
    }
  });

  it('numbers its tracks in order, and a video is as long as the lyrics\' recording', () => {
    for (const album of shipped.albums) expect(album.tracks.map((t) => t.n)).toEqual(album.tracks.map((_, i) => i + 1));
    for (const t of tracks.filter((x) => x.artist === 'MISAMO')) expect(Math.abs(t.videoDurationSec - t.durationSec)).toBeLessThanOrEqual(1);
  });
});
