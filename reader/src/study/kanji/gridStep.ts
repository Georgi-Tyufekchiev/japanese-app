/** Where an arrow key goes in a grid of `length` tiles, `columns` to a row, from `at` (-1: none chosen). */
export function gridStep(at: number, key: string, columns: number, length: number): number | null {
  const by = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : key === 'ArrowDown' ? columns : key === 'ArrowUp' ? -columns : 0;
  if (by === 0) return null;
  const to = at + by;
  // A row step that would leave the grid stays where it is.
  if (Math.abs(by) > 1 && (to < 0 || to >= length)) return Math.max(0, at);
  return Math.min(length - 1, Math.max(0, to));
}
