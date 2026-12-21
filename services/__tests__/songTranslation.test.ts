import { SourceError } from '../lyricSources';
import { fetchTranslationForSong } from '../songTranslation';
import { findTranslations, resetTranslationThrottle } from '../songBatch';

// Invented songs only: no real lyric or translation is used anywhere.

jest.mock('../db/songs', () => ({ getSong: jest.fn() }));
jest.mock('../db/songImport', () => ({ loadReelSong: jest.fn(), importSong: jest.fn(), SongImportError: class extends Error {} }));
jest.mock('../db/songTranslations', () => ({ getSongTranslation: jest.fn(), setSongTranslation: jest.fn() }));
jest.mock('../ccl', () => ({ findCclCandidates: jest.fn(), getCclPost: jest.fn() }));
jest.mock('../lyricstranslate', () => ({ findLyricsTranslateSongs: jest.fn(), getLyricsTranslatePage: jest.fn(), getTranslationLinks: jest.fn() }));
jest.mock('../../modules/kanji-translate/src', () => ({ machineTranslationAvailability: jest.fn(), machineTranslate: jest.fn() }));

const songs = jest.requireMock('../db/songs') as { getSong: jest.Mock };
const imports = jest.requireMock('../db/songImport') as { loadReelSong: jest.Mock };
const stored = jest.requireMock('../db/songTranslations') as { getSongTranslation: jest.Mock; setSongTranslation: jest.Mock };
const ccl = jest.requireMock('../ccl') as { findCclCandidates: jest.Mock; getCclPost: jest.Mock };
const lt = jest.requireMock('../lyricstranslate') as { findLyricsTranslateSongs: jest.Mock };
const machine = jest.requireMock('../../modules/kanji-translate/src') as { machineTranslationAvailability: jest.Mock; machineTranslate: jest.Mock };

// Line 2 repeats line 0; line 3 is English.
const reel = {
  lines: [
    { i: 0, text: '月が出た', jp: true, firstIndex: 0 },
    { i: 1, text: '海へ行こう', jp: true, firstIndex: 1 },
    { i: 2, text: '月が出た', jp: true, firstIndex: 0 },
    { i: 3, text: 'oh oh', jp: false, firstIndex: 3 },
  ],
};

beforeEach(() => {
  jest.resetAllMocks();
  resetTranslationThrottle();
  songs.getSong.mockResolvedValue({ id: 1, artist: 'Test Band', title: 'Blue Moon Road' });
  imports.loadReelSong.mockResolvedValue(reel);
  stored.getSongTranslation.mockResolvedValue(null);
  stored.setSongTranslation.mockResolvedValue(undefined);
  lt.findLyricsTranslateSongs.mockRejectedValue(new SourceError('not-found'));
  ccl.findCclCandidates.mockResolvedValue([]);
  machine.machineTranslationAvailability.mockResolvedValue('unsupported');
});

const english = (lines: string[]) => Promise.resolve(lines.map((l) => `EN ${l}`));

describe('machine translation as the backup', () => {
  it('without the module (unsupported) a song with no human translation stays on no-match', async () => {
    expect(await fetchTranslationForSong(1)).toEqual({ status: 'no-match' });
    expect(machine.machineTranslate).not.toHaveBeenCalled();
    expect(stored.setSongTranslation).not.toHaveBeenCalled();
  });

  it('tries LyricsTranslate, then Color Coded Lyrics, then the machine; repeats share one line', async () => {
    machine.machineTranslationAvailability.mockResolvedValue('installed');
    machine.machineTranslate.mockImplementation(english);
    const result = await fetchTranslationForSong(1);
    expect(lt.findLyricsTranslateSongs).toHaveBeenCalled();
    expect(ccl.findCclCandidates).toHaveBeenCalled();
    // The Japanese lines are sent once each (the repeat is not), in order.
    expect(machine.machineTranslate).toHaveBeenCalledWith(['月が出た', '海へ行こう']);
    expect(result).toEqual({ status: 'ok', source: 'machine', matched: 3, total: 3, url: null, title: 'Apple Translation' });
    const saved = stored.setSongTranslation.mock.calls[0][0];
    expect(saved.source).toBe('machine');
    expect(saved.title).toBe('Apple Translation');
    expect([...saved.lines.entries()]).toEqual([
      [0, 'EN 月が出た'],
      [1, 'EN 海へ行こう'],
      [2, 'EN 月が出た'],
    ]);
  });

  it.each(['offline', 'timeout', 'bad-response'] as const)('never when a site could not be reached (%s)', async (code) => {
    machine.machineTranslationAvailability.mockResolvedValue('installed');
    machine.machineTranslate.mockImplementation(english);
    lt.findLyricsTranslateSongs.mockRejectedValue(new SourceError(code));
    ccl.findCclCandidates.mockRejectedValue(new SourceError(code));
    const result = await fetchTranslationForSong(1);
    expect(result.status).toBe(code);
    expect(machine.machineTranslate).not.toHaveBeenCalled();
  });

  it('says so when Japanese and English are not downloaded', async () => {
    machine.machineTranslationAvailability.mockResolvedValue('supported');
    expect(await fetchTranslationForSong(1)).toEqual({ status: 'machine-not-downloaded' });
    expect(machine.machineTranslate).not.toHaveBeenCalled();
  });

  it('a failing translation falls back to the plain no-match', async () => {
    machine.machineTranslationAvailability.mockResolvedValue('installed');
    machine.machineTranslate.mockRejectedValue(new Error('no'));
    expect(await fetchTranslationForSong(1)).toEqual({ status: 'no-match' });
    expect(stored.setSongTranslation).not.toHaveBeenCalled();
  });

  it('{ source: "machine" } forces it, and reports when it cannot', async () => {
    machine.machineTranslationAvailability.mockResolvedValue('installed');
    machine.machineTranslate.mockImplementation(english);
    expect((await fetchTranslationForSong(1, { source: 'machine' })).status).toBe('ok');
    expect(lt.findLyricsTranslateSongs).not.toHaveBeenCalled();
    machine.machineTranslationAvailability.mockResolvedValue('unsupported');
    expect(await fetchTranslationForSong(1, { source: 'machine' })).toEqual({ status: 'machine-unavailable' });
    machine.machineTranslationAvailability.mockResolvedValue('supported');
    expect(await fetchTranslationForSong(1, { source: 'machine' })).toEqual({ status: 'machine-not-downloaded' });
  });

  it('a song that already has a translation of either kind is not given a machine one', async () => {
    machine.machineTranslationAvailability.mockResolvedValue('installed');
    machine.machineTranslate.mockImplementation(english);
    for (const source of ['machine', 'lyricstranslate', 'paste']) {
      stored.getSongTranslation.mockResolvedValue({ songId: 1, source, lines: { 0: 'x' } });
      expect(await fetchTranslationForSong(1)).toEqual({ status: 'no-match' });
    }
    expect(machine.machineTranslate).not.toHaveBeenCalled();
    expect(stored.setSongTranslation).not.toHaveBeenCalled();
  });

  it('a human translation found later replaces the machine one (Find translations for all)', async () => {
    stored.getSongTranslation.mockResolvedValue({ songId: 1, source: 'machine', lines: { 0: 'x' } });
    ccl.findCclCandidates.mockResolvedValue([{ id: 7, title: 'Blue Moon Road' }]);
    ccl.getCclPost.mockResolvedValue({
      link: 'https://example.test/p',
      title: 'Blue Moon Road',
      columns: { japanese: [['月が出た', '海へ行こう']], translation: [['The moon came out', 'To the sea']] },
    });
    const report = await findTranslations([1]);
    expect(report.found).toBe(1);
    const saved = stored.setSongTranslation.mock.calls[0][0];
    expect(saved.source).toBe('ccl');
  });

  it('the batch notes that the machine languages are not downloaded', async () => {
    machine.machineTranslationAvailability.mockResolvedValue('supported');
    const report = await findTranslations([1]);
    expect(report).toMatchObject({ done: 1, found: 0, machineNotDownloaded: true });
  });
});
