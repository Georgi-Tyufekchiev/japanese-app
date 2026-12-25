import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { contextKey as hintContext, hintsFit, profileKey, readHintFile, songKey as hintSong } from '@/utils/songHints';

const runtime = vi.hoisted(() => ({ sendMessage: vi.fn() }));
vi.mock('wxt/browser', () => ({ browser: { runtime: { id: 'onigi', ...runtime }, storage: { local: { get: async () => ({}) } } } }));

import vectors from '../../../../../scripts/japanese-quality/offline-vectors.json';
import type { LyricLine } from '../../../lyrics/types';
import { answerSongMessage } from '../background';
import { exportPrepared, usePrepared } from '../client';
import { songFileName } from '../fileName';
import { contextKey, songKey } from '../keys';
import { SONG_PREP_EXPORT_MESSAGE, type SongRequest } from '../messages';
import { resolveProfile } from '../profile';
import { ENGLISH, LINES, prepare, row, song, world } from './fakes';

/** The phone file of a prepared song. Lines are made up. */

const [first, second, third] = LINES;
/** A repeated chorus, a line with the source's own English, and one that will be withheld. */
const texts = [first, second, first, third, LINES[3]];
const request: SongRequest = { source: 'lrclib:7', rows: texts.map((t) => row(t, t === third ? 'My own words for the shoes.' : null)) };

async function prepared() {
  const w = world();
  w.server.answer = (target) => (target === second ? 'Three more [stops].' : ENGLISH[target]);
  await prepare(w.jobs, request);
  return w;
}

afterEach(() => vi.unstubAllGlobals());

describe('the two sides’ identities', () => {
  it('hash the shared vectors alike', async () => {
    for (const s of vectors.songs) {
      expect(hintSong(s.source, s.lines), s.name).toBe(await songKey(s.source, s.lines));
      for (let i = 0; i < s.lines.length; i++) expect(hintContext(s.lines, i), s.name).toBe(await contextKey(s.lines, i));
    }
  });

  it('name a profile alike', async () => {
    const w = world();
    const resolved = await resolveProfile(w.settings, w.ollama, 1);
    if (!('profile' in resolved)) throw new Error('no profile');
    expect(profileKey({ ...resolved.profile, think: false })).toBe(resolved.profile.key);
  });
});

describe('exporting a song', () => {
  it('writes exactly the status rows, and no lyrics or human English', async () => {
    const w = await prepared();
    const status = await w.jobs.status(request);
    expect(status.rows.map((r) => r.index)).toEqual([0, 2, 4]);

    const text = (await w.jobs.exportFile(request))!;
    const file = readHintFile(text);
    expect(file.source).toBe('lrclib:7');
    expect(file.pack.rows.map(({ index, english }) => ({ index, english }))).toEqual(status.rows);
    expect(hintsFit(file, texts)).toBe(true);
    for (const line of texts) expect(text).not.toContain(line);
    expect(text).not.toContain('My own words');
    expect(text).not.toContain('[stops]');
  });

  it('drops a row that has got English of its own since', async () => {
    const w = await prepared();
    const now = { ...request, rows: request.rows.map((r, i) => (i === 4 ? { ...r, english: 'Mine now.' } : r)) };
    const text = (await w.jobs.exportFile(now))!;
    expect(readHintFile(text).pack.rows.map((r) => r.index)).toEqual([0, 2]);
    expect(text).not.toContain('Mine now');
  });

  it('asks Ollama nothing and writes nothing', async () => {
    const w = await prepared();
    const paths = w.server.paths.length;
    const writes = (['claim', 'updateJob', 'commitItem', 'stage', 'publish', 'removeSong', 'cleanup'] as const).map((name) => vi.spyOn(w.store, name));
    expect(await w.jobs.exportFile(request)).not.toBeNull();
    expect(w.server.paths).toHaveLength(paths);
    for (const write of writes) expect(write).not.toHaveBeenCalled();
  });

  it('keeps the revision’s own profile after the model setting changes', async () => {
    const w = await prepared();
    const before = readHintFile((await w.jobs.exportFile(request))!);
    w.settings.model = 'gemma4:e4b';
    w.settings.threads += 1;
    const after = readHintFile((await w.jobs.exportFile(request))!);
    expect(after.profile).toEqual(before.profile);
    expect(after.profile.model).not.toBe('gemma4:e4b');
    expect(after.pack.profile).toBe(before.pack.profile);
  });

  it('is null with the AI off, nothing prepared, other lyrics or no storage', async () => {
    const w = await prepared();
    expect(await w.jobs.exportFile(song(['別の歌の行だよ']))).toBeNull();
    w.settings.enabled = false;
    expect(await w.jobs.exportFile(request)).toBeNull();
    w.settings.enabled = true;
    vi.spyOn(w.store, 'profile').mockResolvedValueOnce(null);
    expect(await w.jobs.exportFile(request)).toBeNull();
    vi.spyOn(w.store, 'read').mockRejectedValueOnce(new Error('gone'));
    expect(await w.jobs.exportFile(request)).toBeNull();
    expect(await world().jobs.exportFile(request)).toBeNull();
  });

  it('is heard only from our own song pages, with a sound request', async () => {
    vi.stubGlobal('indexedDB', new IDBFactory());
    const sender = { id: 'onigi', tab: {}, url: 'https://www.youtube.com/watch?v=x' };
    const message = { type: SONG_PREP_EXPORT_MESSAGE, ...request };
    expect(await answerSongMessage(message, { ...sender, id: 'other' })).toBeNull();
    expect(await answerSongMessage(message, { ...sender, url: 'https://example.com/' })).toBeNull();
    expect(await answerSongMessage({ ...message, source: 'youtube:7' }, sender)).toBeNull();
    // Heard: nothing is kept in this empty database.
    const answer = answerSongMessage(message, sender);
    expect(answer).toBeInstanceOf(Promise);
    expect(await answer).toBeNull();
  });
});

describe('the page’s side', () => {
  const lyrics: LyricLine[] = [{ startMs: 0, endMs: 1000, text: first }];
  const input = { source: 'lrclib:7', rows: [row(first)], lyrics, key: 'k' };

  beforeEach(() => {
    runtime.sendMessage.mockReset();
    usePrepared.setState({ lyrics, input });
  });

  it('sends the rows on screen and hands back the text', async () => {
    runtime.sendMessage.mockResolvedValue('file');
    expect(await exportPrepared()).toBe('file');
    expect(runtime.sendMessage).toHaveBeenCalledWith({ type: SONG_PREP_EXPORT_MESSAGE, source: input.source, rows: input.rows });
  });

  it('is null when the message is refused, or another song came meanwhile', async () => {
    runtime.sendMessage.mockRejectedValue(new Error('gone'));
    expect(await exportPrepared()).toBeNull();
    runtime.sendMessage.mockImplementation(async () => {
      usePrepared.setState({ lyrics: [], input: { ...input, lyrics: [] } });
      return 'file';
    });
    expect(await exportPrepared()).toBeNull();
  });
});

describe('the file’s name', () => {
  it.each([
    ['Blue bird', 'Blue bird'],
    ['a\\b/c:d*e?f"g<h>i|j', 'abcdefghij'],
    ['  ..Blue \t\n  bird\u0001 ..  ', 'Blue bird'],
    ['A / B', 'A B'],
    ['', 'song'],
    [' ...?*. ', 'song'],
    ['青い鳥　【公式】', '青い鳥 【公式】'],
    ['あ'.repeat(80), 'あ'.repeat(60)],
    ['𠮷'.repeat(61), '𠮷'.repeat(60)],
    [`${'a'.repeat(59)} b`, 'a'.repeat(59)],
  ])('%j', (title, kept) => {
    expect(songFileName(title)).toBe(`onigi-english-${kept}.json`);
  });
});
