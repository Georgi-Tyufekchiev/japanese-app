import { describe, expect, it, vi } from 'vitest';

import { folderCopyName } from '@/utils/folderCopies';

import { writeDailyFolderCopy, type CopyFolder } from '../backupFolder';

vi.mock('wxt/browser', () => ({ browser: { runtime: { getManifest: () => ({ version: '0.8.0' }) }, storage: { local: {} } } }));

/** A folder in memory with the three calls a directory handle gives the copy. */
function fakeFolder(initial: Record<string, string> = {}) {
  const files = new Map(Object.entries(initial));
  const folder: CopyFolder & { files: Map<string, string>; opened: string[] } = {
    files,
    opened: [],
    async *values() {
      for (const name of [...files.keys()]) yield { kind: 'file', name };
      yield { kind: 'directory', name: 'a sub folder' };
    },
    async getFileHandle(name) {
      folder.opened.push(name);
      return {
        async createWritable() {
          let text = '';
          return {
            async write(data: string) {
              text += data;
            },
            // Only a closed stream puts the file in the folder.
            async close() {
              files.set(name, text);
            },
          };
        },
      };
    },
    async removeEntry(name) {
      files.delete(name);
    },
  };
  return folder;
}

const texts = async (missing: string[]) => Object.fromEntries(missing.map((kind) => [kind, `${kind} text`]));

describe('the daily copy to a folder', () => {
  it('writes both files on a day with none', async () => {
    const folder = fakeFolder();
    const result = await writeDailyFolderCopy(folder, '2026-11-09', texts);
    expect(result.written.sort()).toEqual(['kanjiapp-backup-2026-11-09.json', 'onigi-pc-2026-11-09.json']);
    expect(folder.files.get('onigi-pc-2026-11-09.json')).toBe('pc text');
    expect(folder.files.get('kanjiapp-backup-2026-11-09.json')).toBe('kanjiapp text');
  });

  it('does not write, and does not even build the texts, when the day has both', async () => {
    const folder = fakeFolder({ [folderCopyName('kanjiapp', '2026-11-09')]: 'a', [folderCopyName('pc', '2026-11-09')]: 'b' });
    const makeTexts = vi.fn(texts);
    const result = await writeDailyFolderCopy(folder, '2026-11-09', makeTexts);
    expect(makeTexts).not.toHaveBeenCalled();
    expect(result).toEqual({ written: [], pruned: [] });
    expect(folder.opened).toEqual([]);
  });

  it('writes only the one still missing', async () => {
    const folder = fakeFolder({ [folderCopyName('kanjiapp', '2026-11-09')]: 'already' });
    const makeTexts = vi.fn(texts);
    const result = await writeDailyFolderCopy(folder, '2026-11-09', makeTexts);
    expect(makeTexts).toHaveBeenCalledWith(['pc']);
    expect(result.written).toEqual(['onigi-pc-2026-11-09.json']);
    expect(folder.files.get('kanjiapp-backup-2026-11-09.json')).toBe('already');
  });

  it('keeps the newest week of each and leaves every other file alone', async () => {
    const days = Array.from({ length: 9 }, (_, i) => `2026-11-0${i + 1}`);
    const initial: Record<string, string> = { 'holiday.jpg': 'x', 'kanjiapp-backup-2026-01-01-09-00-00.json': 'by hand', 'onigi-pc-2026-01-01-0900.json': 'by hand' };
    for (const day of days) {
      initial[folderCopyName('kanjiapp', day)] = day;
      initial[folderCopyName('pc', day)] = day;
    }
    const folder = fakeFolder(initial);
    const result = await writeDailyFolderCopy(folder, '2026-11-10', texts);
    // Nine days were there; today makes ten of each; the three oldest of each go.
    expect(result.pruned).toHaveLength(6);
    expect(folder.files.has('kanjiapp-backup-2026-11-01.json')).toBe(false);
    expect(folder.files.has('onigi-pc-2026-11-03.json')).toBe(false);
    expect(folder.files.has('kanjiapp-backup-2026-11-04.json')).toBe(true);
    expect(folder.files.has('onigi-pc-2026-11-10.json')).toBe(true);
    for (const name of ['holiday.jpg', 'kanjiapp-backup-2026-01-01-09-00-00.json', 'onigi-pc-2026-01-01-0900.json']) expect(folder.files.has(name)).toBe(true);
  });

  it('leaves the folder as it was when building a text fails', async () => {
    const folder = fakeFolder({ 'holiday.jpg': 'x' });
    await expect(writeDailyFolderCopy(folder, '2026-11-09', async () => Promise.reject(new Error('no database')))).rejects.toThrow('no database');
    expect([...folder.files.keys()]).toEqual(['holiday.jpg']);
  });
});
