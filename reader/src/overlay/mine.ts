import { player } from './player';
import { mineLine, unmineLine } from './save';
import { useOverlay } from './store';

/** How long "Line saved · Undo" stays over the line. */
const NOTE_MS = 5000;
let noteTimer: ReturnType<typeof setTimeout> | undefined;

/** A line's place in what is playing (video or song, and its start), so the same line is never mined twice. */
export function mineId(cueIndex: number): string | null {
  const source = player()?.source();
  const cue = useOverlay.getState().cues[cueIndex];
  return source?.videoId && cue ? `${source.site}:${source.videoId}:${cue.startMs}` : null;
}

/** Whether the line was mined on this visit (＋ turns into ✓). */
export const isMined = (mined: Record<string, string>, cueIndex: number): boolean => {
  const id = mineId(cueIndex);
  return id !== null && id in mined;
};

/**
 * Mines a line (＋ on the line or in the transcript, X for the line on screen): a saved line with no word, a reading
 * list entry in KanjiApp with its grammar (docs/pc-reader.md 4.7). False when there is no line to save.
 */
export async function mineCue(cueIndex: number): Promise<boolean> {
  const id = mineId(cueIndex);
  if (!id) return false;
  if (id in useOverlay.getState().mined) return true;
  const key = await mineLine(cueIndex);
  if (!key) return false;
  useOverlay.setState((s) => ({ mined: { ...s.mined, [id]: key }, minedNote: { id, key } }));
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => useOverlay.setState({ minedNote: null }), NOTE_MS);
  return true;
}

/** Undo: the line just mined is taken back. */
export async function undoMine(): Promise<void> {
  const note = useOverlay.getState().minedNote;
  if (!note) return;
  clearTimeout(noteTimer);
  await unmineLine(note.key);
  useOverlay.setState((s) => {
    const mined = { ...s.mined };
    delete mined[note.id];
    return { mined, minedNote: null };
  });
}
