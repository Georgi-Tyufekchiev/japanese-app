import { useEffect } from 'react';
import { create } from 'zustand';

import { ShortcutList } from '../ui/ShortcutList';
import { STUDY_SHORTCUTS, VIDEO_SHORTCUTS } from '../ui/shortcuts';
import { keptFromPage } from './CommandPaletteKeys';
import { giveBackFocus } from './opener';

export const useKeysPanel = create<{ shown: boolean; opener: Element | null; toggle: () => void; close: () => void }>((set, get) => ({
  shown: false,
  opener: null,
  toggle: () => {
    if (get().shown) return get().close();
    set({ shown: true, opener: typeof document === 'undefined' ? null : document.activeElement });
  },
  close: () => {
    const { shown, opener } = get();
    if (!shown) return;
    set({ shown: false, opener: null });
    giveBackFocus(opener);
  },
}));

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** Every key of Study and of the overlay on a video, on one small card: ? anywhere, or Keys at the foot of the rail. */
export function KeysPanel() {
  const { shown, toggle, close } = useKeysPanel();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const open = useKeysPanel.getState().shown;
      if (event.key === '?' && !event.ctrlKey && !event.altKey && !event.isComposing && !isTyping(event.target)) {
        event.preventDefault();
        toggle();
      } else if (event.key === 'Escape' && open) {
        close();
      }
      // While it is up nothing under it acts on a key; the card's own button still works.
      if (open && keptFromPage(event)) event.stopImmediatePropagation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [toggle, close]);

  if (!shown) return null;
  return (
    <div className="keys-backdrop" onClick={close}>
      <div className="keys-panel card" role="dialog" aria-label="Keyboard shortcuts" onClick={(e) => e.stopPropagation()}>
        <header className="keys-head">
          <h2>Keys</h2>
          <button className="link" onClick={close}>
            Close <kbd>Esc</kbd>
          </button>
        </header>
        <ShortcutList groups={[...STUDY_SHORTCUTS, VIDEO_SHORTCUTS]} />
      </div>
    </div>
  );
}
