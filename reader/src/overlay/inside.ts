/**
 * Whether a pointer event happened on one of the overlay's own elements. Seen from the page (a window listener), a
 * closed shadow root hides what is inside it: the event's path stops at the shadow host. So "inside" is "on our host";
 * the host lets clicks through where nothing of ours is drawn (pointer-events), so a click on the video is outside.
 */
export function isInside(event: Event, element: Element | null): boolean {
  const root = element?.getRootNode();
  const host = root instanceof ShadowRoot ? root.host : element;
  return host ? event.composedPath().includes(host) : false;
}
