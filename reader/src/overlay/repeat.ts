import { jumpTarget } from '../subtitles/timing';
import { note } from './note';
import { INTO_LINE_MS } from './panelState';
import { player } from './player';
import { closePopup } from './popup';
import { useOverlay } from './store';

/** "Repeat this line 3 times" (shadowing): the line played this often, with a pause to say it along before each repeat. */
const TIMES = 3;
const PAUSE_MS = 1500;
let timer: ReturnType<typeof setTimeout> | undefined;

export function stopRepeat(): void {
  clearTimeout(timer);
  useOverlay.setState({ repeat: null });
}

/** Starts on the line on screen (or the last one said); a second time stops it. */
export function repeatLine(): void {
  const state = useOverlay.getState();
  const video = player();
  if (!video || state.cues.length === 0) return;
  if (state.repeat) {
    stopRepeat();
    return note('Repeating stopped');
  }
  const target = jumpTarget(state.cues, video.time(), 0);
  const cue = state.index >= 0 ? state.index : state.cues.findIndex((c) => c.startMs === target);
  if (cue < 0) return note('No line to repeat');
  if (state.popup) closePopup();
  useOverlay.setState({ repeat: { cue, left: TIMES - 1 } });
  video.seek(state.cues[cue].startMs + INTO_LINE_MS);
  if (video.paused()) video.play();
  note(`This line ${TIMES} times: say it along`);
}

/** Called when the line on screen changes from `previous`: the repeated line, ended, plays again until it is done. */
export function repeatOn(previous: number): void {
  const { repeat, cues, index } = useOverlay.getState();
  if (!repeat || previous !== repeat.cue || index === repeat.cue) return;
  const video = player();
  const cue = cues[repeat.cue];
  if (!video || !cue || repeat.left === 0) return stopRepeat();
  const next = { cue: repeat.cue, left: repeat.left - 1 };
  useOverlay.setState({ repeat: next });
  video.pause();
  clearTimeout(timer);
  timer = setTimeout(() => {
    // Stopped, another line asked for, or another video meanwhile: leave the video alone.
    if (useOverlay.getState().repeat !== next || useOverlay.getState().cues !== cues) return;
    video.seek(cue.startMs + INTO_LINE_MS);
    video.play();
  }, PAUSE_MS);
}
