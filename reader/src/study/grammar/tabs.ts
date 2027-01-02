/** Where a scrolling tab row goes so that the open tab is whole: no further than it has to. */
export const revealScroll = (left: number, width: number, scrollLeft: number, rowWidth: number): number =>
  left < scrollLeft ? left : Math.max(scrollLeft, Math.min(left, left + width - rowWidth));
