import { player } from './player';
import { closeMove, clickWord, type PopupMove } from './popupToggle';
import { useOverlay } from './store';

/** Whether the overlay paused the video for the popup, so closing it plays on (and only then). */
let pausedForPopup = false;

function apply(move: PopupMove): void {
  pausedForPopup = move.pausedForPopup;
  useOverlay.setState({ popup: move.popup, savePicker: false });
  if (move.video === 'pause') player()?.pause();
  else if (move.video === 'play') player()?.play();
}

/** A click on a word: opens its popup and pauses; the same word again closes it and plays on; another word switches. */
export function openPopup(cue: number, piece: number, place: 'line' | 'panel' = 'line'): void {
  const playing = !!player() && !player()!.paused();
  apply(clickWord(useOverlay.getState().popup, { cue, piece, place }, playing, pausedForPopup));
}

export function closePopup(): void {
  apply(closeMove(pausedForPopup));
}
