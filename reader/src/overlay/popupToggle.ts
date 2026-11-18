export interface PopupTarget {
  cue: number;
  piece: number;
  /** Where the word was clicked: the line on the video (the default) or the lyrics panel. */
  place?: 'line' | 'panel';
}

/** The same word in the same place: a click on it closes its card. */
function sameWord(a: PopupTarget, b: PopupTarget): boolean {
  return a.cue === b.cue && a.piece === b.piece && (a.place ?? 'line') === (b.place ?? 'line');
}

export interface PopupMove {
  popup: PopupTarget | null;
  /** What to do with the video: pause it, play on, or leave it. */
  video: 'pause' | 'play' | 'none';
  /** Whether the overlay now holds the video paused for the popup. */
  pausedForPopup: boolean;
}

/**
 * A click on a word. The same word while its popup is open closes it and plays on (only if the overlay paused for it);
 * another word switches the popup and leaves the video as it is; a first click pauses a playing video.
 */
export function clickWord(
  current: PopupTarget | null,
  target: PopupTarget,
  videoPlaying: boolean,
  pausedForPopup: boolean,
): PopupMove {
  if (current && sameWord(current, target)) return closeMove(pausedForPopup);
  if (current) return { popup: target, video: 'none', pausedForPopup };
  return videoPlaying ? { popup: target, video: 'pause', pausedForPopup: true } : { popup: target, video: 'none', pausedForPopup: false };
}

/** Closing (a click on the open word, Esc, a click elsewhere): plays on only if the overlay paused for the popup. */
export function closeMove(pausedForPopup: boolean): PopupMove {
  return { popup: null, video: pausedForPopup ? 'play' : 'none', pausedForPopup: false };
}

/**
 * Whether a pointer press landed on one of the line's words. Asked of the shadow root by position, not by listening
 * for the word's own pointerdown: the site's player may stop that event before it reaches the overlay, and then the
 * press looked like "a click elsewhere" and closed the popup just before the word's click reopened it.
 */
export function pressedOnWord(root: { elementFromPoint(x: number, y: number): Element | null } | null, x: number, y: number): boolean {
  return !!root?.elementFromPoint(x, y)?.closest('.onigi-token');
}
