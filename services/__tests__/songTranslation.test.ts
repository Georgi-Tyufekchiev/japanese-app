import { SourceError } from '../lyricSources';
import { fetchTranslationForSong, fillMissingEnglish } from '../songTranslation';
import { findTranslations, resetTranslationThrottle } from '../songBatch';

// Invented songs only: no real lyric or translation is used anywhere.

jest.mock('../db/songs', () => ({ getSong: jest.fn() }));
jest.mock('../db/songImport', () => ({ loadReelSong: jest.fn(), importSong: jest.fn(), SongImportError: class extends Error {} }));
jest.mock('../db/songTranslations', () => ({ getSongTranslation: jest.fn(), setSongTranslation: jest.fn() }));
jest.mock('../ccl', () => ({ findCclCandidates: jest.fn(), getCclPost: jest.fn() }));
jest.mock('../lyricstranslate', () => ({ findLyricsTranslateSongs: jest.fn(), getLyricsTranslatePage: jest.fn(), getTranslationLinks: jest.fn(), songPageUrl: (path: string) => `https://lt.test${path}` }));
jest.mock('../songStarter', () => ({ loadStarter: jest.fn() }));
jest.mock('../../modules/kanji-translate/src', () => ({ machineTranslationAvailability: jest.fn(), machineTranslate: jest.fn(), machineTranslationModel: jest.fn(async () => 'standard') }));

const songs = jest.requireMock('../db/songs') as { getSong: jest.Mock };
const imports = jest.requireMock('../db/songImport') as { loadReelSong: jest.Mock };
const stored = jest.requireMock('../db/songTranslations') as { getSongTranslation: jest.Mock; setSongTranslation: jest.Mock };
const ccl = jest.requireMock('../ccl') as { findCclCandidates: jest.Mock; getCclPost: jest.Mock };
const lt = jest.requireMock('../lyricstranslate') as Record<'findLyricsTranslateSongs' | 'getLyricsTranslatePage' | 'getTranslationLinks', jest.Mock>;
const starter = jest.requireMock('../songStarter') as { loadStarter: jest.Mock };
const machine = jest.requireMock('../../modules/kanji-translate/src') as { machineTranslationAvailability: jest.Mock; machineTranslate: jest.Mock; machineTranslationModel: jest.Mock };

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
  starter.loadStarter.mockReturnValue({ version: 1, albums: [] });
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

  it('Apple Intelligence does again what the older models translated, once, and never a human one', async () => {
    machine.machineTranslationAvailability.mockResolvedValue('installed');
    machine.machineTranslationModel.mockResolvedValue('fluent');
    machine.machineTranslate.mockImplementation(english);
    stored.getSongTranslation.mockResolvedValue({ songId: 1, source: 'machine', title: 'Apple Translation', lines: { 0: 'x' } });
    expect(await fetchTranslationForSong(1)).toMatchObject({ status: 'ok', source: 'machine', title: 'Apple Intelligence' });
    stored.setSongTranslation.mockClear();
    for (const earlier of [{ source: 'machine', title: 'Apple Intelligence' }, { source: 'ccl', title: 'Blue Moon Road' }]) {
      stored.getSongTranslation.mockResolvedValue({ songId: 1, lines: { 0: 'x' }, ...earlier });
      expect(await fetchTranslationForSong(1)).toEqual({ status: 'no-match' });
    }
    expect(stored.setSongTranslation).not.toHaveBeenCalled();
    machine.machineTranslationModel.mockResolvedValue('standard');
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

describe('Apple English for songs that have none, while Reels is open', () => {
  /** What is stored, by song. */
  const keep = (start: Record<number, object> = {}) => {
    const kept = new Map<number, object>(Object.entries(start).map(([id, value]) => [Number(id), value]));
    stored.getSongTranslation.mockImplementation(async (id: number) => kept.get(id) ?? null);
    stored.setSongTranslation.mockImplementation(async (made: { songId: number }) => void kept.set(made.songId, made));
  };

  it('is made one song after another, without asking a site, and told as each is there', async () => {
    keep({ 2: { source: 'ccl' } });
    machine.machineTranslationAvailability.mockResolvedValue('installed');
    machine.machineTranslate.mockImplementation(english);
    const made: number[] = [];
    await fillMissingEnglish([1, 2, 3], { onSong: (t) => made.push(t.songId) });
    expect(made).toEqual([1, 3]);
    expect(stored.setSongTranslation.mock.calls.map(([t]) => [t.songId, t.source])).toEqual([[1, 'machine'], [3, 'machine']]);
    expect(lt.findLyricsTranslateSongs).not.toHaveBeenCalled();
    expect(ccl.findCclCandidates).not.toHaveBeenCalled();
  });

  it.each(['unsupported', 'not-downloaded'])('is left alone where it is not on the phone (%s)', async (state) => {
    keep();
    machine.machineTranslationAvailability.mockResolvedValue(state);
    await fillMissingEnglish([1]);
    expect(machine.machineTranslate).not.toHaveBeenCalled();
    expect(stored.setSongTranslation).not.toHaveBeenCalled();
  });

  it('goes on past a song that fails, and stops when Reels closes', async () => {
    keep();
    machine.machineTranslationAvailability.mockResolvedValue('installed');
    machine.machineTranslate.mockRejectedValueOnce(new Error('no')).mockImplementation(english);
    const made: number[] = [];
    await fillMissingEnglish([1, 2, 3], { onSong: (t) => made.push(t.songId), isCancelled: () => made.length === 1 });
    expect(made).toEqual([2]);
  });
});

describe('the pages the starter list knows', () => {
  const MOON = [{ jp: '月が出た', en: 'The moon came out' }, { jp: '海へ行こう', en: 'To the sea' }];
  const page = (url: string, pairs: { jp: string; en: string }[]) => ({ url, translator: null, pairs });
  const track = { artist: 'Test Band', title: 'Blue Moon Road', lrclibId: 5, ltPath: '/en/test-band-blue-moon-road-lyrics', cclPostId: 77 };

  beforeEach(() => {
    songs.getSong.mockResolvedValue({ id: 1, lrclibId: 5, artist: 'Test Band', title: 'Blue Moon Road' });
    starter.loadStarter.mockReturnValue({ version: 1, albums: [{ title: 'A', year: null, tracks: [track] }] });
    stored.getSongTranslation.mockResolvedValue({ songId: 1, source: 'machine', lines: { 0: 'x' } });
  });

  it('are read without searching, and replace a machine translation', async () => {
    lt.getTranslationLinks.mockResolvedValue([{ url: 'https://lt.test/t1', label: 'English' }]);
    lt.getLyricsTranslatePage.mockResolvedValue(page('https://lt.test/t1', MOON));
    expect(await fetchTranslationForSong(1)).toMatchObject({ status: 'ok', source: 'lyricstranslate', matched: 3 });
    expect(lt.getTranslationLinks).toHaveBeenCalledWith('https://lt.test/en/test-band-blue-moon-road-lyrics', expect.anything());
    expect(lt.findLyricsTranslateSongs).not.toHaveBeenCalled();
    expect(stored.setSongTranslation.mock.calls[0][0].source).toBe('lyricstranslate');
  });

  it('the next English version is read when the first does not fit the song', async () => {
    lt.getTranslationLinks.mockResolvedValue([{ url: 'https://lt.test/t1', label: 'English' }, { url: 'https://lt.test/t2', label: 'English #2' }]);
    lt.getLyricsTranslatePage.mockImplementation(async (url: string) => page(url, url.endsWith('t2') ? MOON : [{ jp: '全然違う言葉', en: 'Other' }]));
    expect(await fetchTranslationForSong(1)).toMatchObject({ status: 'ok', url: 'https://lt.test/t2' });
  });

  it('a page that covers part of the song is compared with the other site, and the better one is kept', async () => {
    lt.getTranslationLinks.mockResolvedValue([{ url: 'https://lt.test/t1', label: 'English' }]);
    lt.getLyricsTranslatePage.mockImplementation(async (url: string) => page(url, [{ jp: '月が出た', en: 'The moon came out' }]));
    ccl.getCclPost.mockResolvedValue({ link: 'p', title: 'Blue Moon Road', columns: { japanese: [['月が出た', '海へ行こう']], translation: [['The moon came out', 'To the sea']] } });
    expect(await fetchTranslationForSong(1)).toMatchObject({ status: 'ok', source: 'ccl', matched: 3 });
  });

  it('the known post is next when LyricsTranslate has none; the search only when that is gone', async () => {
    lt.getTranslationLinks.mockRejectedValue(new SourceError('no-translation'));
    const post = { link: 'p', title: 'Blue Moon Road', columns: { japanese: [['月が出た', '海へ行こう']], translation: [['The moon came out', 'To the sea']] } };
    ccl.getCclPost.mockResolvedValue(post);
    expect(await fetchTranslationForSong(1)).toMatchObject({ status: 'ok', source: 'ccl' });
    expect(ccl.getCclPost).toHaveBeenCalledWith(77, expect.anything());
    expect(ccl.findCclCandidates).not.toHaveBeenCalled();

    ccl.getCclPost.mockImplementation(async (id: number) => {
      if (id === 77) throw new SourceError('not-found');
      return post;
    });
    ccl.findCclCandidates.mockResolvedValue([{ id: 78, title: 'Blue Moon Road' }]);
    expect(await fetchTranslationForSong(1)).toMatchObject({ status: 'ok', source: 'ccl' });
  });

  it('a site that turns the known page away is not searched too', async () => {
    lt.getTranslationLinks.mockRejectedValue(new SourceError('bad-response'));
    ccl.getCclPost.mockRejectedValue(new SourceError('offline'));
    expect((await fetchTranslationForSong(1)).status).toBe('bad-response');
    expect(lt.findLyricsTranslateSongs).not.toHaveBeenCalled();
    expect(ccl.findCclCandidates).not.toHaveBeenCalled();
  });
});
