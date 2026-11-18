export interface PopupTarget {
  cue: number;
  piece: number;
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
  if (current && current.cue === target.cue && current.piece === target.piece) return closeMove(pausedForPopup);
  if (current) return { popup: target, video: 'none', pausedForPopup };
  return videoPlaying ? { popup: target, video: 'pause', pausedForPopup: true } : { popup: target, video: 'none', pausedForPopup: false };
}

/** Closing (a click on the open word, Esc, a click elsewhere): plays on only if the overlay paused for the popup. */
export function closeMove(pausedForPopup: boolean): PopupMove {
  return { popup: null, video: pausedForPopup ? 'play' : 'none', pausedForPopup: false };
}

/**
 * A pointer press that lands on a word is not "a click elsewhere": the word's own click decides (open, switch or
 * close). The outside-click handler runs before the word's handler, so it asks after the event has finished.
 */
let wordPress: number | null = null;
export const markWordPress = (stamp: number) => {
  wordPress = stamp;
};
export const isWordPress = (stamp: number) => wordPress === stamp;
