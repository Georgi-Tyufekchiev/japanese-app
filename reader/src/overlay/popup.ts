import { player } from './player';
import { useOverlay } from './store';

/** Whether the overlay paused the video for the popup, so closing it plays on (and only then). */
let pausedForPopup = false;

/** Opens a word's popup and pauses the video; the same word again closes it. */
export function openPopup(cue: number, piece: number): void {
  const current = useOverlay.getState().popup;
  if (current?.cue === cue && current.piece === piece) return closePopup();
  const video = player();
  if (video && !video.paused()) {
    video.pause();
    pausedForPopup = true;
  }
  useOverlay.setState({ popup: { cue, piece }, savePicker: false });
}

export function closePopup(): void {
  useOverlay.setState({ popup: null, savePicker: false });
  if (pausedForPopup) player()?.play();
  pausedForPopup = false;
}
