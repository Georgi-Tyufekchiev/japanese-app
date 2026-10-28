import { useEffect, useMemo, useState } from 'react';
import { create } from 'zustand';

import { analyseStrokes, describeFeedback } from '@/utils/strokeFeedback';

import { PenCanvas, usePenStore } from './PenCanvas';
import { FlaggedStroke, ReferenceLayer, StrokeAnimationLayer, useStrokePlayer } from './strokes';
import type { InkStroke } from './pen';

export type HintKind = 'outline' | 'replay';

/** Grid on or off, kept across kanji while Study is open (as KanjiApp's canvas store). */
const useBoardStore = create<{ showGrid: boolean; toggleGrid: () => void }>((set) => ({
  showGrid: true,
  toggleGrid: () => set((s) => ({ showGrid: !s.showGrid })),
}));

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * The canvas with its tools (undo, clear, grid, outline, stroke-order replay), the `Drawn: X / Expected: Y` counter,
 * and after Reveal the reference over the drawing with KanjiApp's stroke feedback. Each tool has a key. Remount
 * (change `key`) for a new kanji.
 */
export function WritingBoard({
  strokePaths,
  size,
  revealed,
  introduce = false,
  strokeFeedback = true,
  onHint,
  onDrawnCountChange,
}: {
  strokePaths: string[];
  size: number;
  /** The correct strokes over the drawing, for checking; no more ink. */
  revealed: boolean;
  /** Meeting a new kanji: the outline on and the stroke order playing once, to trace. */
  introduce?: boolean;
  /** After Reveal, point out strokes drawn backwards or out of order (the `writing` setting). */
  strokeFeedback?: boolean;
  onHint?: (kind: HintKind) => void;
  onDrawnCountChange?: (count: number) => void;
}) {
  const { showGrid, toggleGrid } = useBoardStore();
  const penSeen = usePenStore((s) => s.penSeen);
  const [strokes, setStrokes] = useState<InkStroke[]>([]);
  const [outline, setOutline] = useState(introduce);
  const player = useStrokePlayer(strokePaths, { autoPlay: introduce });

  const change = (next: InkStroke[]) => {
    setStrokes(next);
    onDrawnCountChange?.(next.length);
  };
  const undo = () => !revealed && strokes.length > 0 && change(strokes.slice(0, -1));
  const clear = () => {
    if (revealed) return;
    player.stop();
    change([]);
  };
  const toggleOutline = () => {
    if (!outline) onHint?.('outline');
    setOutline(!outline);
  };
  const replay = () => {
    onHint?.('replay');
    player.toggle();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.metaKey || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if ((key === 'z' && event.ctrlKey) || (key === 'backspace' && !event.ctrlKey)) {
        event.preventDefault();
        undo();
      } else if (event.ctrlKey) {
        return;
      } else if (key === 'delete') clear();
      else if (key === 'o') toggleOutline();
      else if (key === 'r') replay();
      else if (key === 'g') toggleGrid();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Only once revealed: feedback while writing would interrupt, and the answer is hidden until then.
  const feedback = useMemo(
    () =>
      revealed && strokeFeedback && strokes.length > 0
        ? analyseStrokes(
            strokes.map((s) => s.points),
            strokePaths,
          )
        : null,
    [revealed, strokeFeedback, strokes, strokePaths],
  );
  const feedbackLine = feedback ? describeFeedback(feedback) : null;
  const flagged = feedback ? [...new Set(feedback.issues.map((issue) => issue.reference))] : [];

  const expected = strokePaths.length;
  const drawn = strokes.length;
  const counter = drawn === expected ? 'sage' : drawn > expected || revealed ? 'amber' : 'plain';

  return (
    <div className="board">
      <div className="board-tools">
        <Tool label="Undo" keyLabel="⌫" disabled={drawn === 0 || revealed} onClick={undo} />
        <Tool label="Clear" keyLabel="Del" disabled={(drawn === 0 && !player.fractions) || revealed} onClick={clear} />
        <Tool label="Outline" keyLabel="O" active={outline} onClick={toggleOutline} />
        <Tool label={player.playing ? 'Pause' : 'Stroke order'} keyLabel="R" active={player.playing} onClick={replay} />
        <Tool label={`${player.speed}×`} onClick={player.cycleSpeed} />
        <Tool label="Grid" keyLabel="G" active={showGrid} onClick={toggleGrid} />
      </div>
      <PenCanvas
        size={size}
        strokes={strokes}
        onStrokeEnd={(stroke) => change([...strokes, stroke])}
        showGrid={showGrid}
        disabled={revealed}
        underlay={outline ? <ReferenceLayer strokePaths={strokePaths} className="outline" /> : null}
        overlay={
          <>
            {revealed && <ReferenceLayer strokePaths={strokePaths} className="reference" />}
            {flagged.map((index) => (
              <FlaggedStroke key={index} d={strokePaths[index]} />
            ))}
            {player.fractions && <StrokeAnimationLayer strokePaths={strokePaths} fractions={player.fractions} />}
          </>
        }
      >
        <span className={`board-counter ${counter}`} aria-label={`Drawn ${drawn} of ${expected} strokes`}>
          Drawn: {drawn} / Expected: {expected}
        </span>
      </PenCanvas>
      {feedbackLine && (
        <p className={`board-feedback ${feedbackLine.ok ? 'ok' : 'look'}`} aria-live="polite">
          {feedbackLine.text}
        </p>
      )}
      <p className="board-note muted">
        {penSeen
          ? 'Pen in use: only the pen draws now, so a resting hand or the mouse leaves no marks.'
          : 'Write with the pen (or the mouse). Once the pen has drawn, only the pen draws.'}
      </p>
    </div>
  );
}

function Tool({
  label,
  keyLabel,
  active = false,
  disabled = false,
  onClick,
}: {
  label: string;
  keyLabel?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" className={`tool${active ? ' on' : ''}`} disabled={disabled} onClick={onClick} aria-pressed={active}>
      {label} {keyLabel && <kbd>{keyLabel}</kbd>}
    </button>
  );
}
