/**
 * How many pills of these widths fit in `available`, in order, `gap` apart. When they don't all fit, room is kept for
 * the "More lists" button (`more` wide).
 */
export function fitCount(widths: readonly number[], available: number, gap: number, more: number): number {
  const all = widths.reduce((sum, w) => sum + w + gap, -gap);
  if (all <= available) return widths.length;
  let used = more;
  let count = 0;
  while (count < widths.length && used + widths[count] + gap <= available) used += widths[count++] + gap;
  return count;
}

/** The lists whose name holds the text typed, whatever its case. */
export function matchingLists<T extends { name: string }>(lists: readonly T[], text: string): T[] {
  const wanted = text.trim().toLocaleLowerCase();
  return wanted ? lists.filter((l) => l.name.toLocaleLowerCase().includes(wanted)) : [...lists];
}
