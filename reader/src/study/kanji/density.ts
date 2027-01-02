/**
 * Switching between the Meanings and Compact grids: the tile to hold still is the chosen one when it is on screen,
 * else the first on screen.
 */
export function anchorTile(
  tiles: readonly { top: number; bottom: number }[],
  view: { top: number; bottom: number },
  selected: number,
): number {
  const seen = (i: number) => tiles[i] !== undefined && tiles[i].bottom > view.top && tiles[i].top < view.bottom;
  if (seen(selected)) return selected;
  const first = tiles.findIndex((_, i) => seen(i));
  return first >= 0 ? first : Math.max(0, selected);
}
