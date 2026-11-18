import { holdPause, releasePause } from './pauseHold';
import { useOverlay } from './store';

/** Opens a word's popup and pauses the video; the same word again closes it. */
export function openPopup(cue: number, piece: number): void {
  const current = useOverlay.getState().popup;
  if (current?.cue === cue && current.piece === piece) return closePopup();
  holdPause('popup');
  useOverlay.setState({ popup: { cue, piece }, savePicker: false });
}

export function closePopup(): void {
  useOverlay.setState({ popup: null, savePicker: false });
  releasePause('popup');
}
