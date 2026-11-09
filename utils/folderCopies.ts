/**
 * The daily copy of the learner's data to a folder they chose (Onigi Reader, docs/pc-reader.md 6.2): two files a day, a
 * KanjiApp backup and the PC file, the newest week kept. Pure naming and pruning, beside safetyCopies.ts.
 *
 * The names hold the day alone. A file the learner downloaded by hand has the time in its name too, so it never matches
 * and is never pruned, even when the chosen folder is their Downloads folder.
 */

export type FolderCopyKind = 'kanjiapp' | 'pc';

export const FOLDER_COPY_KINDS: readonly FolderCopyKind[] = ['kanjiapp', 'pc'];

/** How many days of each kind are kept. */
export const FOLDER_KEEP = 7;

const PREFIX: Record<FolderCopyKind, string> = { kanjiapp: 'kanjiapp-backup', pc: 'onigi-pc' };

/** "kanjiapp-backup-2026-11-09.json" / "onigi-pc-2026-11-09.json", the day in the learner's time zone (YYYY-MM-DD). */
export function folderCopyName(kind: FolderCopyKind, day: string): string {
  return `${PREFIX[kind]}-${day}.json`;
}

export interface FolderCopyName {
  name: string;
  kind: FolderCopyKind;
  day: string;
}

export function parseFolderCopyName(name: string): FolderCopyName | null {
  const match = /^(kanjiapp-backup|onigi-pc)-(\d{4}-\d{2}-\d{2})\.json$/.exec(name);
  if (!match) return null;
  return { name, kind: match[1] === 'onigi-pc' ? 'pc' : 'kanjiapp', day: match[2] };
}

/** The kinds that have no copy for `day` yet. Nothing when both are there. */
export function folderCopiesMissing(names: readonly string[], day: string): FolderCopyKind[] {
  const have = new Set(names);
  return FOLDER_COPY_KINDS.filter((kind) => !have.has(folderCopyName(kind, day)));
}

/** The copies to delete: all but the newest `keep` days of each kind. Files that aren't copies are never listed. */
export function folderCopiesToPrune(names: readonly string[], keep: number = FOLDER_KEEP): string[] {
  return FOLDER_COPY_KINDS.flatMap((kind) =>
    names
      .map(parseFolderCopyName)
      .filter((copy): copy is FolderCopyName => copy !== null && copy.kind === kind)
      .sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0))
      .slice(keep)
      .map((copy) => copy.name),
  );
}
