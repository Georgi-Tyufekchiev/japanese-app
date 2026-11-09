import { browser } from 'wxt/browser';

import {
  changesBetween,
  loadSummary,
  mergeParts,
  parsePcFile,
  planIsEmpty,
  readParts,
  serializePcFile,
  writePlan,
  PC_FILE_MAX_BYTES,
  PcFileError,
  type PartChange,
  type PcParts,
} from './pcFile';
import { PC_STORAGE } from './pcStorage';
import { textKey } from '../subtitles/fileMemory';

/**
 * The browser side of the PC file (docs/pc-reader.md 6.2): reading what this PC keeps, by the registry, and writing what
 * a loaded file adds. The rules are in `pcFile.ts`; this only moves values in and out of storage.
 */

/** Where the values are. The extension's own storage in use; tests pass a memory one. */
export interface PcStorageIo {
  readChrome(): Promise<Record<string, unknown>>;
  setChrome(items: Record<string, unknown>): Promise<void>;
  removeChrome(keys: string[]): Promise<void>;
  readPage(): Record<string, string>;
  setPage(items: Record<string, string>): void;
}

const PAGE_PREFERENCE_KEYS = PC_STORAGE.filter((entry) => entry.area === 'page' && entry.kind === 'preference').map((entry) => entry.key);

export const browserIo: PcStorageIo = {
  readChrome: async () => (await browser.storage.local.get(null)) as Record<string, unknown>,
  setChrome: (items) => browser.storage.local.set(items),
  removeChrome: (keys) => browser.storage.local.remove(keys),
  readPage: () => {
    const values: Record<string, string> = {};
    for (const key of PAGE_PREFERENCE_KEYS) {
      try {
        const value = localStorage.getItem(key);
        if (value !== null) values[key] = value;
      } catch {
        // Page storage refused: those choices aren't carried.
      }
    }
    return values;
  },
  setPage: (items) => {
    for (const [key, value] of Object.entries(items)) {
      try {
        localStorage.setItem(key, value);
      } catch {
        // Not remembered; the choice simply starts as the default.
      }
    }
  },
};

/** What this PC holds now. */
export async function collectParts(io: PcStorageIo = browserIo): Promise<Partial<PcParts>> {
  return readParts(await io.readChrome(), io.readPage());
}

/** The PC file's text for now. */
export async function collectPcFile(io: PcStorageIo = browserIo, now: Date = new Date()): Promise<string> {
  return serializePcFile(await collectParts(io), now.toISOString(), browser.runtime.getManifest().version);
}

export interface LoadResult {
  changes: PartChange[];
  skipped: { part: string; reason: string }[];
  /** The line to show. */
  summary: string;
  /** Whether anything was written (the page should then read its stores again). */
  changed: boolean;
}

/**
 * Loads a PC file's text (or an old shop file's): merges it into what this PC holds and writes only what that changes.
 * Throws a plain message for a file that isn't one, and writes nothing.
 */
export async function loadPcFile(text: string, io: PcStorageIo = browserIo): Promise<LoadResult> {
  if (text.length >= PC_FILE_MAX_BYTES) throw new PcFileError('This file is too large to be an Onigi Reader file.');
  const incoming = parsePcFile(text);
  const before = await collectParts(io);
  const after = mergeParts(before, incoming.parts);
  const plan = writePlan(before, after);
  if (!planIsEmpty(plan)) {
    // Texts first: the list never says a file is there before it is.
    const texts = Object.fromEntries(Object.entries(plan.chromeSet).filter(([key]) => key.startsWith(textKey(''))));
    if (Object.keys(texts).length > 0) await io.setChrome(texts);
    await io.setChrome(Object.fromEntries(Object.entries(plan.chromeSet).filter(([key]) => !(key in texts))));
    if (plan.chromeRemove.length > 0) await io.removeChrome(plan.chromeRemove);
    io.setPage(plan.pageSet);
  }
  const changes = changesBetween(before, after);
  return {
    changes,
    skipped: incoming.skipped,
    summary: loadSummary(changes, incoming.skipped),
    changed: !planIsEmpty(plan),
  };
}
