import { useEffect } from 'react';
import { create } from 'zustand';

import { ShortcutList } from '../ui/ShortcutList';
import { STUDY_SHORTCUTS, VIDEO_SHORTCUTS } from '../ui/shortcuts';

export const useKeysPanel = create<{ shown: boolean; toggle: () => void; close: () => void }>((set) => ({
  shown: false,
  toggle: () => set((s) => ({ shown: !s.shown })),
  close: () => set({ shown: false }),
}));

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** Every key of Study and of the overlay on a video, in one panel: ? anywhere, or Keys at the foot of the rail. */
export function KeysPanel() {
  const { shown, toggle, close } = useKeysPanel();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === '?' && !event.ctrlKey && !event.altKey && !isTyping(event.target)) {
        event.preventDefault();
        toggle();
      } else if (event.key === 'Escape' && useKeysPanel.getState().shown) {
        // Taken here, so the section under the panel doesn't also act on it.
        event.stopImmediatePropagation();
        close();
      }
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
          <span className="muted">
            Every key, in Study and on a video. Keys never act while you type in a box. Starting a round, opening Local video or the Text
            reader and the theme are actions in <kbd>Ctrl</kbd> <kbd>K</kbd>.
          </span>
          <button className="link" onClick={close}>
            Close <kbd>Esc</kbd>
          </button>
        </header>
        <ShortcutList groups={[...STUDY_SHORTCUTS, VIDEO_SHORTCUTS]} />
      </div>
    </div>
  );
}
