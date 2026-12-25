/**
 * Stats, "In your songs": what is known by card and by box, the counts kept until a song's lines change, and how long a
 * library takes to count. Invented lines. Against the built dict.db; skipped until `npm run db:build`.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

(hasDictionary ? describe : describe.skip)('song counts', () => {
  let songCounts;
  let songs;
  let songImport;
  const at = '2026-12-25T00:00:00.000Z';
  const code = (literal) => literal.codePointAt(0);

  beforeEach(() => {
    jest.resetModules();
    mockDb = createNodeDatabase();
    songCounts = require('../songCounts');
    songs = require('../songs');
    songImport = require('../songImport');
  });

  async function addSong(lrclibId, texts) {
    const lrc = texts.map((t, i) => `[00:${String(i % 60).padStart(2, '0')}.00]${t}`).join('\n');
    return songs.addSong({ lrclibId, artist: 'Test Band', title: `Song ${lrclibId}`, durationSec: 200, synced: true, lrc });
  }
  const card = (literal, stability) =>
    mockDb.runAsync(
      "INSERT INTO srs_cards (kind, ref_id, due_date, created_at, stability) VALUES ('kanji', ?, '2027-01-01', ?, ?)",
      code(literal),
      at,
      stability,
    );
  const box = (literal, level) => mockDb.runAsync('INSERT INTO writing_progress (kanji_id, box, updated_at) VALUES (?, ?, ?)', code(literal), level, at);

  it('is null without songs', async () => {
    expect(await songCounts.loadSongCounts()).toBeNull();
  });

  it('knows a kanji by its card or its box, and reads that anew each time', async () => {
    await addSong(1, ['空と海と山と川と雨']);
    await card('空', 30);
    await card('海', 3);
    await box('山', 3);
    await box('川', 2);
    const states = async () => Object.fromEntries((await songCounts.loadSongCounts()).kanji.map((i) => [i.key, i.state]));
    expect(await states()).toEqual({ 空: 'known', 海: 'learning', 山: 'known', 川: 'learning', 雨: 'new' });
    await box('雨', 4);
    expect((await states())['雨']).toBe('known');

    const details = await songCounts.describeMet('kanji', ['空']);
    expect(details.get('空')).toMatchObject({ literal: '空', meaning: expect.any(String) });
  });

  it('parses a song once, until its lines change', async () => {
    const id = await addSong(2, ['月が出た', '風が強い']);
    await addSong(3, ['花が咲いた']);
    const load = jest.spyOn(songImport, 'loadReelSong');
    const [one, two] = await Promise.all([songCounts.loadSongCounts(), songCounts.loadSongCounts()]);
    expect(two).toEqual(one);
    expect(load).toHaveBeenCalledTimes(2);
    expect(await songCounts.loadSongCounts()).toEqual(one);
    expect(load).toHaveBeenCalledTimes(2);
    await mockDb.runAsync('UPDATE songs SET lines_json = NULL, lrc = ? WHERE id = ?', '[00:01.00]雪が降った', id);
    const after = await songCounts.loadSongCounts();
    expect(load).toHaveBeenCalledTimes(3);
    expect(after.kanji.map((i) => i.key)).toContain('雪');
    expect(after.kanji.map((i) => i.key)).not.toContain('月');
  });

  it('counts a library of 40 songs of 40 lines quickly', async () => {
    const who = ['先生は', '友達と', '母が', '私たちは', '子供の'];
    const what = ['学校へ行く前に', '新しい本を読んで', '青い空を見ながら', '雨が降っても'];
    const end = ['待っている', 'ここにいたい'];
    const texts = who.flatMap((a) => what.flatMap((b) => end.map((c) => a + b + c))).slice(0, 40);
    const first = await addSong(100, texts);
    await songImport.loadReelSong(first);
    const stored = await mockDb.getFirstAsync('SELECT lines_json, dict_version FROM songs WHERE id = ?', first);
    for (let n = 1; n < 40; n++) {
      const id = await addSong(100 + n, texts);
      await songs.setSongLines(id, stored.lines_json, stored.dict_version);
    }
    let started = performance.now();
    const counts = await songCounts.loadSongCounts();
    const firstMs = performance.now() - started;
    started = performance.now();
    await songCounts.loadSongCounts();
    const againMs = performance.now() - started;
    console.log(`40 songs of 40 lines: first ${Math.round(firstMs)} ms, again ${Math.round(againMs)} ms (${stored.lines_json.length} chars a song)`);
    expect(counts.words[0].songs).toBe(40);
  }, 30000);
});
