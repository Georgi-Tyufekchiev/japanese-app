import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { findStoredKey, inPcFile } from '../../../data/pcStorage';

/** Prepared English is a layer of the lyrics panel: nothing that grades, saves or writes a file may see it. */
const root = resolve(import.meta.dirname, '../../../..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' || name === 'node_modules' ? [] : sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}
const files = [...sources(join(root, 'src')), ...sources(join(root, 'entrypoints'))].map((path) => ({
  name: relative(root, path).replace(/\\/g, '/'),
  text: readFileSync(path, 'utf8'),
}));
const IMPORTS = /from '[^']*(?:\/song\/|ai\/song)[^']*'|import\('[^']*\/song\/[^']*'\)/;
const AI_SONG = /ai\/song|onigi-reader-song-prep|SongPrep|usePrepared/;

describe('prepared English stays in its layer', () => {
  // The offscreen document holds the queue of the songs the phone asked for; it only passes their files on.
  it('only the lyrics panel, the background script and the phone’s queue import src/ai/song', () => {
    const outside = files.filter((f) => !f.name.startsWith('src/ai/song/') && IMPORTS.test(f.text) && /ai\/song|\.\/song\//.test(f.text));
    expect(outside.map((f) => f.name).sort()).toEqual(['entrypoints/background.ts', 'entrypoints/offscreen/main.ts', 'src/lyrics/LyricsPanel.tsx']);
  });

  it('nothing that grades, saves, syncs or writes the PC file refers to it', () => {
    const guarded = /^src\/(study|daily|link|db)\/|^src\/data\/pcFile|^src\/overlay\/(save|senseFit|store|track)\.ts$/;
    const watched = files.filter((f) => guarded.test(f.name));
    expect(watched.length).toBeGreaterThan(20);
    expect(watched.filter((f) => AI_SONG.test(f.text)).map((f) => f.name)).toEqual([]);
  });

  it('its storage is a cache, never in the PC file', () => {
    const entry = findStoredKey('indexeddb', 'onigi-reader-song-prep')!;
    expect(entry.kind).toBe('cache');
    expect(inPcFile(entry)).toBe(false);
  });
});
