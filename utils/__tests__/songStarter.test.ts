import { cleanArtistName, correctedNames, EMPTY_STARTER, itemsFromAlbums, knownPages, newTrackCount, readStarter, songArt, starterNames, timedLengthSec, trackState, videoChanges, type StarterList, timedByStarter } from '../songStarter';

const track = (n: number, title: string, lrclibId: number | null, extra: Record<string, unknown> = {}) => ({
  n,
  artist: 'TWICE',
  title,
  lrclibId,
  synced: lrclibId !== null,
  durationSec: 200,
  videoId: null,
  videoKind: null,
  ltPath: null,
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

describe('timedByStarter', () => {
  const list = readStarter({ albums: [{ title: 'A', tracks: [{ title: 'Timed', lrclibId: 7, synced: true, lineTimes: [1000, 65250, 70000] }, { title: 'Not', lrclibId: 8 }] }] });

  it('gives untimed lyrics the times of the list, line for line', () => {
    expect(timedByStarter(list, 7, 'うみ\n\n そら ')).toBe('[00:01.00]うみ\n[01:05.25]そら\n[01:10.00]');
  });

  it('leaves lyrics alone that it did not time', () => {
    expect(timedByStarter(list, 7, 'うみ')).toBeNull();
    expect(timedByStarter(list, 8, 'うみ\nそら')).toBeNull();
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

describe('songArt', () => {
  const list = readStarter({
    version: 1,
    albums: [
      {
        title: 'Invented Three',
        year: 2023,
        tracks: [
          track(1, 'Clip', 301, { videoId: 'mmmmmmmmmmm', videoKind: 'mv' }),
          track(2, 'Sound', 302, { videoId: 'sssssssssss', videoKind: 'audio' }),
          track(3, 'Silent', 303),
        ],
      },
      { title: 'Invented Four', year: 2024, tracks: [track(1, 'Alone', 401)] },
    ],
  });
  const song = (title: string, videoId: string | null = null) => ({ artist: 'TWICE', title, videoId });

  it('a real video plays full screen, also one the list does not know', () => {
    expect(songArt(list, song('Clip', 'mmmmmmmmmmm'))).toEqual({ coverId: null, still: false });
    expect(songArt(list, song('Other', 'ooooooooooo'))).toEqual({ coverId: null, still: false });
  });

  it('an audio upload shows its own cover', () => {
    expect(songArt(list, song('Sound', 'sssssssssss'))).toEqual({ coverId: 'sssssssssss', still: true });
  });

  it('a song without a video takes the cover of its album, or has none', () => {
    expect(songArt(list, song('silent'))).toEqual({ coverId: 'sssssssssss', still: true });
    expect(songArt(list, song('Alone'))).toEqual({ coverId: null, still: true });
    expect(songArt(list, song('Unknown'))).toEqual({ coverId: null, still: true });
  });
});

describe('knownPages', () => {
  const list = readStarter({
    version: 1,
    albums: [{ title: 'Invented', year: 2024, tracks: [track(1, 'Alpha', 101, { ltPath: '/en/twice-alpha-lyrics', cclPostId: 7 }), track(2, 'Beta', 102, { ltPath: 'https://elsewhere.test/x' })] }],
  });

  it('finds the pages by the LRCLIB id, else by artist and title', () => {
    const pages = { ltPath: '/en/twice-alpha-lyrics', cclPostId: 7 };
    expect(knownPages(list, { lrclibId: 101, artist: 'x', title: 'y' })).toEqual(pages);
    expect(knownPages(list, { lrclibId: 999, artist: 'Twice (25)', title: 'alpha' })).toEqual(pages);
    expect(knownPages(list, { lrclibId: 999, artist: 'Other', title: 'Alpha' })).toEqual({ ltPath: null, cclPostId: null });
  });

  it('takes only a song page address of the site', () => {
    expect(knownPages(list, { lrclibId: 102, artist: 'TWICE', title: 'Beta' })).toEqual({ ltPath: null, cclPostId: null });
  });
});

describe('the video a song plays', () => {
  const shipped = readStarter(jest.requireActual('../../assets/songs-starter.json'));
  const lines = (lastSec: number) => [{ tMs: 1000 }, { tMs: lastSec * 1000 }];

  it('every changed video of the shipped list is an album recording, and none is listed twice', () => {
    const changes = videoChanges(shipped);
    expect(changes).toHaveLength(12);
    const tracks = shipped.albums.flatMap((a) => a.tracks);
    for (const { from, to } of changes) {
      expect(to).toMatch(/^[\w-]{11}$/);
      expect(tracks.filter((t) => t.videoId === to).map((t) => t.videoKind)).toEqual(['audio']);
      if (from) expect(tracks.some((t) => t.videoId === from)).toBe(false);
    }
  });

  it("the list's own fitting video needs no comparing; another one is compared with the length", () => {
    const list = readStarter({ albums: [{ title: 'A', tracks: [
      { title: 'Fits', videoId: 'aaaaaaaaaaa', videoKind: 'mv', durationSec: 200, videoDurationSec: 201 },
      { title: 'Other cut', videoId: 'bbbbbbbbbbb', videoKind: 'mv', durationSec: 200, videoDurationSec: 230 },
    ] }] });
    const song = { durationSec: 200, lines: lines(190) };
    expect(timedLengthSec(list, { ...song, videoId: 'aaaaaaaaaaa' })).toBe(0);
    expect(timedLengthSec(list, { ...song, videoId: 'bbbbbbbbbbb' })).toBe(200);
    expect(timedLengthSec(list, { ...song, videoId: 'ccccccccccc' })).toBe(200);
  });

  it('a length with half a minute of silence after the last line is not believed', () => {
    expect(timedLengthSec(EMPTY_STARTER, { videoId: 'ccccccccccc', durationSec: 373, lines: lines(179) })).toBe(191);
    expect(timedLengthSec(EMPTY_STARTER, { videoId: 'ccccccccccc', durationSec: 200, lines: [{ tMs: null }] })).toBe(200);
  });
});
