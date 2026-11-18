/**
 * Where a list should scroll to (its scrollTop) to bring a line into view, or null when it is there already.
 * `top` and `bottom` are the line's edges in the list's own scroll coordinates.
 */
export function scrollTarget(top: number, bottom: number, scrollTop: number, viewHeight: number, block: 'center' | 'nearest'): number | null {
  let target: number | null = null;
  if (block === 'center') target = top - (viewHeight - (bottom - top)) / 2;
  else if (top < scrollTop) target = top;
  else if (bottom > scrollTop + viewHeight) target = Math.min(top, bottom - viewHeight);
  return target === null ? null : Math.max(0, target);
}

/**
 * Brings a line into view by scrolling the list only, never the window: `scrollIntoView` also scrolls every ancestor,
 * which on Netflix moves the whole player and on YouTube (theatre mode, the panel under the video) dragged the page
 * down with every line that played. Used by the transcript and the lyrics on every site.
 */
export function scrollWithin(list: HTMLElement, element: HTMLElement, block: 'center' | 'nearest'): void {
  const top = element.getBoundingClientRect().top - list.getBoundingClientRect().top + list.scrollTop;
  const target = scrollTarget(top, top + element.offsetHeight, list.scrollTop, list.clientHeight, block);
  if (target !== null) list.scrollTo({ top: target, behavior: 'smooth' });
}
