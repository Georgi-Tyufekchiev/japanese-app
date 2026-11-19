import { describe, expect, it } from 'vitest';

import { savedLineKey } from '@/utils/savedLines';

import { fromBase64, toBase64 } from '../base64';
import { clipFileName, clipNames, deleteClip, hasClip, isClipFileName, isWebm, pruneClips, readClip, writeClip } from '../clipStore';
import { fakeDirectory } from './fakeDirectory';

const webm = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3]);
const line = { sourceKind: 'youtube' as const, sourceRef: 'abcdefghijk', startMs: 1000, wordId: null, text: '昨日は映画を見た。' };
const key = savedLineKey(line);

describe('clip file names', () => {
  it('are 16 hex digits and .webm, the same for a key every time and different between keys', () => {
    const name = clipFileName(key);
    expect(isClipFileName(name)).toBe(true);
    expect(clipFileName(key)).toBe(name);
    expect(clipFileName(savedLineKey({ ...line, startMs: 1001 }))).not.toBe(name);
    expect(clipFileName(savedLineKey({ ...line, wordId: 1001 }))).not.toBe(name);
  });

  it('are the same for a key with characters a file cannot have', () => {
    const odd = savedLineKey({ ...line, sourceRef: 'https://example.com/a?b=1&c=%E3' });
    expect(isClipFileName(clipFileName(odd))).toBe(true);
  });

  it('are the only names the store lists or touches', () => {
    expect(isClipFileName('notes.txt')).toBe(false);
    expect(isClipFileName('0123456789abcdef.webm.crdownload')).toBe(false);
    expect(isClipFileName('../0123456789abcdef.webm')).toBe(false);
  });
});

describe('the clip store', () => {
  it('writes a clip, reads it back, and says whether a line has one', async () => {
    const dir = fakeDirectory();
    expect(await hasClip(dir, key)).toBe(false);
    expect(await readClip(dir, key)).toBeNull();
    await writeClip(dir, key, webm);
    expect(await hasClip(dir, key)).toBe(true);
    expect([...(await readClip(dir, key))!]).toEqual([...webm]);
    expect(await clipNames(dir)).toEqual([clipFileName(key)]);
  });

  it('replaces a clip recorded again and deletes one, even when there is none', async () => {
    const dir = fakeDirectory();
    await writeClip(dir, key, webm);
    await writeClip(dir, key, new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 9]));
    expect([...(await readClip(dir, key))!].at(-1)).toBe(9);
    await deleteClip(dir, key);
    await deleteClip(dir, key);
    expect(await hasClip(dir, key)).toBe(false);
  });

  it('prunes the clips of lines that are gone, leaving young ones and other files', async () => {
    const dir = fakeDirectory();
    const gone = savedLineKey({ ...line, startMs: 5000 });
    const fresh = savedLineKey({ ...line, startMs: 9000 });
    await writeClip(dir, key, webm);
    await writeClip(dir, gone, webm);
    dir.clock.now = 10_000_000;
    await writeClip(dir, fresh, webm);
    dir.files.set('keep-me.txt', { bytes: webm, lastModified: 0 });
    expect(await pruneClips(dir, [key], 10_000_000 + 1000)).toBe(1);
    expect(await hasClip(dir, key)).toBe(true);
    expect(await hasClip(dir, gone)).toBe(false);
    expect(await hasClip(dir, fresh)).toBe(true);
    expect(dir.files.has('keep-me.txt')).toBe(true);
  });
});

describe('what a clip is', () => {
  it('is WebM only', () => {
    expect(isWebm(webm)).toBe(true);
    expect(isWebm(new TextEncoder().encode('<html><script>alert(1)</script>'))).toBe(false);
    expect(isWebm(new Uint8Array())).toBe(false);
  });

  it('survives base64', () => {
    const bytes = Uint8Array.from({ length: 70_000 }, (_, i) => (i * 7) % 256);
    expect([...fromBase64(toBase64(bytes))]).toEqual([...bytes]);
  });
});
