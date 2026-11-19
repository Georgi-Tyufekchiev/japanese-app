import { player } from './player';
import { useOverlay } from './store';

/** A line's place in what is playing (video or song, and its start), so the same line is never mined twice. */
export function mineId(cueIndex: number): string | null {
  const source = player()?.source();
  const cue = useOverlay.getState().cues[cueIndex];
  return source?.videoId && cue ? `${source.site}:${source.videoId}:${cue.startMs}` : null;
}
