import type { SavedLine, SavedLineSource } from '@/utils/savedLines';

/**
 * Mined's sources (docs/pc-redesign.md P4): saved lines grouped by where they come from. A source is one video, song,
 * page or text (`source_kind` + `source_ref`), a group is a kind of source. Pure: no storage, no React.
 */

export interface MinedSource {
  /** Stable for the same kind and ref: `youtube:abc`. */
  id: string;
  kind: SavedLineSource;
  ref: string;
  title: string;
  /** In the order they read: time order when every line has a time, newest first otherwise. */
  lines: SavedLine[];
  /** How many of the lines were saved for a word. */
  withWord: number;
  /** The newest line's `createdAt`, for ordering sources. */
  newest: string;
}

export interface MinedGroup {
  kind: SavedLineSource;
  /** The heading: "Songs", "YouTube". */
  label: string;
  sources: MinedSource[];
  count: number;
}

export interface MinedIndex {
  /** Every line, newest first. */
  all: SavedLine[];
  groups: MinedGroup[];
  sourceCount: number;
  withWord: number;
}

/** The order of the groups: what the learner mostly watches first. */
const KIND_ORDER: readonly SavedLineSource[] = ['netflix', 'youtube', 'crunchyroll', 'song', 'file', 'web', 'text'];

const GROUP_LABELS: Record<SavedLineSource, string> = {
  netflix: 'Netflix',
  youtube: 'YouTube',
  crunchyroll: 'Crunchyroll',
  song: 'Songs',
  file: 'Video files',
  web: 'Pages',
  text: 'Text reader',
};

/** What a source is called when it kept no title. */
const UNTITLED: Record<SavedLineSource, string> = {
  netflix: 'A Netflix title',
  youtube: 'A YouTube video',
  crunchyroll: 'A Crunchyroll episode',
  song: 'A song',
  file: 'A video file',
  web: 'A page',
  text: 'A text',
};

export const sourceId = (line: Pick<SavedLine, 'sourceKind' | 'sourceRef'>): string => `${line.sourceKind}:${line.sourceRef}`;

/** The host of a page's address, for a page that kept no title. */
function host(ref: string): string {
  try {
    return new URL(ref).host.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function sourceTitle(line: Pick<SavedLine, 'sourceKind' | 'sourceRef' | 'sourceTitle'>): string {
  const title = line.sourceTitle.trim();
  if (title) return title;
  if (line.sourceKind === 'web') return host(line.sourceRef) || UNTITLED.web;
  if (line.sourceKind === 'file' || line.sourceKind === 'text') return line.sourceRef.trim() || UNTITLED[line.sourceKind];
  return UNTITLED[line.sourceKind];
}

const newestFirst = (a: SavedLine, b: SavedLine) => b.createdAt.localeCompare(a.createdAt) || a.key.localeCompare(b.key);

/** A source's lines in the order they read: as said in the video or song when every line has a time. */
function inReadingOrder(lines: SavedLine[]): SavedLine[] {
  if (lines.every((l) => l.startMs !== null)) return [...lines].sort((a, b) => a.startMs! - b.startMs! || newestFirst(a, b));
  return [...lines].sort(newestFirst);
}

/** Groups saved lines by source and kind. Nothing is dropped: every line is in `all` and in exactly one source. */
export function groupLines(lines: readonly SavedLine[]): MinedIndex {
  const all = [...lines].sort(newestFirst);
  const bySource = new Map<string, SavedLine[]>();
  for (const line of all) {
    const id = sourceId(line);
    bySource.set(id, [...(bySource.get(id) ?? []), line]);
  }

  const sources: MinedSource[] = [...bySource.entries()].map(([id, own]) => {
    // `all` is newest first, so the first line carries the newest title the source has.
    const titled = own.find((l) => l.sourceTitle.trim()) ?? own[0];
    return {
      id,
      kind: own[0].sourceKind,
      ref: own[0].sourceRef,
      title: sourceTitle(titled),
      lines: inReadingOrder(own),
      withWord: own.filter((l) => l.wordId !== null).length,
      newest: own[0].createdAt,
    };
  });

  const groups = KIND_ORDER.flatMap((kind): MinedGroup[] => {
    const own = sources.filter((s) => s.kind === kind).sort((a, b) => b.newest.localeCompare(a.newest) || a.title.localeCompare(b.title));
    return own.length === 0 ? [] : [{ kind, label: GROUP_LABELS[kind], sources: own, count: own.reduce((n, s) => n + s.lines.length, 0) }];
  });

  return { all, groups, sourceCount: sources.length, withWord: all.filter((l) => l.wordId !== null).length };
}

/** The sources' ids; `all` is the entry for every line. */
export const ALL_LINES = 'all';

/** The lines a choice shows: every line, or one source's. A source that is gone (its last line deleted) shows every line. */
export function linesOf(index: MinedIndex, choice: string): { choice: string; lines: SavedLine[]; source: MinedSource | null } {
  if (choice !== ALL_LINES) {
    for (const group of index.groups) {
      const source = group.sources.find((s) => s.id === choice);
      if (source) return { choice, lines: source.lines, source };
    }
  }
  return { choice: ALL_LINES, lines: index.all, source: null };
}

/** "1 line", "12 lines". */
export const countOf = (n: number, noun: string, plural = `${noun}s`): string => `${n} ${n === 1 ? noun : plural}`;
