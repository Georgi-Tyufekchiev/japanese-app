import { cleanArtistName, correctedNames, itemsFromAlbums, newTrackCount, readStarter, starterNames, trackState, type StarterList } from '../songStarter';

const track = (n: number, title: string, lrclibId: number | null, extra: Record<string, unknown> = {}) => ({
  n,
  artist: 'TWICE',
  title,
  lrclibId,
  synced: lrclibId !== null,
  durationSec: 200,
  videoId: null,
  videoKind: null,
  ltEnglish: 0,
  cclPostId: null,
  alsoOn: [],
  note: '',
  ...extra,
});

const JSON_LIST = {
  version: 1,
  albums: [
    { title: 'Invented One', year: 2021, tracks: [track(1, 'Alpha', 101, { videoId: 'aaaaaaaaaaa' }), track(2, 'Beta', null)] },
    { title: 'Invented Two', year: 2022, tracks: [track(1, 'Alpha (reprise)', 101), track(2, 'Delta', 201)] },
  ],
};

describe('readStarter', () => {
  it('reads albums and tracks', () => {
    const list = readStarter(JSON_LIST);
    expect(list.albums.map((a) => [a.title, a.year, a.tracks.length])).toEqual([
      ['Invented One', 2021, 2],
      ['Invented Two', 2022, 2],
    ]);
    expect(list.albums[0].tracks[0]).toMatchObject({ title: 'Alpha', lrclibId: 101, videoId: 'aaaaaaaaaaa', synced: true });
    expect(list.albums[0].tracks[1]).toMatchObject({ lrclibId: null, synced: false });
  });

  it('keeps what is usable of a damaged file and gives an empty list for nonsense', () => {
    expect(readStarter(null).albums).toEqual([]);
    expect(readStarter({ albums: 'x' }).albums).toEqual([]);
    const list = readStarter({ albums: [{ title: 'A', tracks: [{ title: '' }, 5, { title: 'Ok', lrclibId: 0 }] }, { tracks: [] }, { title: 'No tracks', tracks: [] }] });
    expect(list.albums).toHaveLength(1);
    expect(list.albums[0].tracks).toEqual([expect.objectContaining({ title: 'Ok', lrclibId: null, n: 3 })]);
  });

  it('an empty albums list is valid', () => {
    expect(readStarter({ version: 1, albums: [] })).toEqual({ version: 1, albums: [] });
  });
});

describe('what is left to add', () => {
  const list: StarterList = readStarter(JSON_LIST);

  it('a track is new, added (by its LRCLIB id) or without lyrics', () => {
    const [alpha, beta] = list.albums[0].tracks;
    expect(trackState(alpha, new Set())).toBe('new');
    expect(trackState(alpha, new Set([101]))).toBe('added');
    expect(trackState(beta, new Set())).toBe('no-lyrics');
  });

  it('counts a song on two albums once', () => {
    expect(newTrackCount(list, new Set())).toBe(2); // Alpha (101) and Delta (201)
    expect(newTrackCount(list, new Set([101]))).toBe(1);
    expect(newTrackCount(list, new Set([101, 201]))).toBe(0);
  });

  it('gives the items of the ticked albums only, once each, with the video', () => {
    expect(itemsFromAlbums(list.albums, new Set(['Invented One', 'Invented Two']), new Set())).toEqual([
      { lrclibId: 101, artist: 'TWICE', title: 'Alpha', videoId: 'aaaaaaaaaaa' },
      { lrclibId: 201, artist: 'TWICE', title: 'Delta', videoId: null },
    ]);
    expect(itemsFromAlbums(list.albums, new Set(['Invented Two']), new Set([201])).map((i) => i.title)).toEqual(['Alpha (reprise)']);
    expect(itemsFromAlbums(list.albums, new Set(), new Set())).toEqual([]);
  });
});

describe('names from the starter list', () => {
  it('drops LRCLIB\'s trailing number from an artist', () => {
    expect(cleanArtistName('Twice (25)')).toBe('Twice');
    expect(cleanArtistName(' Artist  (7) ')).toBe('Artist');
    expect(cleanArtistName('Band (Live)')).toBe('Band (Live)');
    expect(cleanArtistName('(25)')).toBe('');
    expect(cleanArtistName('TWICE')).toBe('TWICE');
  });

  it('maps LRCLIB ids to the list\'s artist and title, the first entry of an id winning', () => {
    const list = readStarter({
      albums: [
        { title: 'One', tracks: [track(1, 'Alpha', 101), track(2, 'No lyrics', null)] },
        { title: 'Two', tracks: [track(1, 'Alpha again', 101, { artist: 'Other' })] },
      ],
    });
    const names = starterNames(list);
    expect(names.size).toBe(1);
    expect(names.get(101)).toEqual({ artist: 'TWICE', title: 'Alpha' });
  });

  it('corrects a stored song: the list\'s names first, else the artist without its number, else nothing', () => {
    expect(correctedNames({ artist: 'Twice (25)', title: 'alpha' }, { artist: 'TWICE', title: 'Alpha' })).toEqual({ artist: 'TWICE', title: 'Alpha' });
    expect(correctedNames({ artist: 'Twice (25)', title: 'Alpha' }, undefined)).toEqual({ artist: 'Twice', title: 'Alpha' });
    expect(correctedNames({ artist: 'TWICE', title: 'Alpha' }, { artist: 'TWICE', title: 'Alpha' })).toBeNull();
    expect(correctedNames({ artist: 'Someone', title: 'Song' }, undefined)).toBeNull();
    // a list entry with an empty artist leaves the stored one (without its number)
    expect(correctedNames({ artist: 'Twice (25)', title: 'Alpha' }, { artist: '', title: 'Alpha' })).toEqual({ artist: 'Twice', title: 'Alpha' });
  });
});
