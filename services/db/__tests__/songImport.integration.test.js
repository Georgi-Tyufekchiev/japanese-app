/**
 * Songs import (docs/songs.md 11.3): an LRCLIB pick becomes a song the reels can play. LRCLIB is mocked; the lyrics are
 * invented lines, never real ones. Against the built dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));
jest.mock('../../lrclib', () => ({ ...jest.requireActual('../../lrclib'), getSongLyrics: jest.fn() }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

const INVENTED_LRC = [
  '[ar:Test Band]',
  '[00:01.00]今日は新しい靴で学校へ行く',
  "[00:05.00]Let's go together tonight",
  '[00:09.00]♪',
  '[00:10.00]空が青くて海がきれいだ',
  '[00:14.00]今日は新しい靴で学校へ行く',
  '[00:18.00]月が出た',
].join('\n');
const INVENTED_PLAIN = '月が出た\n海が見える\n月が出た';

const lyrics = (over) => ({ id: 4242, title: 'Blue Moon Road', artist: 'Test Band', durationSec: 200, synced: INVENTED_LRC, plain: null, ...over });

describeIfBuilt('songImport', () => {
  const { getSongLyrics, LrclibError } = require('../../lrclib');
  const breakdown = require('../breakdown');
  const songs = require('../songs');
  const songImport = require('../songImport');
  const { buildFeed } = require('../../../utils/reelsFeed');
  const at = new Date(2026, 11, 21, 12);
  let breakSpy;

  beforeEach(() => {
    mockDb = createNodeDatabase();
    getSongLyrics.mockReset();
    getSongLyrics.mockResolvedValue(lyrics());
    breakSpy = jest.spyOn(breakdown, 'breakDownTexts');
  });
  afterEach(() => breakSpy.mockRestore());

  it('reads a final なの and なんだ as explaining, not as の of two nouns or な before a noun', async () => {
    const [nano, nanda] = (await breakdown.breakDownTexts(['海が好きなのよ', '海が好きなんだ'])).map((b) => songImport.toSongPieces(b.pieces));
    for (const pieces of [nano, nanda]) {
      const word = pieces.find((p) => p.surface.startsWith('好き'));
      expect(word.form).toBeUndefined();
      expect(pieces.filter((p) => p.patterns?.includes('n-desu'))).toHaveLength(1);
      expect(pieces.some((p) => p.patterns?.includes('no-possessive'))).toBe(false);
    }
  });

  it('gives a song the times of the starter list, also one added before the list had them', async () => {
    const { loadStarter } = require('../../songStarter');
    const track = loadStarter().albums.flatMap((a) => a.tracks).find((t) => t.lineTimes);
    const plain = track.lineTimes.slice(1).map((_, n) => `月が出た${'あ'.repeat(n % 3)}`).join('\n');
    getSongLyrics.mockResolvedValue(lyrics({ id: track.lrclibId, synced: null, plain }));
    const id = await songImport.importSong(track.lrclibId, at);
    expect((await songs.getSong(id)).synced).toBe(true);

    await mockDb.runAsync('UPDATE songs SET synced = 0, lrc = ? WHERE id = ?', plain, id);
    const song = await songImport.loadReelSong(id);
    expect(song.synced).toBe(true);
    expect(song.lines[0].tMs).toBe(track.lineTimes[0]);
    expect((await songs.getSong(id)).synced).toBe(true);
  });

  it('imports synced lyrics: lines, repeats broken down once, pieces with word ids that exist', async () => {
    const id = await songImport.importSong(4242, at);
    expect(breakSpy).toHaveBeenCalledTimes(1);
    expect(breakSpy.mock.calls[0][0]).toEqual(['今日は新しい靴で学校へ行く', '空が青くて海がきれいだ', '月が出た']);

    const stored = await songs.getSong(id);
    expect(stored).toMatchObject({ lrclibId: 4242, artist: 'Test Band', title: 'Blue Moon Road', synced: true, durationSec: 200 });
    expect(stored.dictVersion).toBe(await songImport.currentDictVersion());

    const song = await songImport.loadReelSong(id);
    expect(song.slug).toBe(String(id));
    expect(song.lines.map((l) => l.text)).toEqual([
      '今日は新しい靴で学校へ行く',
      "Let's go together tonight",
      '空が青くて海がきれいだ',
      '今日は新しい靴で学校へ行く',
      '月が出た',
    ]); // the "♪" line is not lyrics
    expect(song.lines[0]).toMatchObject({ i: 0, tMs: 1000, jp: true, repeat: 2, firstIndex: 0 });
    expect(song.lines[3]).toMatchObject({ repeat: 2, firstIndex: 0 });
    expect(song.lines[1]).toMatchObject({ jp: false, pieces: [] });
    expect(song.lines[3].pieces).toEqual(song.lines[0].pieces);

    const pieces = song.lines.filter((l) => l.jp).flatMap((l) => l.pieces);
    const words = pieces.filter((p) => p.kind === 'word');
    expect(words.length).toBeGreaterThan(5);
    const ids = [...new Set(words.map((p) => p.wordId))];
    const found = await mockDb.getAllAsync('SELECT id FROM words WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
    expect(found).toHaveLength(ids.length);
    for (const p of words) {
      expect(p.gloss).toEqual(expect.any(String));
      expect(p.furigana.length).toBeGreaterThan(0);
    }
    expect(pieces.some((p) => p.kind === 'grammar' && p.gloss && p.wordId === null)).toBe(true);
    expect(pieces.some((p) => p.kind === 'punct')).toBe(false); // no punctuation in these lines
    expect(song.lines[0].pieces.map((p) => p.surface).join('')).toBe('今日は新しい靴で学校へ行く');
    const shoes = pieces.find((p) => p.surface === '靴');
    expect(shoes).toMatchObject({ kind: 'word', reading: 'くつ', furigana: [{ text: '靴', reading: 'くつ' }] });
  });

  it('gives the shape buildFeed takes, with the video and the offset', async () => {
    const id = await songImport.importSong(4242, at);
    await songs.setSongVideo(id, 'abcDEF12345');
    await songs.setSongOffset(id, 2500);
    const song = await songImport.loadReelSong(id);
    expect(song).toMatchObject({ videoId: 'abcDEF12345', offsetMs: 2500, artist: 'Test Band', title: 'Blue Moon Road', listId: null });
    const cards = buildFeed([song], new Map(), { count: 6, video: [song.slug] });
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((c) => c.slug === String(id) && song.lines.includes(c.line))).toBe(true);
    expect(cards[0].type).toBe('line');
  });

  it('adding the same LRCLIB song again returns its id and fetches nothing', async () => {
    const id = await songImport.importSong(4242, at);
    expect(getSongLyrics).toHaveBeenCalledTimes(1);
    expect(await songImport.importSong(4242, at)).toBe(id);
    expect(getSongLyrics).toHaveBeenCalledTimes(1);
    expect(await songs.listSongs()).toHaveLength(1);
  });

  it('trusts the stored lines under the same dictionary version and makes them again under another', async () => {
    const id = await songImport.importSong(4242, at);
    breakSpy.mockClear();
    const version = await songImport.currentDictVersion();

    await songs.setSongLines(id, '[]', version);
    expect((await songImport.loadReelSong(id)).lines).toEqual([]);
    expect(breakSpy).not.toHaveBeenCalled();

    await songs.setSongLines(id, '[]', 'f1|10|an older build');
    const redone = await songImport.loadReelSong(id);
    expect(breakSpy).toHaveBeenCalledTimes(1);
    expect(redone.lines).toHaveLength(5);
    expect(await songs.getSong(id)).toMatchObject({ dictVersion: version });
    expect(JSON.parse((await songs.getSong(id)).linesJson)).toHaveLength(5);

    // Damaged stored lines are made again too.
    await songs.setSongLines(id, '{not json', version);
    expect((await songImport.loadReelSong(id)).lines).toHaveLength(5);
    expect(await songImport.loadReelSong(999)).toBeNull();
  });

  it('leaves out the file\'s own offset tag, and keeps what the learner set under it', async () => {
    getSongLyrics.mockResolvedValue(lyrics({ id: 88, synced: `[offset:-1500]\n${INVENTED_LRC}` }));
    const id = await songImport.importSong(88, at);
    expect((await songImport.loadReelSong(id)).lines[0].tMs).toBe(1000);
    // Lines stored while the tag was followed came at 2500: with a shift of 400 the learner heard them at 2900.
    await songs.setSongLines(id, '[]', 'f2|10|an older build');
    await songs.setSongOffset(id, 400);
    const redone = await songImport.loadReelSong(id);
    expect(redone.lines[0].tMs + redone.offsetMs).toBe(2900);
    expect((await songs.getSong(id)).offsetMs).toBe(redone.offsetMs);
    // once only
    expect((await songImport.loadReelSong(id)).offsetMs).toBe(redone.offsetMs);
  });

  it('gives the readings of a spelling the dictionary only has in another form', async () => {
    const [{ pieces }] = await breakdown.breakDownTexts(['想い出を歌う']);
    expect(pieces[0].furigana).toEqual([
      { text: '想', reading: 'おも' },
      { text: 'い' },
      { text: '出', reading: 'で' },
    ]);
  });

  it('falls back to plain lyrics (no times)', async () => {
    getSongLyrics.mockResolvedValue(lyrics({ id: 77, synced: null, plain: INVENTED_PLAIN }));
    const id = await songImport.importSong(77, at);
    expect(await songs.getSong(id)).toMatchObject({ synced: false });
    const song = await songImport.loadReelSong(id);
    expect(song.lines.map((l) => [l.tMs, l.text, l.repeat])).toEqual([
      [null, '月が出た', 2],
      [null, '海が見える', 1],
      [null, '月が出た', 2],
    ]);
    expect(song.lines.every((l) => l.pieces.some((p) => p.kind === 'word'))).toBe(true);
  });

  it('gives no-lyrics, storing nothing, for an instrumental or a song without usable lyrics', async () => {
    getSongLyrics.mockResolvedValue(lyrics({ id: 5, synced: null, plain: null }));
    await expect(songImport.importSong(5, at)).rejects.toMatchObject({ name: 'SongImportError', code: 'no-lyrics' });
    getSongLyrics.mockResolvedValue(lyrics({ id: 6, synced: '[00:01.00]♪\n[00:05.00]...', plain: '♪' }));
    await expect(songImport.importSong(6, at)).rejects.toBeInstanceOf(songImport.SongImportError);
    expect(await songs.listSongs()).toEqual([]);
    expect(breakSpy).not.toHaveBeenCalled();
  });

  it('lets LRCLIB errors through as they are, storing nothing', async () => {
    getSongLyrics.mockRejectedValue(new LrclibError('offline'));
    await expect(songImport.importSong(9, at)).rejects.toMatchObject({ name: 'LrclibError', code: 'offline' });
    getSongLyrics.mockRejectedValue(new LrclibError('not-found'));
    await expect(songImport.importSong(9, at)).rejects.toMatchObject({ code: 'not-found' });
    expect(await songs.listSongs()).toEqual([]);
  });
});
