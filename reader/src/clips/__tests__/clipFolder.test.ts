import { describe, expect, it } from 'vitest';

import { copyNewClips } from '../clipFolder';
import { clipFileName, clipNames, writeClip } from '../clipStore';
import { fakeDirectory } from './fakeDirectory';

const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3]);

describe('the backup folder’s copy of the clips', () => {
  it('copies the clips the folder lacks, once, and takes nothing away', async () => {
    const pc = fakeDirectory();
    const folder = fakeDirectory();
    await writeClip(pc, 'a', webm);
    await writeClip(pc, 'b', webm);
    expect(await copyNewClips(pc, folder)).toBe(2);
    expect((await clipNames(folder)).sort()).toEqual([clipFileName('a'), clipFileName('b')].sort());
    // Later: one more on the PC, one deleted there.
    await writeClip(pc, 'c', webm);
    await pc.removeEntry(clipFileName('a'));
    expect(await copyNewClips(pc, folder)).toBe(1);
    expect(await clipNames(folder)).toHaveLength(3);
    expect(await copyNewClips(pc, folder)).toBe(0);
  });

  it('copies the bytes as they are and leaves other files in the folder alone', async () => {
    const pc = fakeDirectory();
    const folder = fakeDirectory();
    folder.files.set('notes.txt', { bytes: webm, lastModified: 0 });
    await writeClip(pc, 'a', webm);
    await copyNewClips(pc, folder);
    expect([...folder.files.get(clipFileName('a'))!.bytes]).toEqual([...webm]);
    expect(folder.files.has('notes.txt')).toBe(true);
  });
});
