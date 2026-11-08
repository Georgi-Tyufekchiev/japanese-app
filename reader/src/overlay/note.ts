import { useOverlay } from './store';

const NOTE_MS = 1600;
let timer: ReturnType<typeof setTimeout> | undefined;

/** A short note above the line after a key (Auto-pause on), gone after a moment. */
export function note(text: string, ms = NOTE_MS): void {
  clearTimeout(timer);
  useOverlay.setState({ note: text });
  timer = setTimeout(() => useOverlay.setState({ note: null }), ms);
}
