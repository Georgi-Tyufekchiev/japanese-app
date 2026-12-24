/**
 * The fingerprints of a lesson's Lines against a real database: every way their tables change moves the right one.
 * Skipped until `npm run db:build` has been run.
 *
 * @jest-environment node
 */
const { createNodeDatabase, hasDictionary } = require('../__testSupport__/nodeDatabase');

let mockDb;
jest.mock('../connection', () => ({ getDatabase: () => mockDb }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: class {}, Paths: {} }));

const describeIfBuilt = hasDictionary ? describe : describe.skip;

describeIfBuilt('line stamps', () => {
  const { getLineStamps } = require('../lineStamps');
  const savedLines = require('../savedLines');
  const songs = require('../songs');
  const translations = require('../songTranslations');
  const backup = require('../backup');
  const { mergeAndApply } = require('../syncApply');
  const { parseBackupSnapshot } = require('../backupFormat');
  const { lessonNoteKey } = require('../../../utils/lessonNotes');

  beforeEach(() => {
    mockDb = createNodeDatabase();
  });

  const NOW = new Date('2026-12-01T10:00:00Z');
  const line = (translation = '') => ({
    text: '暑いです', translation, translationBy: null, card: null, wordId: null,
    sourceKind: 'text', sourceRef: 'a', sourceTitle: '', startMs: null, endMs: null,
  });

  /** Which stamps `change` moved. */
  async function moved(change) {
    const before = await getLineStamps();
    await change();
    const after = await getLineStamps();
    return { saved: after.saved !== before.saved, songs: after.songs !== before.songs };
  }
  const SAVED = { saved: true, songs: false };
  const SONGS = { saved: false, songs: true };
  const NONE = { saved: false, songs: false };

  it('stands still while nothing changes, and for changes that are not lines', async () => {
    expect(await moved(async () => {})).toEqual(NONE);
    expect(await moved(() => mockDb.runAsync("INSERT INTO word_states (word_id, state, updated_at) VALUES (1, 'known', 'x')"))).toEqual(NONE);
  });

  it('moves for a saved line saved, edited, deleted, and deleted then added in the same instant', async () => {
    let key;
    expect(await moved(async () => ({ key } = await savedLines.saveLine(line(), NOW)))).toEqual(SAVED);
    expect(await moved(() => savedLines.saveLine(line('It is hot'), NOW))).toEqual(SAVED);
    // An edit that leaves every time as it was.
    expect(await moved(() => mockDb.runAsync("UPDATE mined_sentences SET translation = 'Hot' WHERE key = ?", key))).toEqual(SAVED);
    expect(
      await moved(async () => {
        await savedLines.deleteSavedLine(key);
        await savedLines.saveLine(line('It is hot'), NOW);
      }),
    ).toEqual(SAVED);
    expect(await moved(() => savedLines.deleteSavedLine(key))).toEqual(SAVED);
  });

  const notesFile = (texts, deletions = []) => {
    const at = '2026-11-19T18:00:00.000Z';
    return parseBackupSnapshot(
      JSON.stringify({
        format: 'kanjiapp-backup',
        version: 15,
        exportedAt: at,
        leitner: [],
        srsCards: [],
        customSentences: [],
        customLists: [],
        lessonNotes: texts.map((text, position) => ({
          preset: 'mnn1', lesson: 12, key: lessonNoteKey('line', text), kind: 'line', position, wordId: null, text, example: null, updatedAt: at,
        })),
        tombstones: deletions,
      }),
    );
  };

  it('moves for notes a merge brings (with old times) or deletes, and for a restore', async () => {
    expect(await moved(() => mergeAndApply(notesFile(['暑いです', '寒いです'])))).toEqual(SAVED);
    const gone = lessonNoteKey('line', '寒いです');
    expect(
      await moved(() => mergeAndApply(notesFile([], [{ entity: 'lessonNote', key: ['mnn1', 12, gone].join('\u001f'), deletedAt: '2026-11-20T00:00:00.000Z' }]))),
    ).toEqual(SAVED);
    const snapshot = JSON.stringify(await backup.createUserDataSnapshot());
    expect(await moved(() => backup.importUserDataFromJson(snapshot))).toEqual(SAVED);
  });

  it('moves for a song added, broken down again, renamed, timed, translated and removed', async () => {
    let id;
    expect(await moved(async () => (id = await songs.addSong({ lrclibId: 1, artist: 'A', title: 'T', synced: false, lrc: '暑い' }, NOW)))).toEqual(SONGS);
    expect(await moved(() => songs.setSongLines(id, '[]', 'v1'))).toEqual(SONGS);
    // The same length, another content.
    expect(await moved(() => songs.setSongLines(id, '{}', 'v1'))).toEqual(SONGS);
    expect(await moved(() => songs.setSongNames(id, 'B', 'T'))).toEqual(SONGS);
    expect(await moved(() => songs.setSongTimed(id, '[00:01.00]暑い'))).toEqual(SONGS);
    const translation = { songId: id, source: 'paste', lines: { 0: 'Hot' }, matched: 1, total: 1 };
    expect(await moved(() => translations.setSongTranslation(translation, NOW))).toEqual(SONGS);
    expect(await moved(() => translations.setSongTranslation({ ...translation, lines: { 0: 'Warm' } }, NOW))).toEqual(SONGS);
    expect(await moved(() => translations.deleteSongTranslation(id))).toEqual(SONGS);
    expect(
      await moved(async () => {
        await songs.deleteSong(id);
        id = await songs.addSong({ lrclibId: 1, artist: 'A', title: 'T', synced: false, lrc: '暑い' }, NOW);
      }),
    ).toEqual(SONGS);
    expect(await moved(() => songs.deleteSong(id))).toEqual(SONGS);
  });

  it('ignores what Reels sets while a song plays', async () => {
    const id = await songs.addSong({ lrclibId: 2, artist: 'A', title: 'T', synced: true, lrc: '[00:01.00]暑い' }, NOW);
    expect(await moved(() => songs.setSongOffset(id, 500))).toEqual(NONE);
    expect(await moved(() => songs.setSongVideo(id, 'abcdefghijk'))).toEqual(NONE);
  });

  it('never matches the stamps of another connection', async () => {
    const first = await getLineStamps();
    mockDb = createNodeDatabase();
    const second = await getLineStamps();
    expect(second.saved).not.toBe(first.saved);
    expect(second.songs).not.toBe(first.songs);
  });
});
