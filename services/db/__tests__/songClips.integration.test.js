/**
 * The videos put on songs and their way through a backup, with the files themselves in a pretend folder. Invented names.
 * Against the built dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
const mockFiles = new Map();
let mockMoveFails = false;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), VideoExportPreset: { HEVC_1920x1080: 9 } }));
jest.mock('expo-file-system', () => {
  const join = (parts) => parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
  class File {
    constructor(...parts) {
      this.uri = join(parts);
    }
    get name() {
      return this.uri.split('/').pop();
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    get size() {
      return mockFiles.get(this.uri) ?? 0;
    }
    async move(to) {
      if (mockMoveFails) throw new Error('No space');
      mockFiles.set(to.uri, mockFiles.get(this.uri));
      mockFiles.delete(this.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  }
  class Directory {
    constructor(...parts) {
      this.uri = join(parts);
      this.exists = true;
    }
    list() {
      return [...mockFiles.keys()].filter((uri) => uri.startsWith(`${this.uri}/`)).map((uri) => new File(uri));
    }
  }
  return { File, Directory, Paths: { document: 'doc', cache: 'cache' } };
});

const describeIfBuilt = hasDictionary ? describe : describe.skip;
const PICKED = 'cache/ImagePicker/small.mp4';

describeIfBuilt('videos put on songs', () => {
  const songs = require('../songs');
  const clips = require('../songClips');
  const files = require('../../clipFiles');
  const backup = require('../backup');
  const { parseBackupData } = require('../backupFormat');
  let songId;
  const addSong = async () => {
    songId = await songs.addSong({ lrclibId: 42, artist: 'Test Band', title: 'Paper Lantern', durationSec: 100, synced: true, lrc: null, videoId: null });
  };
  const newDevice = async () => {
    mockDb = createNodeDatabase();
    mockFiles.clear();
    await addSong();
  };
  const pick = (uri = PICKED) => {
    mockFiles.set(uri, 5_000_000).set('cache/ImagePicker/original.MOV', 90_000_000).set('cache/ImagePicker/photo.jpg', 1);
    return { uri, name: 'Concert', width: 1080, height: 1920 };
  };
  const add = () => files.addOwnClip({ lrclibId: 42, songTitle: 'Test Band · Paper Lantern' }, pick());

  beforeEach(async () => {
    mockMoveFails = false;
    await newDevice();
  });

  it('keeps a picked video in the app’s own folder, and leaves none of the picker’s copies', async () => {
    const id = await add();
    const [clip] = await clips.getSongClips();
    expect(clip).toMatchObject({ id, lrclibId: 42, name: 'Concert', videoId: null, width: 1080, height: 1920, fill: false });
    expect(clip.file).not.toContain('/');
    expect([...mockFiles.keys()].sort()).toEqual(['cache/ImagePicker/photo.jpg', `doc/reel-videos/${clip.file}`]);
    expect(files.clipBytes(clip)).toBe(5_000_000);
    await clips.setClipFill(id, true);
    expect((await files.loadShownClips()).get(songId)).toEqual([{ id, file: `doc/reel-videos/${clip.file}`, size: { width: 1080, height: 1920 }, fill: true }]);
  });

  it('a video that could not be kept leaves nothing behind', async () => {
    mockMoveFails = true;
    await expect(add()).rejects.toThrow('No space');
    expect(await clips.getSongClips()).toEqual([]);
    expect([...mockFiles.keys()]).toEqual(['cache/ImagePicker/photo.jpg']);
  });

  it('gives its space back and is put back on the same clip; deleting removes both', async () => {
    const id = await add();
    let [clip] = await clips.getSongClips();
    files.dropClipFile(clip);
    expect(files.clipBytes(clip)).toBeNull();
    expect((await files.loadShownClips()).size).toBe(0);
    expect(await clips.getSongClips()).toHaveLength(1);

    await files.putBackClip(clip, { ...pick(), width: 1920, height: 1080 });
    [clip] = await clips.getSongClips();
    expect(clip).toMatchObject({ id, width: 1920, height: 1080 });
    expect(files.clipBytes(clip)).toBe(5_000_000);

    await files.deleteClip(clip);
    expect(await clips.getSongClips()).toEqual([]);
    expect([...mockFiles.keys()]).toEqual(['cache/ImagePicker/photo.jpg']);
  });

  it('comes back with a song removed and added again', async () => {
    await add();
    await songs.deleteSong(songId);
    expect((await files.loadShownClips()).size).toBe(0);
    expect(await clips.getSongClips()).toHaveLength(1);
    await addSong();
    expect((await files.loadShownClips()).get(songId)).toHaveLength(1);
  });

  it('is in a backup, without the files, and a restore only adds; bad rows are left out', async () => {
    await add();
    const youtube = { id: 'yt:42:dQw4w9WgXcQ', lrclibId: 42, songTitle: 'Test Band · Paper Lantern', name: 'Dance', videoId: 'dQw4w9WgXcQ', file: null, width: 113, height: 200, fill: false, addedAt: '2026-12-26T10:00:00.000Z' };
    await clips.addSongClips({ songClips: [youtube] });
    await clips.setClipHidden('cO_7dweBUbU', true);
    const file = JSON.parse(JSON.stringify(await backup.createBackup()));
    file.songClips.push({ ...youtube, id: 'x', videoId: null, file: '../user.db' }, { id: 'y' });
    file.hiddenClips.push('not an id');
    const parsed = parseBackupData(file);
    expect(parsed.songClips).toHaveLength(2);

    await newDevice();
    await clips.addSongClips({ songClips: [{ ...youtube, name: 'Already here' }] });
    await clips.setClipHidden('dQw4w9WgXcQ', true);
    await backup.importUserDataSnapshot(parsed);
    const names = (await clips.getSongClips()).map((c) => c.name).sort();
    expect(names).toEqual(['Already here', 'Concert']);
    expect([...(await clips.getHiddenClips())].sort()).toEqual(['cO_7dweBUbU', 'dQw4w9WgXcQ']);
    // the own video is not on this phone: Reels plays what is
    expect((await files.loadShownClips()).get(songId)).toEqual([{ id: 'dQw4w9WgXcQ', size: { width: 113, height: 200 } }]);
  });

  it('a restore of an older backup keeps what is here', async () => {
    const old = JSON.parse(JSON.stringify(await backup.createBackup()));
    delete old.songClips;
    delete old.hiddenClips;
    await add();
    await backup.importUserDataSnapshot(parseBackupData(old));
    expect(await clips.getSongClips()).toHaveLength(1);
  });
});
