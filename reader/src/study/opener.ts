/** Gives the focus back to what opened a layer, if it is still there; the page itself otherwise keeps it. */
export function giveBackFocus(opener: Element | null): void {
  const element = opener as HTMLElement | null;
  if (element?.isConnected && typeof element.focus === 'function') element.focus({ preventScroll: true });
}
