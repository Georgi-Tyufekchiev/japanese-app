/**
 * The liked lines and their way through a backup. Invented lines. Against the built dict.db; skipped until
 * `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;
const LINE = '星に歌を届ける。';

describeIfBuilt('liked lines', () => {
  const songs = require('../songs');
  const liked = require('../likedLines');
  const saved = require('../savedLines');
  const backup = require('../backup');
  const { parseBackupData } = require('../backupFormat');
  const { likedKey } = require('../../../utils/savedLines');
  let songId;
  const like = (at) => liked.likeLine({ songId, lineText: LINE, startMs: 1000, endMs: 3000 }, new Date(at));
  const newDevice = async () => {
    mockDb = createNodeDatabase();
    songId = await songs.addSong({ lrclibId: 42, artist: 'Test Band', title: 'Paper Lantern', durationSec: 100, synced: true, lrc: null, videoId: null });
  };

  beforeEach(newDevice);

  it('has one heart a line, apart from Saved lines', async () => {
    await like('2026-12-25T10:00:00Z');
    await like('2026-12-25T11:00:00Z');
    expect(await liked.getLikedLines()).toEqual([
      expect.objectContaining({ text: LINE, sourceKind: 'song', sourceRef: 'lrclib:42', sourceTitle: 'Test Band · Paper Lantern', likedAt: '2026-12-25T10:00:00.000Z' }),
    ]);
    expect(await saved.getSavedLines()).toEqual([]);
    expect(await liked.isLiked(songId, LINE)).toBe(true);
    await liked.unlikeLine(songId, LINE);
    expect(await liked.isLiked(songId, LINE)).toBe(false);
    expect(await liked.countLikedLines()).toBe(0);
  });

  it('stays liked when the song gets another video, and knows a like kept under the video', async () => {
    await songs.setSongVideo(songId, 'videoaaaaaa');
    await like('2026-12-25T10:00:00Z');
    await songs.setSongVideo(songId, 'videobbbbbb');
    expect(await liked.isLiked(songId, LINE)).toBe(true);

    const [line] = await liked.getLikedLines();
    await liked.unlikeLine(songId, LINE);
    await liked.addLikedLines([{ ...line, key: likedKey('videobbbbbb', LINE), sourceKind: 'youtube', sourceRef: 'videobbbbbb' }]);
    expect(await liked.isLiked(songId, LINE)).toBe(true);
    await liked.unlikeLine(songId, LINE);
    expect(await liked.countLikedLines()).toBe(0);
  });

  it('is in a backup, which only adds it back; a bad row is left out', async () => {
    await like('2026-12-25T10:00:00Z');
    const file = JSON.parse(JSON.stringify(await backup.createBackup()));
    file.likedLines.push({ text: '風', sourceKind: 'nowhere' });
    const parsed = parseBackupData(file);
    expect(parsed.likedLines).toHaveLength(1);

    await newDevice();
    await liked.likeLine({ songId, lineText: '別の行', startMs: 0, endMs: 1 }, new Date('2026-12-26T00:00:00Z'));
    await backup.importUserDataSnapshot(parsed);
    expect((await liked.getLikedLines()).map((l) => l.text)).toEqual(['別の行', LINE]);
  });
});
