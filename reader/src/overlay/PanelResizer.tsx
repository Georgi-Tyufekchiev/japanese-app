import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

import {
  PANEL_SHARE_DEFAULT,
  PANEL_SHARE_MAX,
  PANEL_SHARE_MIN,
  PANEL_SHARE_STEP,
  setPanelShare,
  shareFromPointer,
  usePanelShare,
} from './panelWidth';

/**
 * The drag handle on a panel's left edge (docs/pc-redesign.md P9): drag to change the one width every panel has, from
 * 20% to 50% of the window; the arrow keys do the same (Left wider, Right narrower), a double click or Home goes back
 * to 30%. The width is measured from the panel's right edge, which stays where it is, so the handle follows the pointer.
 */
export function PanelResizer({ panel }: { panel: RefObject<HTMLElement | null> }) {
  const share = usePanelShare((s) => s.share);
  const drag = useRef<{ right: number; slack: number; grab: number; share: number } | null>(null);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const box = panel.current?.getBoundingClientRect();
    if (event.button !== 0 || !box) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    // Focus moves to the handle (a prevented pointerdown would not), so the arrow keys carry on from a drag.
    event.currentTarget.focus({ preventScroll: true });
    drag.current = { right: box.right, slack: Math.max(0, share * window.innerWidth - box.width), grab: event.clientX - box.left, share };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const next = shareFromPointer(event.clientX - drag.current.grab, drag.current.right, window.innerWidth, drag.current.slack);
    drag.current.share = next;
    setPanelShare(next, false);
  };
  const onPointerEnd = () => {
    if (!drag.current) return;
    setPanelShare(drag.current.share, true);
    drag.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? PANEL_SHARE_STEP * 2.5 : PANEL_SHARE_STEP;
    const next =
      event.key === 'ArrowLeft' ? share + step : event.key === 'ArrowRight' ? share - step : event.key === 'Home' ? PANEL_SHARE_DEFAULT : null;
    if (next === null) return;
    // The overlay's own keys (A, S, D, B …) are not this handle's, and the site must not see these.
    event.preventDefault();
    event.stopPropagation();
    setPanelShare(next, true);
  };

  return (
    <div
      className="panel-resizer"
      role="separator"
      aria-orientation="vertical"
      aria-label="Panel width"
      aria-valuemin={Math.round(PANEL_SHARE_MIN * 100)}
      aria-valuemax={Math.round(PANEL_SHARE_MAX * 100)}
      aria-valuenow={Math.round(share * 100)}
      aria-valuetext={`${Math.round(share * 100)}% of the window`}
      tabIndex={0}
      title="Drag to change the width (double-click: 30%)"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onLostPointerCapture={onPointerEnd}
      onDoubleClick={() => setPanelShare(PANEL_SHARE_DEFAULT, true)}
      onKeyDown={onKeyDown}
    />
  );
}
