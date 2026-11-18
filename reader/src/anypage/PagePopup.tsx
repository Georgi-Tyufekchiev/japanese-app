import { Popup } from '../overlay/Overlay';
import { useOverlay } from '../overlay/store';
import { usePlace } from './place';

/** The word's card on a web page: the video overlay's popup, placed beside the word instead of over a line. */
export function PagePopup() {
  const popup = useOverlay((s) => s.popup);
  const line = useOverlay((s) => (s.popup ? (s.lines[s.popup.cue] ?? null) : null));
  const note = useOverlay((s) => s.note);
  const place = usePlace((s) => s.place);
  if (!popup || !line || !place) return null;
  const { left, top, bottom } = place;
  return (
    <div className="onigi-anchor ov-scale" style={{ left, top, bottom }}>
      <Popup key={`${popup.cue}:${popup.piece}:${line.text}`} line={line} pieceIndex={popup.piece} />
      {note && (
        <p className="onigi-note" lang="en">
          {note}
        </p>
      )}
    </div>
  );
}
