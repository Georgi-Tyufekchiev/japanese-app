/** The closed shadow roots our interface is mounted in (mount.tsx): from the page they can't be looked into. */
export const ourRoots = new Set<ShadowRoot>();

const isField = (element: Element | null) =>
  element instanceof HTMLElement && (element.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(element.tagName));

/**
 * Whether the learner is typing: in a field of the page, or in one of ours (an event from inside a closed shadow root
 * reaches the window as if it came from the host, so the root is asked what has the focus).
 */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (isField(target)) return true;
  for (const root of ourRoots) if (root.host === target) return isField(root.activeElement);
  return false;
}

/**
 * Keeps what is typed in our fields, and the press of Space or Enter on our buttons, from the site's own shortcuts
 * (YouTube's player, Apple Music's space bar), which listen on the page.
 */
export function keepKeys(container: HTMLElement): void {
  for (const type of ['keydown', 'keyup', 'keypress'] as const)
    container.addEventListener(type, (event) => {
      const element = event.target as Element;
      if (isField(element) || ((event.key === ' ' || event.key === 'Enter') && element.matches?.('button, summary'))) event.stopPropagation();
    });
}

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
