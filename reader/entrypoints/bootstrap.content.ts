import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';

import { INJECT_MESSAGE, LOADED_FLAG, POINTER_KEY, type PointerState } from '../src/anypage/messages';

/**
 * The only part of "any page" that runs on every page (docs/pc-sources.md V6): it listens for the first Shift, then asks
 * the background to load the real script (`anypage.content`) into this frame, so the popup's code is not paid for on a
 * page where Shift is never pressed. Registered at run time while the optional permission is granted
 * (`src/anypage/registration.ts`), so it has no `matches` here: a manifest entry would ask for the permission up front.
 */
export default defineContentScript({
  registration: 'runtime',
  main() {
    const global = globalThis as Record<string, unknown>;
    let asked = false;
    const pointer: PointerState = { x: -1, y: -1, shift: false };
    global[POINTER_KEY] = pointer;
    const ask = (target: EventTarget | null) => {
      if (asked || global[LOADED_FLAG]) return;
      // Shift in a field is for capitals.
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      asked = true;
      // A message that could not be sent (the worker was unreachable, the extension was reloaded) is asked again on the next Shift.
      const failed = () => {
        asked = false;
      };
      try {
        void browser.runtime.sendMessage({ type: INJECT_MESSAGE }).catch(failed);
      } catch {
        failed();
      }
    };
    window.addEventListener(
      'mousemove',
      (event) => {
        if (!event.isTrusted) return;
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.shift = event.shiftKey;
        if (event.shiftKey) ask(event.target);
      },
      { capture: true, passive: true },
    );
    window.addEventListener(
      'keydown',
      (event) => {
        if (!event.isTrusted || event.key !== 'Shift' || event.repeat) return;
        pointer.shift = true;
        ask(event.target);
      },
      { capture: true, passive: true },
    );
    window.addEventListener('keyup', (event) => event.key === 'Shift' && (pointer.shift = false), { capture: true, passive: true });
  },
});
