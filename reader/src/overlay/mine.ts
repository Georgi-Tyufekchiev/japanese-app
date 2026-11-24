import { keepClip } from '../clips/recorder';
import { mineId } from './lineId';
import { note } from './note';
import { minedKeysHere, minedLineKey, mineLine, unmineLine } from './save';
import { useOverlay } from './store';

/** How long "Line saved · Undo" stays over the line. */
const NOTE_MS = 5000;
let noteTimer: ReturnType<typeof setTimeout> | undefined;

export { mineId };

/** Whether the line is saved on its own: mined on this visit, or before (＋ turns into ✓). */
export const isMined = (mined: Record<string, string>, cueIndex: number): boolean => {
  const id = mineId(cueIndex);
  return id !== null && id in mined;
};

/**
 * Mines a line (＋ on the line or in the transcript, X for the line on screen): a saved line with no word, a reading
 * list entry in KanjiApp with its grammar (docs/pc-reader.md 4.7). False when there is no line to save. Undo is offered
 * only for a line this made: one saved before (on another visit, or brought by a merge) is left as it was.
 */
export async function mineCue(cueIndex: number): Promise<boolean> {
  const id = mineId(cueIndex);
  if (!id) return false;
  if (id in useOverlay.getState().mined) return true;
  const saved = await mineLine(cueIndex);
  if (!saved) return false;
  const { key, created } = saved;
  // Its sound, when the recorder has the line (docs/pc-reader.md 4.7, audio clips). A line saved before keeps the
  // clip it has: mining it again never replaces that recording.
  if (created) keepClip(cueIndex, key);
  useOverlay.setState((s) => ({ mined: { ...s.mined, [id]: key } }));
  if (!created) {
    note('This line is saved');
    return true;
  }
  useOverlay.setState({ minedNote: { id, key } });
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => useOverlay.setState({ minedNote: null }), NOTE_MS);
  return true;
}

/**
 * The lines of what is playing that were mined before show ✓ from the start (one request for the whole track), so ＋
 * is never offered on a line that is saved already. `isCurrent` says whether the track is still the one on screen.
 */
export async function loadMined(isCurrent: () => boolean): Promise<void> {
  const keys = await minedKeysHere();
  if (keys.size === 0 || !isCurrent()) return;
  const found: Record<string, string> = {};
  useOverlay.getState().cues.forEach((_, i) => {
    const id = mineId(i);
    const key = minedLineKey(i);
    if (id && key && keys.has(key)) found[id] = key;
  });
  if (Object.keys(found).length > 0) useOverlay.setState((s) => ({ mined: { ...s.mined, ...found } }));
}

/** Undo: the line just mined is taken back. */
export async function undoMine(): Promise<void> {
  // Only a line this visit's mining made has a note (mineCue): a line saved before is never deleted here.
  const just = useOverlay.getState().minedNote;
  if (!just) return;
  clearTimeout(noteTimer);
  await unmineLine(just.key);
  useOverlay.setState((s) => {
    const mined = { ...s.mined };
    delete mined[just.id];
    const clipped = { ...s.clipped };
    delete clipped[just.id];
    return { mined, clipped, minedNote: null };
  });
}
