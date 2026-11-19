import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { findStoredKey, inPcFile, PC_STORAGE, type StorageArea } from '../pcStorage';

/** Every storage key literal in the reader's source must be in the registry, so a new key can't miss the PC file. */
const ROOT = resolve(import.meta.dirname, '../../..');

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' || entry.name === 'node_modules' ? [] : sources(path);
    return /\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts') ? [path] : [];
  });
}

interface Found {
  area: StorageArea;
  key: string;
  file: string;
  /** The literal ends where a `${…}` starts. */
  open: boolean;
}

/** The key's literal part: up to a `${`, with whether more follows. */
function literal(text: string): { key: string; open: boolean } {
  const cut = text.indexOf('${');
  return cut === -1 ? { key: text, open: false } : { key: text.slice(0, cut), open: true };
}

function scan(): Found[] {
  const found: Found[] = [];
  for (const path of [...sources(join(ROOT, 'src')), ...sources(join(ROOT, 'entrypoints'))]) {
    const file = relative(ROOT, path).replaceAll('\\', '/');
    if (file === 'src/data/pcStorage.ts') continue;
    const text = readFileSync(path, 'utf8');
    const add = (area: StorageArea, raw: string) => found.push({ area, file, ...literal(raw) });
    // `const KEY = 'x'`, `export const LOOKUPS_KEY = 'x'`; and a builder like `const textKey = (k) => `onigi-reader:x:${k}``,
    // which is a storage key only when it starts with the extension's own prefix (`episodeKey` is an entry in a list).
    for (const m of text.matchAll(/\b(?:const|let)\s+(\w*(?:KEY|Key)\w*)\s*=\s*(?:\([^)]*\)\s*=>\s*)?\s*([`'"])((?:(?!\2).)+)\2/g)) {
      if (/KEY/.test(m[1]) || /^onigi/.test(m[3])) add('chrome', m[3]);
    }
    for (const m of text.matchAll(/createMemoryStore\(\s*'([^']+)'/g)) add('chrome', m[1]);
    for (const m of text.matchAll(/storage\.local\.(?:get|set|remove)\(\s*'([^']+)'/g)) add('chrome', m[1]);
    for (const m of text.matchAll(/(?:localStorage|sessionStorage)\.(?:get|set|remove)Item\(\s*'([^']+)'/g)) add('page', m[1]);
    for (const m of text.matchAll(/\bconst\s+CLIPS_DIR\s*=\s*'([^']+)'/g)) add('opfs', m[1]);
    for (const m of text.matchAll(/indexedDB\.open\(\s*'([^']+)'/g)) add('indexeddb', m[1]);
    for (const m of text.matchAll(/\bconst\s+(?:DB|DB_NAME)\s*=\s*'([^']+)'/g)) add('indexeddb', m[1]);
  }
  return found;
}

describe('the PC storage registry', () => {
  // A key built wholly at runtime (`${key}`) is named where its callers define it.
  const found = scan().filter((f) => f.key !== '');

  it('finds the keys the source uses (the scan itself works)', () => {
    const keys = found.map((f) => f.key);
    for (const key of ['stats', 'watchLog', 'link', 'daily', 'onigi-reader:lookups', 'onigi-reader:file-memory', 'onigi-reader:text-recent']) {
      expect(keys).toContain(key);
    }
    expect(keys).toContain('onigi-reader:theme');
    expect(found.some((f) => f.area === 'indexeddb')).toBe(true);
    expect(found.some((f) => f.area === 'opfs' && f.key === 'clips')).toBe(true);
  });

  it('lists every key the source stores', () => {
    const missing = found
      .filter((f) => !findStoredKey(f.area, f.key) && !(f.area === 'chrome' && findStoredKey('page', f.key)))
      .map((f) => `${f.area} ${f.key} (${f.file})`);
    expect(missing).toEqual([]);
  });

  it('has a prefix wherever the source builds a key', () => {
    for (const f of found.filter((g) => g.open)) {
      const entry = findStoredKey(f.area, f.key) ?? findStoredKey('page', f.key);
      expect(entry?.prefix, `${f.key} (${f.file}) is built at runtime, so it needs a prefix entry`).toBe(true);
    }
  });

  it('lists no key twice', () => {
    const ids = PC_STORAGE.map((e) => `${e.area} ${e.key}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps recordings out of the PC file', () => {
    expect(PC_STORAGE.filter((e) => e.kind === 'recording' && inPcFile(e))).toEqual([]);
  });

  it('never puts a secret in the file', () => {
    expect(PC_STORAGE.filter((e) => e.kind === 'secret' && inPcFile(e))).toEqual([]);
  });
});
