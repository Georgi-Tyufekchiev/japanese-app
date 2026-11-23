import { describe, expect, it, vi } from 'vitest';

import { textKey } from '../../subtitles/fileMemory';
import { loadSummary, mergeParts, parsePcFile, PART_KEYS, PcFileError, readParts, serializePcFile, writePlan, type PcParts } from '../pcFile';
import { loadPcFile, type PcStorageIo } from '../pcFileStore';
import { findStoredKey, inPcFile } from '../pcStorage';

vi.mock('wxt/browser', () => ({
  browser: { runtime: { getManifest: () => ({ version: '0.8.0' }) }, storage: { local: {} } },
}));

/** A PC's storage in memory: chrome.storage.local and the Study page's localStorage. */
function fakeIo(chrome: Record<string, unknown> = {}, page: Record<string, string> = {}) {
  const io: PcStorageIo & { chrome: Record<string, unknown>; page: Record<string, string>; writes: number } = {
    chrome,
    page,
    writes: 0,
    readChrome: async () => structuredClone(io.chrome),
    setChrome: async (items) => {
      io.writes += 1;
      Object.assign(io.chrome, structuredClone(items));
    },
    removeChrome: async (keys) => {
      io.writes += 1;
      for (const key of keys) delete io.chrome[key];
    },
    readPage: () => ({ ...io.page }),
    setPage: (items) => {
      if (Object.keys(items).length > 0) io.writes += 1;
      Object.assign(io.page, items);
    },
  };
  return io;
}

/** A PC with something in every part. */
function fullStorage(): Record<string, unknown> {
  return {
    stats: { version: 1, days: { '2026-11-01': { known: 100, words: 300 }, '2026-11-02': { known: 104, words: 305 } } },
    watchLog: {
      version: 1,
      entries: {
        'youtube:abc': { site: 'youtube', videoId: 'abc', title: 'A video', show: 'A channel', seconds: { '2026-11-01': 600 }, words: 80, known: 50, firstAt: '2026-11-01T09:00:00.000Z', at: '2026-11-01T09:30:00.000Z' },
      },
    },
    'onigi-reader:lookups': { '1001': { n: 3, at: 5000 }, '1002': { n: 1, at: 6000 } },
    'onigi-reader:wordTally': { '1001': { 'youtube:abc': 4 }, '1003': { 'youtube:abc': 1, 'netflix:9': 2 } },
    'onigi-reader:grammarTally': { 'te-kara': { met: { 'youtube:abc': 6 }, opened: 2, at: 7000 }, 'tai-form': { met: { 'youtube:abc': 1, 'netflix:9': 3 }, opened: 0, at: 0 } },
    'onigi-reader:song-memory': [['youtube:song', { offsetMs: -400 }]],
    'onigi-reader:file-memory': [
      ['ep:file:one', { offsetMs: 250, name: 'one.srt', hasText: true }],
      ['show:file:a show', { offsetMs: 250 }],
    ],
    [textKey('ep:file:one')]: '1\n00:00:01,000 --> 00:00:02,000\nこんにちは\n',
    'onigi-reader:text-recent': [{ id: 't1', title: 'A text', text: '日本語の文', at: 9000, counts: { words: 3, known: 1, learning: 1 } }],
    daily: { day: '2026-11-02', auto: 2, levels: { hive: 4 }, relaxed: true },
    'onigi-reader:ai': { enabled: true, model: 'gemma4:e4b', threads: 8 },
    link: { enabled: true, address: '192.168.1.23' },
    'onigi-reader:enabled': false,
    'onigi-reader:english': true,
    'onigi-reader:furigana': 'all',
    'onigi-reader:panel': true,
    'onigi-reader:songs-panel': false,
    'onigi-reader:lyrics-on-video': false,
    'onigi-reader:clips': false,
    'onigi-reader:panel-width': 0.35,
    'onigi-reader:save:youtube:A channel': { myWords: true, showList: true, lists: ['Verbs', 7, ''], keepLine: true },
    // An older choice, with list ids.
    'onigi-reader:save:netflix:A show': { myWords: false, showList: true, listIds: [7, 9] },
    // Not carried:
    linkStatus: { state: 'connected', message: null, lastSyncAt: '2026-11-02T00:00:00.000Z' },
    'onigi-reader:lrclib': { cache: 1 },
    'onigi-reader:ai:gemma4:e4b:3:こんにちは': 'Hello',
    [textKey('ep:file:orphan')]: 'a text whose entry has left the list',
  };
}

const fullPage = (): Record<string, string> => ({
  'onigi-reader:theme': 'dark',
  'onigi.garden.sound': 'on',
  // Old values of the garden: left behind on this PC, never carried.
  'onigi.garden.mode': 'list',
  'onigi.garden.camera': '{"x":3}',
});

const now = new Date('2026-11-09T08:00:00.000Z');

describe('the PC file', () => {
  it('carries history and choices, and nothing that is a cache or transient', () => {
    const parts = readParts(fullStorage(), fullPage());
    expect(Object.keys(parts).sort()).toEqual(
      ['fileMemory', 'fileTexts', 'grammarTally', 'lookups', 'pagePreferences', 'preferences', 'recentTexts', 'songMemory', 'stats', 'watchLog', 'wordTally'].sort(),
    );
    const prefKeys = Object.keys(parts.preferences ?? {});
    expect(prefKeys).not.toContain('linkStatus');
    expect(prefKeys).not.toContain('onigi-reader:lrclib');
    expect(prefKeys.every((key) => findStoredKey('chrome', key) && inPcFile(findStoredKey('chrome', key)!))).toBe(true);
    // The orphan text and the old garden values are left out; the text of an entry in the list is kept.
    expect(Object.keys(parts.fileTexts ?? {})).toEqual(['ep:file:one']);
    expect(parts.pagePreferences).toEqual({ 'onigi-reader:theme': 'dark', 'onigi.garden.sound': 'on' });
    // A saved-words choice keeps what it ticked, its lists by name (an odd name is left out); an older choice's list
    // ids are not carried, as they belong to one device.
    expect(parts.preferences?.['onigi-reader:save:youtube:A channel']).toEqual({ myWords: true, showList: true, lists: ['Verbs'], keepLine: true });
    expect(parts.preferences?.['onigi-reader:save:netflix:A show']).toEqual({ myWords: false, showList: true, lists: [] });
  });

  it('keeps its storage keys in the registry as history', () => {
    for (const key of Object.values(PART_KEYS)) expect(findStoredKey('chrome', key)?.kind).toBe('history');
    // The shop is gone: its key is no longer in the registry.
    expect(findStoredKey('chrome', 'shop')).toBeUndefined();
    expect(findStoredKey('chrome', textKey('x'))?.kind).toBe('history');
  });

  it('round-trips: a fresh PC loading the file holds what the first held', async () => {
    const first = fakeIo(fullStorage(), fullPage());
    const text = serializePcFile(readParts(await first.readChrome(), first.readPage()), now.toISOString(), '0.8.0');
    expect(JSON.parse(text)).toMatchObject({ format: 'onigi-pc', version: 1, readerVersion: '0.8.0' });

    const fresh = fakeIo();
    const result = await loadPcFile(text, fresh);
    expect(result.changed).toBe(true);
    expect(result.skipped).toEqual([]);
    expect(readParts(fresh.chrome, fresh.page)).toEqual(readParts(first.chrome, first.page));
    // The subtitle file's text came back under its own key, and the orphan did not.
    expect(fresh.chrome[textKey('ep:file:one')]).toBe(first.chrome[textKey('ep:file:one')]);
    expect(fresh.chrome[textKey('ep:file:orphan')]).toBeUndefined();
    expect(fresh.chrome.linkStatus).toBeUndefined();
  });

  it('loading the same file twice changes nothing', async () => {
    const first = fakeIo(fullStorage(), fullPage());
    const text = serializePcFile(readParts(first.chrome, first.page), now.toISOString(), '0.8.0');
    const fresh = fakeIo({ 'onigi-reader:lookups': { '1001': { n: 1, at: 1 }, '2000': { n: 2, at: 2 } } });
    await loadPcFile(text, fresh);
    const afterOnce = structuredClone(fresh.chrome);
    const writes = fresh.writes;
    const again = await loadPcFile(text, fresh);
    expect(again.changed).toBe(false);
    expect(again.summary).toBe('Nothing new in this file.');
    expect(fresh.writes).toBe(writes);
    expect(fresh.chrome).toEqual(afterOnce);
  });

  it('merging is idempotent for every part, with the caps in play', () => {
    const a = readParts(fullStorage(), fullPage());
    const b: Partial<PcParts> = {
      ...a,
      stats: { version: 1, days: { '2026-11-02': { known: 1, words: 1 }, '2026-11-03': { known: 110, words: 310 } } },
      lookups: { '1001': { n: 9, at: 1 }, '3000': { n: 2, at: 9 } },
      songMemory: Array.from({ length: 100 }, (_, i) => [`song:${i}`, { offsetMs: i }] as [string, { offsetMs: number }]),
    };
    const once = mergeParts(a, b);
    expect(mergeParts(once, b)).toEqual(once);
    expect(mergeParts(once, a)).toEqual(once);
    expect(once.songMemory).toHaveLength(80);
    // The grammar tally on its own: the same file again, or the other side first, gives the same tally.
    const g1: Partial<PcParts> = { grammarTally: { 'te-kara': { met: { 'youtube:a': 3 }, opened: 1, at: 10 }, 'tai-form': { met: { 'song:b': 2 }, opened: 0, at: 0 } } };
    const g2: Partial<PcParts> = { grammarTally: { 'te-kara': { met: { 'youtube:a': 1, 'youtube:c': 4 }, opened: 3, at: 5 }, 'nai-form': { met: {}, opened: 2, at: 8 } } };
    const g = mergeParts(g1, g2);
    expect(mergeParts(g, g2)).toEqual(g);
    expect(mergeParts(g, g1)).toEqual(g);
    expect(mergeParts(g2, g1)).toEqual(g);
    expect(g.grammarTally?.['te-kara']).toEqual({ met: { 'youtube:a': 3, 'youtube:c': 4 }, opened: 3, at: 10 });
    // This PC's own entry is still there after the incoming ones filled the list.
    expect(once.songMemory?.at(-1)).toEqual(['youtube:song', { offsetMs: -400 }]);
  });

  it('never takes anything away, and on a clash this PC wins where it should', () => {
    const local = readParts(fullStorage(), fullPage());
    const incoming: Partial<PcParts> = {
      stats: { version: 1, days: { '2026-11-02': { known: 1, words: 1 }, '2026-11-03': { known: 110, words: 310 } } },
      lookups: { '1001': { n: 9, at: 1 }, '1002': { n: 0 + 1, at: 99999 } },
      wordTally: { '1001': { 'youtube:abc': 2, 'youtube:def': 5 } },
      grammarTally: {
        'te-kara': { met: { 'youtube:abc': 2, 'youtube:def': 5 }, opened: 5, at: 3000 },
        'new-pattern': { met: { 'song:s': 1 }, opened: 0, at: 0 },
      },
      recentTexts: [{ id: 't1', title: 'Older', text: 'older', at: 100, counts: null }, { id: 't2', title: 'Other', text: 'other', at: 50, counts: null }],
      preferences: { 'onigi-reader:enabled': true, 'onigi-reader:english': false, 'onigi-reader:panel': false, daily: { day: '2020-01-01', auto: 5, levels: {}, relaxed: false } },
      pagePreferences: { 'onigi-reader:theme': 'light', 'onigi.garden.sound': 'off' },
    };
    const merged = mergeParts(local, incoming);
    // Stats: the days are the union, and a day both have keeps this PC's snapshot.
    expect(merged.stats?.days['2026-11-02']).toEqual({ known: 104, words: 305 });
    expect(merged.stats?.days['2026-11-03']).toEqual({ known: 110, words: 310 });
    expect(Object.keys(merged.stats?.days ?? {})).toHaveLength(3);
    // Lookups: the larger count and the later time per word.
    expect(merged.lookups?.['1001']).toEqual({ n: 9, at: 5000 });
    expect(merged.lookups?.['1002']).toEqual({ n: 1, at: 99999 });
    // The tally: the larger count per source, and a source only the file has is added.
    expect(merged.wordTally?.['1001']).toEqual({ 'youtube:abc': 4, 'youtube:def': 5 });
    // The grammar tally: the larger count per source and the larger number of opens, the later opening, a pattern only the file has added.
    expect(merged.grammarTally?.['te-kara']).toEqual({ met: { 'youtube:abc': 6, 'youtube:def': 5 }, opened: 5, at: 7000 });
    expect(merged.grammarTally?.['tai-form']).toEqual({ met: { 'netflix:9': 3, 'youtube:abc': 1 }, opened: 0, at: 0 });
    expect(merged.grammarTally?.['new-pattern']).toEqual({ met: { 'song:s': 1 }, opened: 0, at: 0 });
    // Recent texts: both texts, the later opening of the same one.
    expect(merged.recentTexts?.map((item) => [item.id, item.title])).toEqual([['t1', 'A text'], ['t2', 'Other']]);
    // Choices are filled in only where this PC has none.
    expect(merged.preferences?.['onigi-reader:enabled']).toBe(false);
    expect(merged.preferences?.['onigi-reader:english']).toBe(true);
    expect((merged.preferences?.daily as { relaxed: boolean }).relaxed).toBe(true);
    expect(merged.pagePreferences?.['onigi-reader:theme']).toBe('dark');
    expect(merged.pagePreferences?.['onigi.garden.sound']).toBe('on');
  });

  it('merges the grammar tally from a file without taking anything away, and a second load writes nothing', async () => {
    const mine = { 'onigi-reader:grammarTally': { 'te-kara': { met: { 'youtube:abc': 6, 'song:mine': 2 }, opened: 4, at: 9000 } } };
    const file = serializePcFile(
      { grammarTally: { 'te-kara': { met: { 'youtube:abc': 9 }, opened: 1, at: 100 }, 'tai-form': { met: { 'netflix:9': 3 }, opened: 0, at: 0 } } },
      now.toISOString(),
      '0.10.0',
    );
    const io = fakeIo(structuredClone(mine));
    const first = await loadPcFile(file, io);
    expect(first.changed).toBe(true);
    expect(first.summary).toContain('1 pattern met in videos');
    expect(io.chrome['onigi-reader:grammarTally']).toEqual({
      'te-kara': { met: { 'song:mine': 2, 'youtube:abc': 9 }, opened: 4, at: 9000 },
      'tai-form': { met: { 'netflix:9': 3 }, opened: 0, at: 0 },
    });
    const writes = io.writes;
    expect((await loadPcFile(file, io)).changed).toBe(false);
    expect(io.writes).toBe(writes);
  });

  it('drops a damaged grammar tally entry and refuses a tally that is not one', () => {
    const parsed = parsePcFile(
      JSON.stringify({
        format: 'onigi-pc',
        version: 1,
        parts: { grammarTally: { 'te-kara': { met: { a: 2, b: 'x', c: 0 }, opened: -1 }, 'Bad Id!': { met: { a: 1 } }, empty: { met: {}, opened: 0 } } },
      }),
    );
    expect(parsed.parts.grammarTally).toEqual({ 'te-kara': { met: { a: 2 }, opened: 0, at: 0 } });
    expect(parsePcFile(JSON.stringify({ format: 'onigi-pc', version: 1, parts: { grammarTally: [1] } })).skipped.map((x) => x.part)).toEqual(['grammarTally']);
  });

  it('adds a choice this PC does not have, and nothing else is written when nothing is new', () => {
    const local = readParts({ 'onigi-reader:english': true }, {});
    const incoming: Partial<PcParts> = { preferences: { 'onigi-reader:english': false, 'onigi-reader:panel': true } };
    const plan = writePlan(local, mergeParts(local, incoming));
    expect(plan.chromeSet).toEqual({ 'onigi-reader:panel': true });
    expect(plan.chromeRemove).toEqual([]);
    const none = writePlan(local, mergeParts(local, { preferences: { 'onigi-reader:english': false } }));
    expect(none).toEqual({ chromeSet: {}, chromeRemove: [], pageSet: {} });
  });

  it('merges the watch log by the larger seconds and the later reading', () => {
    const entry = (seconds: Record<string, number>, words: number, known: number, at: string) => ({
      site: 'youtube', videoId: 'abc', title: 'A video', show: null, seconds, words, known, firstAt: '2026-11-01T09:00:00.000Z', at,
    });
    const local = { watchLog: { version: 1 as const, entries: { 'youtube:abc': entry({ d1: 100, d2: 50 }, 80, 40, '2026-11-02T00:00:00.000Z') } } };
    const incoming = { watchLog: { version: 1 as const, entries: { 'youtube:abc': entry({ d1: 300, d3: 10 }, 80, 70, '2026-11-05T00:00:00.000Z'), 'youtube:new': { ...entry({}, 1, 1, '2026-11-05T00:00:00.000Z'), videoId: 'new' } } } };
    const merged = mergeParts(local, incoming).watchLog!;
    expect(merged.entries['youtube:abc'].seconds).toEqual({ d1: 300, d2: 50, d3: 10 });
    expect(merged.entries['youtube:abc'].known).toBe(70);
    expect(Object.keys(merged.entries)).toHaveLength(2);
  });

  it('keeps a subtitle file only while its entry is in the list', () => {
    const local = readParts({ 'onigi-reader:file-memory': [['ep:a', { name: 'a.srt', hasText: true }]], [textKey('ep:a')]: 'A' }, {});
    const incoming = readParts(
      { 'onigi-reader:file-memory': [['ep:b', { name: 'b.srt', hasText: true }], ['ep:a', { name: 'other.srt', hasText: true }]], [textKey('ep:b')]: 'B', [textKey('ep:a')]: 'OTHER' },
      {},
    );
    const merged = mergeParts(local, incoming);
    expect(merged.fileMemory?.map(([key]) => key)).toEqual(['ep:b', 'ep:a']);
    // This PC's file for the episode both have; the new one's text comes with its entry.
    expect(merged.fileTexts).toEqual({ 'ep:a': 'A', 'ep:b': 'B' });
  });

  it('removes the texts of entries that left the list', () => {
    const before = { fileTexts: { 'ep:a': 'A', 'ep:gone': 'G' } };
    const after = { fileTexts: { 'ep:a': 'A' } };
    expect(writePlan(before, after).chromeRemove).toEqual([textKey('ep:gone')]);
  });
});

describe('reading a PC file', () => {
  it('reads an old shop file as a file with nothing to load, since the shop is gone', async () => {
    const old = JSON.stringify({ format: 'onigi-shop', version: 1, purchases: [{ item: 'tama-tenugui', price: 100, at: '2026-10-01T00:00:00.000Z' }] });
    const parsed = parsePcFile(old);
    expect(parsed.fromShopFile).toBe(true);
    expect(parsed.parts).toEqual({});

    const io = fakeIo();
    const result = await loadPcFile(old, io);
    expect(result.changed).toBe(false);
    expect(io.writes).toBe(0);
  });

  it('refuses what is not an Onigi Reader file and writes nothing', async () => {
    const io = fakeIo(fullStorage());
    for (const text of ['not json', '{"hello":"world"}', '[]', JSON.stringify({ format: 'kanjiapp-backup', version: 14 })]) {
      await expect(loadPcFile(text, io)).rejects.toBeInstanceOf(PcFileError);
    }
    await expect(loadPcFile(JSON.stringify({ format: 'onigi-pc', version: 2, parts: {} }), io)).rejects.toThrow('newer Onigi Reader');
    await expect(loadPcFile(JSON.stringify({ format: 'onigi-pc', parts: {} }), io)).rejects.toThrow('no version');
    expect(io.writes).toBe(0);
  });

  it('skips a damaged part, reports it, and still loads the others', async () => {
    const text = JSON.stringify({
      format: 'onigi-pc',
      version: 1,
      parts: {
        shop: { version: 1, purchases: [] },
        stats: { version: 1, days: { '2026-11-01': { known: 1, words: 2 }, 'not a day': { known: 1, words: 1 } } },
        lookups: [1, 2, 3],
        songMemory: [['youtube:s', { offsetMs: 100 }]],
        aFutureThing: { whatever: true },
      },
    });
    const parsed = parsePcFile(text);
    // An old file's shop part is a part this build does not know: ignored, not reported as damaged.
    expect(parsed.skipped.map((s) => s.part)).toEqual(['lookups']);
    expect(Object.keys(parsed.parts).sort()).toEqual(['songMemory', 'stats']);
    expect(parsed.parts.stats?.days).toEqual({ '2026-11-01': { known: 1, words: 2 } });

    const io = fakeIo();
    const result = await loadPcFile(text, io);
    expect(result.summary).toContain('Left out because they were damaged: looked-up words.');
    expect(io.chrome.stats).toBeDefined();
    expect(io.chrome.shop).toBeUndefined();
  });

  it('keeps a secret out whatever the file says', () => {
    const parsed = parsePcFile(
      JSON.stringify({ format: 'onigi-pc', version: 1, parts: { preferences: { jimakuKey: 'secret', 'onigi-reader:ai:model:3:text': 'cache', 'onigi-reader:english': true } } }),
    );
    expect(parsed.parts.preferences).toEqual({ 'onigi-reader:english': true });
  });

  it('refuses odd values of a choice', () => {
    const parsed = parsePcFile(
      JSON.stringify({
        format: 'onigi-pc',
        version: 1,
        parts: { preferences: { 'onigi-reader:furigana': 'sometimes', 'onigi-reader:panel': 'yes', 'onigi-reader:panel-width': 'wide', 'onigi-reader:save:x': { myWords: 'maybe' } }, pagePreferences: { 'onigi-reader:theme': 'purple', 'onigi.garden.mode': 'scroll', 'onigi.garden.sound': 'loud' } },
      }),
    );
    expect(parsed.parts.preferences).toEqual({});
    expect(parsed.parts.pagePreferences).toEqual({});
  });
});

describe('the width of the panels (P9)', () => {
  it('is carried as a preference and brought into 20% to 50% when it is read', () => {
    const read = (width: unknown) =>
      parsePcFile(JSON.stringify({ format: 'onigi-pc', version: 1, parts: { preferences: { 'onigi-reader:panel-width': width } } })).parts.preferences;
    expect(read(0.35)).toEqual({ 'onigi-reader:panel-width': 0.35 });
    expect(read(0.9)).toEqual({ 'onigi-reader:panel-width': 0.5 });
    expect(read(0.01)).toEqual({ 'onigi-reader:panel-width': 0.2 });
    expect(read(null)).toEqual({});
  });
});

describe('the load summary', () => {
  it('names what was added without repeating the part', () => {
    const text = loadSummary(
      [
        { part: 'wordTally', added: 984 },
        { part: 'preferences', added: 7 },
        { part: 'watchLog', added: 1 },
        { part: 'stats', added: 0 },
      ],
      [],
    );
    expect(text).toBe('Added 984 words met in videos, 7 settings, 1 video in the watch log. Updated Stats history.');
  });
});
