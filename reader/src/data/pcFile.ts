import { readAiSettings } from '../ai/translate';
import { CLIP_SPEED_KEY, CLIP_SPEEDS } from '../clips/speed';
import { parseLinkSettings } from '../link/loop';
import { parsePrefs } from '../daily/prefs';
import { MEMORY_MAX, readEntriesWith, readSongMemory, type MemoryEntries, type SongMemory } from '../lyrics/memory';
import { GRAMMAR_MAX_PATTERNS, GRAMMAR_MAX_SOURCES, parseGrammarTally, timesMet, type GrammarTally } from '../overlay/grammarTally';
import { LOOKUPS_MAX_WORDS, type Lookups } from '../overlay/lookups';
import { clampShare, PANEL_WIDTH_KEY } from '../overlay/panelWidth';
import { FURIGANA_MODES } from '../overlay/store';
import { TALLY_MAX_SOURCES, TALLY_MAX_WORDS, tallyScore, type WordTally } from '../overlay/wordTally';
import { emptyStats, validateStats, type StatsState } from '../stats/statsFile';
import { MAX_ENTRIES, validateWatchLog, type WatchEntry, type WatchLog } from '../stats/watchLog';
import { FILE_MEMORY_MAX, FILE_TEXT_MAX, readFileMemory, textKey, type FileMemory } from '../subtitles/fileMemory';
import { isRecent, RECENT_MAX, TEXT_MAX_CHARS, type RecentText } from '../text/recent';
import { findStoredKey } from './pcStorage';

/**
 * The PC file (docs/pc-reader.md 6.2): everything Onigi Reader keeps on this PC outside user.db that is history or a
 * choice (`pcStorage.ts` says which), in one file the learner can keep, so removing the extension or changing PC loses
 * nothing. Pure: reading storage into parts, the file's text, the merge, and the plan of what to write. The browser
 * side is `pcFileStore.ts`.
 *
 * Loading merges and never takes anything away, and loading the same file twice changes nothing.
 */

export const PC_FILE_FORMAT = 'onigi-pc';
export const PC_FILE_VERSION = 1;
/** As large as a KanjiApp backup may be: saved subtitle files and texts can make the file several MB. */
export const PC_FILE_MAX_BYTES = 50 * 1024 * 1024;

export interface PcParts {
  stats: StatsState;
  watchLog: WatchLog;
  lookups: Lookups;
  wordTally: WordTally;
  grammarTally: GrammarTally;
  songMemory: MemoryEntries<SongMemory>;
  fileMemory: MemoryEntries<FileMemory>;
  /** The subtitle files' texts, by their entry's key; only those whose entry is in `fileMemory`. */
  fileTexts: Record<string, string>;
  recentTexts: RecentText[];
  /** `chrome.storage.local` choices, by key (`pcStorage.ts`, kind `preference`). */
  preferences: Record<string, unknown>;
  /** The Study page's localStorage choices, by key. */
  pagePreferences: Record<string, string>;
}
export type PartName = keyof PcParts;

export const PART_NAMES: readonly PartName[] = [
  'stats',
  'watchLog',
  'lookups',
  'wordTally',
  'grammarTally',
  'songMemory',
  'fileMemory',
  'fileTexts',
  'recentTexts',
  'preferences',
  'pagePreferences',
];

/** What each part is called in the learner's words, with the noun for one of its items. */
export const PART_LABELS: Record<PartName, { name: string; item: string; items: string }> = {
  stats: { name: 'Stats history', item: 'day of Stats history', items: 'days of Stats history' },
  watchLog: { name: 'the watch log', item: 'video in the watch log', items: 'videos in the watch log' },
  lookups: { name: 'looked-up words', item: 'looked-up word', items: 'looked-up words' },
  wordTally: { name: 'words met in videos', item: 'word met in videos', items: 'words met in videos' },
  grammarTally: { name: 'grammar met in videos', item: 'pattern met in videos', items: 'patterns met in videos' },
  songMemory: { name: 'song timings', item: 'song timing', items: 'song timings' },
  fileMemory: { name: 'subtitle file timings', item: 'episode timing', items: 'episode timings' },
  fileTexts: { name: 'subtitle files', item: 'subtitle file', items: 'subtitle files' },
  recentTexts: { name: 'recent texts', item: 'recent text', items: 'recent texts' },
  preferences: { name: 'settings', item: 'setting', items: 'settings' },
  pagePreferences: { name: 'page settings', item: 'page setting', items: 'page settings' },
};

export class PcFileError extends Error {}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------------------
// Reading each part: a damaged part throws; damaged items inside a part are dropped
// ---------------------------------------------------------------------------

function readLookups(raw: unknown): Lookups {
  if (!isRecord(raw)) throw new Error('not a list of looked-up words');
  const out: Lookups = {};
  for (const [id, entry] of Object.entries(raw)) {
    const e = entry as Partial<Lookups[string]> | null;
    if (/^\d+$/.test(id) && e && Number.isInteger(e.n) && e.n! >= 1 && typeof e.at === 'number' && Number.isFinite(e.at)) out[id] = { n: e.n!, at: e.at };
  }
  return out;
}

function readTally(raw: unknown): WordTally {
  if (!isRecord(raw)) throw new Error('not a tally of words');
  const out: WordTally = {};
  for (const [id, sources] of Object.entries(raw)) {
    if (!/^\d+$/.test(id) || !isRecord(sources)) continue;
    const kept: Record<string, number> = {};
    for (const [source, n] of Object.entries(sources)) if (typeof n === 'number' && Number.isInteger(n) && n >= 1) kept[source] = n;
    if (Object.keys(kept).length > 0) out[id] = kept;
  }
  return out;
}

function readList<T extends object>(raw: unknown, read: (value: unknown) => T, max: number): MemoryEntries<T> {
  if (!Array.isArray(raw)) throw new Error('not a list');
  // An entry that reads as empty has nothing the learner set: it is not kept.
  return readEntriesWith(raw, read, max).filter(([, value]) => Object.keys(value).length > 0);
}

function readFileTexts(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) throw new Error('not a list of files');
  const out: Record<string, string> = {};
  for (const [key, text] of Object.entries(raw)) {
    if (key.length <= 100 && typeof text === 'string' && text.trim() !== '' && text.length <= FILE_TEXT_MAX) out[key] = text;
  }
  return out;
}

function readRecentTexts(raw: unknown): RecentText[] {
  if (!Array.isArray(raw)) throw new Error('not a list of texts');
  return raw.filter(isRecent).filter((item) => item.text.length <= TEXT_MAX_CHARS).slice(0, RECENT_MAX);
}

/** At most this many lists in one saved-words choice (the api's own limit). */
const SAVE_LISTS_MAX = 500;
const LIST_NAME_MAX = 80;

/**
 * One saved-words choice. Its lists go by name, as lists meet when data merges; a name with no list on this PC is
 * dropped when the choice is used (`overlay/saveChoice.ts`). An older choice's list ids are not carried: an id belongs
 * to one device's database, so on another PC it could point at a different list.
 */
function readSaveChoice(raw: unknown): { myWords: boolean; showList: boolean; lists: string[]; keepLine?: boolean } | undefined {
  if (!isRecord(raw) || typeof raw.myWords !== 'boolean') return undefined;
  const lists = Array.isArray(raw.lists)
    ? raw.lists.filter((name): name is string => typeof name === 'string' && name.trim() !== '' && name.length <= LIST_NAME_MAX).slice(0, SAVE_LISTS_MAX)
    : [];
  return { myWords: raw.myWords, showList: raw.showList === true, lists, ...(raw.keepLine === true ? { keepLine: true } : {}) };
}

const BOOLEAN_PREFERENCES = new Set(['onigi-reader:enabled', 'onigi-reader:english', 'onigi-reader:panel', 'onigi-reader:songs-panel', 'onigi-reader:lyrics-on-video', 'onigi-reader:clips']);
const SAVE_PREFIX = 'onigi-reader:save:';

/** A `chrome.storage.local` choice as the PC file keeps it; undefined for a key that isn't one or a value that is odd. */
export function readPreference(key: string, value: unknown): unknown {
  const entry = findStoredKey('chrome', key);
  if (!entry || entry.kind !== 'preference' || key.length > 300) return undefined;
  if (key === 'daily') return parsePrefs(value) ?? undefined;
  if (key === 'onigi-reader:ai') return isRecord(value) ? readAiSettings(value) : undefined;
  if (key === 'link') return isRecord(value) ? parseLinkSettings(value) : undefined;
  if (BOOLEAN_PREFERENCES.has(key)) return typeof value === 'boolean' ? value : undefined;
  if (key === PANEL_WIDTH_KEY) return typeof value === 'number' && Number.isFinite(value) ? clampShare(value) : undefined;
  if (key === CLIP_SPEED_KEY) return (CLIP_SPEEDS as readonly unknown[]).includes(value) ? value : undefined;
  if (key === 'onigi-reader:furigana') return (FURIGANA_MODES as readonly unknown[]).includes(value) ? value : undefined;
  if (key.startsWith(SAVE_PREFIX)) return readSaveChoice(value);
  return undefined;
}

const PAGE_VALUES: Record<string, readonly string[]> = {
  'onigi-reader:theme': ['light', 'dark'],
  'onigi.garden.sound': ['on', 'off'],
};

function readPreferences(raw: unknown): Record<string, unknown> {
  if (!isRecord(raw)) throw new Error('not a list of settings');
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    const read = readPreference(key, value);
    if (read !== undefined) out[key] = read;
  }
  return out;
}

function readPagePreferences(raw: unknown): Record<string, string> {
  if (!isRecord(raw)) throw new Error('not a list of settings');
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw)) if (typeof value === 'string' && PAGE_VALUES[key]?.includes(value)) out[key] = value;
  return out;
}

const READERS: { [K in PartName]: (raw: unknown) => PcParts[K] } = {
  stats: validateStats,
  watchLog: validateWatchLog,
  lookups: readLookups,
  wordTally: readTally,
  grammarTally: parseGrammarTally,
  songMemory: (raw) => readList(raw, readSongMemory, MEMORY_MAX),
  fileMemory: (raw) => readList(raw, readFileMemory, FILE_MEMORY_MAX),
  fileTexts: readFileTexts,
  recentTexts: readRecentTexts,
  preferences: readPreferences,
  pagePreferences: readPagePreferences,
};

// ---------------------------------------------------------------------------
// The file
// ---------------------------------------------------------------------------

export interface PcFile {
  format: typeof PC_FILE_FORMAT;
  version: typeof PC_FILE_VERSION;
  exportedAt: string;
  /** The Onigi Reader that made the file. */
  readerVersion: string;
  parts: Partial<PcParts>;
}

export function serializePcFile(parts: Partial<PcParts>, exportedAt: string, readerVersion: string): string {
  const file: PcFile = { format: PC_FILE_FORMAT, version: PC_FILE_VERSION, exportedAt, readerVersion, parts };
  return JSON.stringify(file, null, 2);
}

export interface ParsedPcFile {
  parts: Partial<PcParts>;
  /** Parts that were in the file but damaged: the rest still load. */
  skipped: { part: string; reason: string }[];
  /** An old shop file (`onigi-shop`): the shop is gone, so it reads as a file with nothing to load. */
  fromShopFile: boolean;
}

/** The file's text as parts; refuses anything that isn't an Onigi Reader file, and skips a damaged part on its own. */
export function parsePcFile(text: string): ParsedPcFile {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new PcFileError('This is not an Onigi Reader file: it is not readable JSON.');
  }
  if (isRecord(parsed) && parsed.format === 'onigi-shop') {
    // The shop file of before the PC file: it held the shop alone, and the shop was removed, so there is nothing to load.
    return { parts: {}, skipped: [], fromShopFile: true };
  }
  if (!isRecord(parsed) || parsed.format !== PC_FILE_FORMAT) throw new PcFileError('This is not an Onigi Reader file.');
  if (typeof parsed.version !== 'number' || !Number.isInteger(parsed.version) || parsed.version < 1) {
    throw new PcFileError('This file has no version, so it cannot be read.');
  }
  if (parsed.version > PC_FILE_VERSION) throw new PcFileError('This file was made by a newer Onigi Reader. Update it first.');
  if (!isRecord(parsed.parts)) throw new PcFileError('This file holds nothing to load.');

  const parts: Record<string, unknown> = {};
  const skipped: ParsedPcFile['skipped'] = [];
  for (const [name, raw] of Object.entries(parsed.parts)) {
    if (!(PART_NAMES as readonly string[]).includes(name)) continue; // a newer file's part: this build doesn't know it
    try {
      parts[name] = (READERS[name as PartName] as (raw: unknown) => unknown)(raw);
    } catch (e) {
      skipped.push({ part: name, reason: e instanceof Error ? e.message : String(e) });
    }
  }
  return { parts: parts as Partial<PcParts>, skipped, fromShopFile: false };
}

// ---------------------------------------------------------------------------
// Storage <-> parts
// ---------------------------------------------------------------------------

export const PART_KEYS = {
  stats: 'stats',
  watchLog: 'watchLog',
  lookups: 'onigi-reader:lookups',
  wordTally: 'onigi-reader:wordTally',
  grammarTally: 'onigi-reader:grammarTally',
  songMemory: 'onigi-reader:song-memory',
  fileMemory: 'onigi-reader:file-memory',
  recentTexts: 'onigi-reader:text-recent',
} as const;
const FILE_TEXT_PREFIX = textKey('');

function tryRead<K extends PartName>(name: K, raw: unknown): PcParts[K] | undefined {
  if (raw === undefined || raw === null) return undefined;
  try {
    return READERS[name](raw) as PcParts[K];
  } catch {
    return undefined; // damaged on this PC: nothing to carry
  }
}

/** The parts held in storage: every chrome.storage.local key (`chrome`) and the Study page's localStorage values (`page`). */
export function readParts(chrome: Record<string, unknown>, page: Record<string, string>): Partial<PcParts> {
  const parts: Partial<PcParts> = {};
  const set = <K extends PartName>(name: K, value: PcParts[K] | undefined) => {
    if (value !== undefined) parts[name] = value;
  };
  set('stats', tryRead('stats', chrome[PART_KEYS.stats]));
  set('watchLog', tryRead('watchLog', chrome[PART_KEYS.watchLog]));
  set('lookups', tryRead('lookups', chrome[PART_KEYS.lookups]));
  set('wordTally', tryRead('wordTally', chrome[PART_KEYS.wordTally]));
  set('grammarTally', tryRead('grammarTally', chrome[PART_KEYS.grammarTally]));
  set('songMemory', tryRead('songMemory', chrome[PART_KEYS.songMemory]));
  set('fileMemory', tryRead('fileMemory', chrome[PART_KEYS.fileMemory]));
  set('recentTexts', tryRead('recentTexts', chrome[PART_KEYS.recentTexts]));

  // A subtitle file's text goes with its entry; a text whose entry has left the list is not carried.
  const withText = new Set((parts.fileMemory ?? []).filter(([, entry]) => entry.hasText).map(([key]) => key));
  const texts: Record<string, string> = {};
  for (const [key, value] of Object.entries(chrome)) {
    if (!key.startsWith(FILE_TEXT_PREFIX)) continue;
    const entryKey = key.slice(FILE_TEXT_PREFIX.length);
    if (withText.has(entryKey)) Object.assign(texts, readFileTexts({ [entryKey]: value }));
  }
  if (Object.keys(texts).length > 0) parts.fileTexts = texts;

  const preferences: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(chrome)) {
    const read = readPreference(key, value);
    if (read !== undefined) preferences[key] = read;
  }
  if (Object.keys(preferences).length > 0) parts.preferences = preferences;
  const pagePreferences = readPagePreferences(page);
  if (Object.keys(pagePreferences).length > 0) parts.pagePreferences = pagePreferences;
  return parts;
}

// ---------------------------------------------------------------------------
// Merging: this PC wins a clash, nothing is taken away, a second load changes nothing
// ---------------------------------------------------------------------------

/** Incoming entries this PC doesn't have go first (older), then this PC's, so the cap drops the incoming ones first. */
function mergeEntries<T extends object>(local: MemoryEntries<T>, incoming: MemoryEntries<T>, max: number): MemoryEntries<T> {
  const have = new Set(local.map(([key]) => key));
  return [...incoming.filter(([key]) => !have.has(key)), ...local].slice(-max);
}

function mergeStats(local: StatsState, incoming: StatsState): StatsState {
  const days: StatsState['days'] = {};
  for (const day of [...new Set([...Object.keys(incoming.days), ...Object.keys(local.days)])].sort()) days[day] = local.days[day] ?? incoming.days[day];
  return { version: 1, days };
}

function mergeLookups(local: Lookups, incoming: Lookups): Lookups {
  const all: Lookups = {};
  for (const id of new Set([...Object.keys(local), ...Object.keys(incoming)])) {
    const a = local[id];
    const b = incoming[id];
    all[id] = { n: Math.max(a?.n ?? 0, b?.n ?? 0), at: Math.max(a?.at ?? 0, b?.at ?? 0) };
  }
  const kept = Object.keys(all)
    .sort((a, b) => all[b].n - all[a].n || all[b].at - all[a].at || Number(a) - Number(b))
    .slice(0, LOOKUPS_MAX_WORDS);
  return Object.fromEntries(kept.sort((a, b) => Number(a) - Number(b)).map((id) => [id, all[id]]));
}

function mergeTally(local: WordTally, incoming: WordTally): WordTally {
  const all: WordTally = {};
  for (const id of new Set([...Object.keys(local), ...Object.keys(incoming)])) {
    const counts: Record<string, number> = {};
    for (const sources of [local[id], incoming[id]]) {
      for (const [source, n] of Object.entries(sources ?? {})) counts[source] = Math.max(counts[source] ?? 0, n);
    }
    const kept = Object.entries(counts)
      .sort(([sa, a], [sb, b]) => b - a || compare(sa, sb))
      .slice(0, TALLY_MAX_SOURCES);
    all[id] = Object.fromEntries(kept.sort(([a], [b]) => compare(a, b)));
  }
  const kept = Object.keys(all)
    .sort((a, b) => tallyScore(all[b]) - tallyScore(all[a]) || Number(a) - Number(b))
    .slice(0, TALLY_MAX_WORDS);
  return Object.fromEntries(kept.sort((a, b) => Number(a) - Number(b)).map((id) => [id, all[id]]));
}

/** Per pattern the larger count per source and the larger number of opens (as the word tally and the lookups merge). */
function mergeGrammar(local: GrammarTally, incoming: GrammarTally): GrammarTally {
  const all: GrammarTally = {};
  for (const id of new Set([...Object.keys(local), ...Object.keys(incoming)])) {
    const counts: Record<string, number> = {};
    for (const entry of [local[id], incoming[id]]) {
      for (const [source, n] of Object.entries(entry?.met ?? {})) counts[source] = Math.max(counts[source] ?? 0, n);
    }
    const met = Object.entries(counts)
      .sort(([sa, a], [sb, b]) => b - a || compare(sa, sb))
      .slice(0, GRAMMAR_MAX_SOURCES);
    all[id] = {
      met: Object.fromEntries(met.sort(([a], [b]) => compare(a, b))),
      opened: Math.max(local[id]?.opened ?? 0, incoming[id]?.opened ?? 0),
      at: Math.max(local[id]?.at ?? 0, incoming[id]?.at ?? 0),
    };
  }
  const kept = Object.keys(all)
    .sort((a, b) => timesMet(all[b]) - timesMet(all[a]) || all[b].opened - all[a].opened || compare(a, b))
    .slice(0, GRAMMAR_MAX_PATTERNS);
  return Object.fromEntries(kept.sort(compare).map((id) => [id, all[id]]));
}

/** One video on both PCs: seconds per day are the larger of the two, the word counts are those of the later reading. */
function mergeWatchEntry(a: WatchEntry, b: WatchEntry): WatchEntry {
  const later = a.at >= b.at ? a : b;
  const seconds: Record<string, number> = {};
  for (const day of [...new Set([...Object.keys(a.seconds), ...Object.keys(b.seconds)])].sort()) {
    seconds[day] = Math.max(a.seconds[day] ?? 0, b.seconds[day] ?? 0);
  }
  return { ...later, seconds, firstAt: a.firstAt < b.firstAt ? a.firstAt : b.firstAt };
}

function mergeWatchLog(local: WatchLog, incoming: WatchLog): WatchLog {
  const entries: Record<string, WatchEntry> = {};
  for (const key of [...new Set([...Object.keys(local.entries), ...Object.keys(incoming.entries)])].sort()) {
    const a = local.entries[key];
    const b = incoming.entries[key];
    entries[key] = a && b ? mergeWatchEntry(a, b) : (a ?? b);
  }
  // The longest-unwatched videos go past the cap, as when watching.
  const keys = Object.keys(entries);
  if (keys.length > MAX_ENTRIES) {
    keys.sort((a, b) => entries[a].at.localeCompare(entries[b].at) || compare(a, b));
    for (const gone of keys.slice(0, keys.length - MAX_ENTRIES)) delete entries[gone];
  }
  return { version: 1, entries };
}

function mergeRecent(local: RecentText[], incoming: RecentText[]): RecentText[] {
  const byId = new Map<string, RecentText>();
  for (const item of [...incoming, ...local]) {
    const known = byId.get(item.id);
    // The later opening wins; at a tie, this PC's (it comes last).
    if (!known || item.at >= known.at) byId.set(item.id, item);
  }
  return [...byId.values()].sort((a, b) => b.at - a.at || compare(a.id, b.id)).slice(0, RECENT_MAX);
}

/** The subtitle files' texts of the entries that are in the list: this PC's own first, then the incoming file's. */
function mergeTexts(entries: MemoryEntries<FileMemory>, local: Record<string, string>, incoming: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, entry] of entries) {
    if (!entry.hasText) continue;
    const text = local[key] ?? incoming[key];
    if (text !== undefined) out[key] = text;
  }
  return out;
}

/** `local` with `incoming` merged in. A part neither side has stays out. */
export function mergeParts(local: Partial<PcParts>, incoming: Partial<PcParts>): Partial<PcParts> {
  const out: Partial<PcParts> = {};
  if (local.stats || incoming.stats) out.stats = mergeStats(local.stats ?? emptyStats(), incoming.stats ?? emptyStats());
  if (local.watchLog || incoming.watchLog) out.watchLog = mergeWatchLog(local.watchLog ?? { version: 1, entries: {} }, incoming.watchLog ?? { version: 1, entries: {} });
  if (local.lookups || incoming.lookups) out.lookups = mergeLookups(local.lookups ?? {}, incoming.lookups ?? {});
  if (local.wordTally || incoming.wordTally) out.wordTally = mergeTally(local.wordTally ?? {}, incoming.wordTally ?? {});
  if (local.grammarTally || incoming.grammarTally) out.grammarTally = mergeGrammar(local.grammarTally ?? {}, incoming.grammarTally ?? {});
  if (local.songMemory || incoming.songMemory) out.songMemory = mergeEntries(local.songMemory ?? [], incoming.songMemory ?? [], MEMORY_MAX);
  if (local.fileMemory || incoming.fileMemory) {
    out.fileMemory = mergeEntries(local.fileMemory ?? [], incoming.fileMemory ?? [], FILE_MEMORY_MAX);
    const texts = mergeTexts(out.fileMemory, local.fileTexts ?? {}, incoming.fileTexts ?? {});
    if (Object.keys(texts).length > 0 || local.fileTexts || incoming.fileTexts) out.fileTexts = texts;
  }
  if (local.recentTexts || incoming.recentTexts) out.recentTexts = mergeRecent(local.recentTexts ?? [], incoming.recentTexts ?? []);
  // Choices are filled in only where this PC has none.
  if (local.preferences || incoming.preferences) out.preferences = { ...incoming.preferences, ...local.preferences };
  if (local.pagePreferences || incoming.pagePreferences) out.pagePreferences = { ...incoming.pagePreferences, ...local.pagePreferences };
  return out;
}

// ---------------------------------------------------------------------------
// What a load did, and what to write
// ---------------------------------------------------------------------------

/** How many items a part holds (a log's videos, a list's words). */
export function partSize(parts: Partial<PcParts>, name: PartName): number {
  switch (name) {
    case 'stats':
      return Object.keys(parts.stats?.days ?? {}).length;
    case 'watchLog':
      return Object.keys(parts.watchLog?.entries ?? {}).length;
    default:
      return Object.keys(parts[name] ?? {}).length;
  }
}

export interface PartChange {
  part: PartName;
  /** Items the part holds now that it didn't. */
  added: number;
}

/** The parts a load changed (a value raised counts as a change with no new item). */
export function changesBetween(before: Partial<PcParts>, after: Partial<PcParts>): PartChange[] {
  return PART_NAMES.flatMap((part) => {
    if (JSON.stringify(before[part] ?? null) === JSON.stringify(after[part] ?? null)) return [];
    // Subtitle texts follow their entries: counted with the timings.
    if (part === 'fileTexts' && changesBetween({ fileMemory: before.fileMemory }, { fileMemory: after.fileMemory }).length > 0) return [];
    return [{ part, added: Math.max(0, partSize(after, part) - partSize(before, part)) }];
  });
}

/** A line for the Data page: what was added, what was only updated, what was skipped. */
export function loadSummary(changes: readonly PartChange[], skipped: readonly { part: string }[]): string {
  const added = changes.filter((c) => c.added > 0).map((c) => `${c.added} ${c.added === 1 ? PART_LABELS[c.part].item : PART_LABELS[c.part].items}`);
  const updated = changes.filter((c) => c.added === 0).map((c) => PART_LABELS[c.part].name);
  const lines: string[] = [];
  if (added.length > 0) lines.push(`Added ${added.join(', ')}.`);
  if (updated.length > 0) lines.push(`Updated ${updated.join(', ')}.`);
  if (changes.length === 0) lines.push('Nothing new in this file.');
  if (skipped.length > 0) {
    lines.push(`Left out because they were damaged: ${skipped.map((s) => PART_LABELS[s.part as PartName]?.name ?? s.part).join(', ')}.`);
  }
  return lines.join(' ');
}

export interface WritePlan {
  /** `chrome.storage.local` keys to set, only those whose value changed. */
  chromeSet: Record<string, unknown>;
  chromeRemove: string[];
  /** The Study page's localStorage values to set. */
  pageSet: Record<string, string>;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** What to write so storage holds `after` where it held `before`: nothing when they are the same. */
export function writePlan(before: Partial<PcParts>, after: Partial<PcParts>): WritePlan {
  const plan: WritePlan = { chromeSet: {}, chromeRemove: [], pageSet: {} };
  for (const name of ['stats', 'watchLog', 'lookups', 'wordTally', 'grammarTally', 'songMemory', 'fileMemory', 'recentTexts'] as const) {
    if (after[name] !== undefined && !same(before[name], after[name])) plan.chromeSet[PART_KEYS[name]] = after[name];
  }
  for (const [entryKey, text] of Object.entries(after.fileTexts ?? {})) {
    if (before.fileTexts?.[entryKey] !== text) plan.chromeSet[textKey(entryKey)] = text;
  }
  plan.chromeRemove = Object.keys(before.fileTexts ?? {})
    .filter((entryKey) => !(entryKey in (after.fileTexts ?? {})))
    .map(textKey);
  for (const [key, value] of Object.entries(after.preferences ?? {})) {
    if (!same(before.preferences?.[key], value)) plan.chromeSet[key] = value;
  }
  for (const [key, value] of Object.entries(after.pagePreferences ?? {})) {
    if (before.pagePreferences?.[key] !== value) plan.pageSet[key] = value;
  }
  return plan;
}

export const planIsEmpty = (plan: WritePlan): boolean =>
  Object.keys(plan.chromeSet).length === 0 && plan.chromeRemove.length === 0 && Object.keys(plan.pageSet).length === 0;

/**
 * The name of a PC file the learner downloads: `onigi-pc-YYYY-MM-DD-HHMM.json`, in this PC's time zone. The time keeps it
 * apart from the daily copy in the backup folder (`onigi-pc-YYYY-MM-DD.json`), which is pruned; a download never is.
 */
export function pcFileName(at: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const day = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  return `onigi-pc-${day}-${two(at.getHours())}${two(at.getMinutes())}.json`;
}
