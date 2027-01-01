/** The line to choose once `key` is deleted: the one that takes its place, else the one above it. */
export function neighbourKey(lines: readonly { key: string }[], key: string): string | null {
  const at = lines.findIndex((l) => l.key === key);
  if (at < 0) return null;
  return (lines[at + 1] ?? lines[at - 1])?.key ?? null;
}
