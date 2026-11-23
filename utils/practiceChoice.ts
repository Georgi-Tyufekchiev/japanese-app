import type { DrillSettings, PracticeSource } from '@/types/review';

/** What the Practice row says under its title: where practice draws from and how many, "My words · 20". */
export function practiceChoiceDetail(
  settings: Pick<DrillSettings, 'source' | 'count'>,
  lists: readonly { id: number; name: string }[],
): string {
  return `${practiceSourceLabel(settings.source, lists)} · ${settings.count}`;
}

/** "Started kanji", "My words", a list's name, or "3 lists". */
export function practiceSourceLabel(source: PracticeSource, lists: readonly { id: number; name: string }[]): string {
  if (source.kind === 'started') return 'Started kanji';
  if (source.kind === 'mine') return 'My words';
  if (source.listIds.length === 1) return lists.find((list) => list.id === source.listIds[0])?.name ?? '1 list';
  return `${source.listIds.length} lists`;
}

/**
 * The most the chosen formats can supply, and so how many the session will hold: the count, or less when the
 * formats have less ready. A format with nothing ready adds nothing.
 */
export function practiceStartCount(count: number, formats: readonly string[], ready: Readonly<Record<string, number>>): number {
  return Math.min(
    count,
    formats.reduce((sum, format) => sum + (ready[format] ?? 0), 0),
  );
}
