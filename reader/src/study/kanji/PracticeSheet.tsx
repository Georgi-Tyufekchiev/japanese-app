import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { sheetLayout, type SheetLayout } from '@/utils/practiceSheet';

import { usePenStore } from '../../ink/PenCanvas';
import { PenSheet } from '../../ink/PenSheet';
import { ReferenceLayer } from '../../ink/strokes';
import { addStroke, EMPTY_SHEET, undoStroke, type SheetState } from './sheetState';

/** Stroke-order strip: one small square per step, the newest stroke in the accent colour. */
function OrderStrip({ strokePaths }: { strokePaths: string[] }) {
  return (
    <ol className="sheet-order" aria-label="Stroke order">
      {strokePaths.map((d, index) => (
        <li key={index}>
          <svg viewBox="0 0 109 109" width={52} height={52}>
            <ReferenceLayer strokePaths={strokePaths.slice(0, index)} className="sheet-done" />
            <ReferenceLayer strokePaths={[d]} className="sheet-new" />
          </svg>
        </li>
      ))}
    </ol>
  );
}

/**
 * Practice sheet for the pen (docs/pc-reader.md 4.9): the stroke order, then a page of squares to write the kanji
 * in again and again, the first row with a fading model to trace. Never graded or logged. Sized to fit without
 * scrolling. Opens full-screen over Study; Esc closes.
 */
export function PracticeSheet({
  literal,
  meanings,
  strokePaths,
  onClose,
}: {
  literal: string;
  meanings: string[];
  strokePaths: string[];
  onClose: () => void;
}) {
  const penSeen = usePenStore((s) => s.penSeen);
  const [sheet, setSheet] = useState<SheetState>(EMPTY_SHEET);
  const [layout, setLayout] = useState<SheetLayout | null>(null);
  const page = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = page.current;
    if (!element) return;
    const fit = () => setLayout(sheetLayout(element.clientWidth, element.clientHeight));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const undo = () => setSheet(undoStroke);
  const clear = () => setSheet(EMPTY_SHEET);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.metaKey) return;
      if (event.key === 'Escape') {
        // Capture phase: the kanji list behind would also close its pane on Esc.
        event.stopImmediatePropagation();
        onClose();
      }
      else if ((event.key.toLowerCase() === 'z' && event.ctrlKey) || (event.key === 'Backspace' && !event.ctrlKey)) {
        event.preventDefault();
        undo();
      } else if (event.key === 'Delete') clear();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  return (
    <div className="practice-sheet" role="dialog" aria-label={`Practice sheet: ${literal}`}>
      <header className="sheet-head">
        <span className="sheet-literal" lang="ja">
          {literal}
        </span>
        <span className="muted">
          {meanings.slice(0, 3).join(', ')} · {strokePaths.length} {strokePaths.length === 1 ? 'stroke' : 'strokes'}
        </span>
        <span className="sheet-tools">
          <button className="tool" disabled={sheet.history.length === 0} onClick={undo}>
            Undo <kbd>⌫</kbd>
          </button>
          <button className="tool" disabled={sheet.history.length === 0} onClick={clear}>
            New page <kbd>Del</kbd>
          </button>
          <button className="tool" onClick={onClose}>
            Close <kbd>Esc</kbd>
          </button>
        </span>
      </header>
      <OrderStrip strokePaths={strokePaths} />
      <div className="sheet-page" ref={page}>
        {layout && layout.cell > 0 && (
          <PenSheet
            layout={layout}
            cells={sheet.cells}
            strokePaths={strokePaths}
            onStrokeEnd={(index, stroke) => setSheet((s) => addStroke(s, index, stroke))}
          />
        )}
      </div>
      <p className="board-note muted">
        {penSeen
          ? 'Pen in use: only the pen draws now, so a resting hand or the mouse leaves no marks. Nothing here is graded or logged.'
          : 'Write with the pen (or the mouse). Once the pen has drawn, only the pen draws. Nothing here is graded or logged.'}
      </p>
    </div>
  );
}
