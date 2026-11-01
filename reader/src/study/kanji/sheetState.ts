import type { InkStroke } from '../../ink/pen';

/** The sheet's writing: strokes per square, and which square each stroke went into (for Undo). */
export interface SheetState {
  cells: InkStroke[][];
  history: number[];
}

export const EMPTY_SHEET: SheetState = { cells: [], history: [] };

export function addStroke(state: SheetState, index: number, stroke: InkStroke): SheetState {
  const cells = [...state.cells];
  cells[index] = [...(cells[index] ?? []), stroke];
  return { cells, history: [...state.history, index] };
}

/** Removes the most recent stroke, wherever it went. */
export function undoStroke(state: SheetState): SheetState {
  const index = state.history[state.history.length - 1];
  if (index === undefined) return state;
  const cells = [...state.cells];
  cells[index] = (cells[index] ?? []).slice(0, -1);
  return { cells, history: state.history.slice(0, -1) };
}
