import type { ContentScriptContext } from 'wxt/utils/content-script-context';

/**
 * What the overlay's keys, watch recorder and file drop need from where they run: listeners and timers that end when
 * the page does. A content script's context is one; the local player page (an extension page) makes its own.
 */
export type OverlayContext = Pick<ContentScriptContext, 'addEventListener' | 'onInvalidated' | 'setInterval'>;

/** An `OverlayContext` for an extension page: everything it started ends with `dispose()` (or when the page closes). */
export function createPageContext(): OverlayContext & { dispose(): void } {
  const ends: (() => void)[] = [];
  const context = {
    addEventListener(target: EventTarget, type: string, handler: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions) {
      target.addEventListener(type, handler, options);
      ends.push(() => target.removeEventListener(type, handler, options));
    },
    onInvalidated(callback: () => void) {
      ends.push(callback);
      return () => undefined;
    },
    setInterval(handler: () => void, timeout?: number) {
      const id = window.setInterval(handler, timeout);
      ends.push(() => window.clearInterval(id));
      return id;
    },
    dispose() {
      for (const end of ends.splice(0).reverse()) end();
    },
  };
  return context as unknown as OverlayContext & { dispose(): void };
}
