/** How far a wheel event asks to scroll, in pixels (it counts in lines or pages on some mice and settings). */
export function wheelPixels(deltaY: number, deltaMode: number, pageHeight: number): number {
  if (deltaMode === 1) return deltaY * 16;
  if (deltaMode === 2) return deltaY * pageHeight;
  return deltaY;
}

/**
 * Keeps the wheel inside a scrollable card over a site's player (the word popup, P9 fix 18 November 2026). The site must
 * not see the wheel (YouTube's player can take it for the page or the volume), and when it has already cancelled the
 * scroll in an earlier handler (`defaultPrevented`), the card is scrolled here by hand. Returns the cleanup.
 */
export function containWheel(card: HTMLElement): () => void {
  const onWheel = (event: WheelEvent) => {
    event.stopPropagation();
    if (!event.defaultPrevented || card.scrollHeight <= card.clientHeight) return;
    card.scrollTop += wheelPixels(event.deltaY, event.deltaMode, card.clientHeight);
    event.preventDefault();
  };
  card.addEventListener('wheel', onWheel, { passive: false });
  return () => card.removeEventListener('wheel', onWheel);
}
