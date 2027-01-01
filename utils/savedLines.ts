/**
 * Saved lines (docs/pc-reader.md 4.7, 5.2): a line from a video, kept with the word it was saved for. Saved in
 * Onigi Reader on the PC, shown in KanjiApp on the word's page, on its flashcard and in Words → Saved lines.
 */

export const SAVED_LINE_SOURCES = ['youtube', 'song', 'netflix', 'crunchyroll', 'file', 'web', 'text'] as const;
export type SavedLineSource = (typeof SAVED_LINE_SOURCES)[number];

export interface SavedLine {
  /** Stable across devices (savedLineKey), never a row id. */
  key: string;
  /** The line as shown (plain; furigana comes from the breakdown). */
  text: string;
  /** The video's own English for the line, when it had an English track. */
  translation: string;
  /** Who wrote `translation`: null = the video's own track, `ai:<model>` = the local AI on the PC (shown with ✦). */
  translationBy: string | null;
  /** The sentence card made on the PC (JSON), when there is one. */
  card: string | null;
  /** The word it was saved for; null for a line kept on its own. */
  wordId: number | null;
  sourceKind: SavedLineSource;
  /** The video id, watch id, file name or URL. */
  sourceRef: string;
  sourceTitle: string;
  startMs: number | null;
  endMs: number | null;
  createdAt: string;
  updatedAt: string;
}

/** Whether a saved line's English was written by the AI (so it is marked, never shown as a human translation). */
export const isAiTranslation = (by: string | null | undefined): boolean => typeof by === 'string' && by.startsWith('ai:');

export const isSavedLineSource = (value: unknown): value is SavedLineSource =>
  typeof value === 'string' && (SAVED_LINE_SOURCES as readonly string[]).includes(value);

/** A short, stable hash of a text (FNV-1a, 32 bits), so a key stays the same on every device. */
export function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (const ch of text) {
    hash ^= ch.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** The same line saved for the same word from the same moment of the same video is one saved line. */
export function savedLineKey(line: Pick<SavedLine, 'sourceKind' | 'sourceRef' | 'startMs' | 'wordId' | 'text'>): string {
  return [line.sourceKind, line.sourceRef, line.startMs ?? '', line.wordId ?? 'line', fnv1a(line.text)].join(':');
}

/** A line of a song the learner liked, a library of its own (services/db/likedLines.ts). */
export interface LikedLine {
  /** `likedKey`: no time, so a line has one heart however often it is sung. */
  key: string;
  text: string;
  sourceKind: SavedLineSource;
  sourceRef: string;
  sourceTitle: string;
  startMs: number | null;
  endMs: number | null;
  likedAt: string;
}

export const likedKey = (sourceRef: string, text: string): string => `${sourceRef}:${fnv1a(text.normalize('NFC').trim())}`;

/** One entry in a list: the same line from the same source, however many words (or moments) it was saved for. */
export interface SavedLineGroup {
  /** The newest record, with the English of the newest record that has one (a human one before an AI one). */
  line: SavedLine;
  /** Every saved line of the entry, newest first. None is merged or changed: this is for display. */
  records: SavedLine[];
  /** The words it was saved for, the newest save first. */
  wordIds: number[];
}

/** What makes two saved lines one entry: the text and the source (kind and reference). */
export const savedLineGroupId = (line: Pick<SavedLine, 'sourceKind' | 'sourceRef' | 'text'>): string =>
  JSON.stringify([line.sourceKind, line.sourceRef, line.text.normalize('NFC').trim()]);

/** Saved lines as they are listed (a chorus, or one lyric saved for two words, is one entry), the newest first. */
export function groupSavedLines(lines: readonly SavedLine[]): SavedLineGroup[] {
  const newestFirst = [...lines].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.key.localeCompare(b.key));
  const groups = new Map<string, SavedLine[]>();
  for (const line of newestFirst) {
    const id = savedLineGroupId(line);
    const records = groups.get(id);
    if (records) records.push(line);
    else groups.set(id, [line]);
  }
  return [...groups.values()].map((records) => {
    const translated = records.filter((r) => r.translation.trim() !== '');
    const english = translated.find((r) => !isAiTranslation(r.translationBy)) ?? translated[0];
    return {
      line: english ? { ...records[0], translation: english.translation, translationBy: english.translationBy } : records[0],
      records,
      wordIds: [...new Set(records.flatMap((r) => (r.wordId === null ? [] : [r.wordId])))],
    };
  });
}

/**
 * What each kind of source is called, and how to link to a line of it: one row per kind, so a new site is one row here
 * and one in the reader's site registry. Listed in the order Study's Mined shows them. Stored kinds never change.
 */
export const SOURCES: Record<SavedLineSource, { name: string; group: string; untitled: string; url?: (ref: string, seconds: number) => string | null }> = {
  netflix: { name: 'Netflix', group: 'Netflix', untitled: 'A Netflix title', url: (ref, s) => (/^\d+$/.test(ref) ? `https://www.netflix.com/watch/${ref}?t=${s}` : null) },
  youtube: { name: 'YouTube', group: 'YouTube', untitled: 'A YouTube video', url: (ref, s) => (/^[\w-]{11}$/.test(ref) ? `https://www.youtube.com/watch?v=${ref}&t=${s}s` : null) },
  crunchyroll: { name: 'Crunchyroll', group: 'Crunchyroll', untitled: 'A Crunchyroll episode' },
  // An Apple Music song (its catalog id): the page for the song, in the listener's own storefront. Apple's web player
  // cannot start at a time, so the time is not in the link.
  song: { name: 'Song', group: 'Songs', untitled: 'A song', url: (ref) => (/^\d{6,12}$/.test(ref) ? `https://music.apple.com/song/${ref}` : null) },
  file: { name: 'Video file', group: 'Video files', untitled: 'A video file' },
  // A web page or a text: its own address, when the reference is one (never a time, never another scheme).
  web: { name: 'Web page', group: 'Pages', untitled: 'A page', url: (ref) => (isWebAddress(ref) ? ref : null) },
  text: { name: 'Text', group: 'Text reader', untitled: 'A text', url: (ref) => (isWebAddress(ref) ? ref : null) },
};

const isWebAddress = (ref: string) => /^https?:\/\/[^\s]+$/i.test(ref);

/** Where the line is said: the video at that second (YouTube `&t=`, Netflix `?t=`); null where no link can say it. */
export function savedLineUrl(line: Pick<SavedLine, 'sourceKind' | 'sourceRef' | 'startMs'>): string | null {
  return SOURCES[line.sourceKind]?.url?.(line.sourceRef, Math.max(0, Math.floor((line.startMs ?? 0) / 1000))) ?? null;
}

/** A longer stretch is not a line. */
const CLIP_MAX_MS = 15_000;

/** The part of a YouTube video where the line is said or sung, to play it on its card; null when the line has no such times. */
export function savedLineClip(line: Pick<SavedLine, 'sourceKind' | 'sourceRef' | 'startMs' | 'endMs'>): { videoId: string; startMs: number; endMs: number } | null {
  if (line.sourceKind !== 'youtube' || !/^[\w-]{11}$/.test(line.sourceRef) || line.startMs === null || line.endMs === null || line.endMs <= line.startMs) return null;
  return { videoId: line.sourceRef, startMs: line.startMs, endMs: Math.min(line.endMs, line.startMs + CLIP_MAX_MS) };
}

/** Web pages and texts have no moment, so they show no time (a 0:00 would be wrong). */
export const hasLineTime = (kind: SavedLineSource): boolean => kind !== 'web' && kind !== 'text';

/** 0:07, 12:30, 1:02:03. */
export function lineTime(ms: number | null): string {
  if (ms === null) return '';
  const s = Math.floor(ms / 1000);
  const [h, m, sec] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`;
}

/** "Enjoy Japanese · YouTube · 1:02". */
export function savedLineSource(line: Pick<SavedLine, 'sourceKind' | 'sourceTitle' | 'startMs'>): string {
  return [line.sourceTitle, SOURCES[line.sourceKind].name, hasLineTime(line.sourceKind) ? lineTime(line.startMs) : ''].filter(Boolean).join(' · ');
}

/** The lines of one video, song or page, as the list shows them. */
export interface SavedLineSection {
  id: string;
  title: string;
  kind: SavedLineSource;
  data: SavedLineGroup[];
}

/** Entries by the source they come from, keeping their order: the source of the newest line first. */
export function savedLineSections(entries: readonly SavedLineGroup[]): SavedLineSection[] {
  const sections = new Map<string, SavedLineSection>();
  for (const entry of entries) {
    const { sourceKind: kind, sourceRef, sourceTitle } = entry.line;
    const id = `${kind}:${sourceRef}`;
    const section = sections.get(id) ?? { id, title: sourceTitle || sourceRef, kind, data: [] };
    section.data.push(entry);
    sections.set(id, section);
  }
  return [...sections.values()];
}

/** "1 line", "12 lines". */
export const lineCount = (n: number): string => `${n} ${n === 1 ? 'line' : 'lines'}`;

/** "Song · 12 lines". */
export const savedLineSectionFact = (section: Pick<SavedLineSection, 'kind' | 'data'>): string =>
  `${SOURCES[section.kind].name} · ${lineCount(section.data.length)}`;

// Full-width letters and capitals match too.
const forSearch = (text: string): string => text.normalize('NFKC').toLowerCase();

/** Entries whose line, English, source title or saved words (`wordsOf`) hold the query; all of them for an empty one. */
export function searchSavedLines(
  entries: readonly SavedLineGroup[],
  query: string,
  wordsOf: (entry: SavedLineGroup) => readonly string[],
): SavedLineGroup[] {
  const wanted = forSearch(query).trim();
  if (wanted === '') return [...entries];
  return entries.filter((entry) =>
    [entry.line.text, entry.line.translation, entry.line.sourceTitle, ...wordsOf(entry)].some((part) => forSearch(part).includes(wanted)),
  );
}
