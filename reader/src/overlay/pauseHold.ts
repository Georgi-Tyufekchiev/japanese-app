import { player } from './player';

/**
 * Why the video is held: a word's popup, or a line's card in the panel (docs/pc-redesign.md P9). The first reason
 * pauses a video that is playing; when the last one goes the video plays on, but only if the overlay was what paused it
 * (a video the learner had already paused stays paused). A popup opened over an open card, and the card closed first,
 * leave the video paused until the popup closes too.
 */
const holds = new Set<string>();
let pausedByUs = false;

export function holdPause(reason: string): void {
  if (holds.size === 0) {
    const video = player();
    if (video && !video.paused()) {
      video.pause();
      pausedByUs = true;
    }
  }
  holds.add(reason);
}

/**
 * Lets go of a reason. `settle` waits a moment first, for a card replaced by another (one unmounts as the next
 * mounts), so the video does not play and pause again between them.
 */
export function releasePause(reason: string, settle = false): void {
  holds.delete(reason);
  const resume = () => {
    if (holds.size > 0 || !pausedByUs) return;
    pausedByUs = false;
    player()?.play();
  };
  if (settle) setTimeout(resume, 0);
  else resume();
}

/** Whether anything holds the video now (for tests). */
export const isHeld = (): boolean => holds.size > 0;
