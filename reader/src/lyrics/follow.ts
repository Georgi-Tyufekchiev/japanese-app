import { useEffect } from 'react';

import { player } from '../overlay/player';
import { useOverlay } from '../overlay/store';
import { useLyrics } from './store';
import { lyricIndexAt } from './timing';

/** Where the song is on the lyrics' clock: the player's time less the song's timing correction. */
export function lyricsTime(): number | null {
  const video = player();
  return video ? video.time() - useLyrics.getState().offsetMs : null;
}

/**
 * Keeps the overlay's `index` at the line being sung, checking every frame and setting it only when it changes. The
 * panel and the line over the video both run it (the panel can be closed, the line can be off); they agree, so the
 * second one finds nothing to change.
 */
export function useFollowMusic(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const tick = () => {
      const ms = lyricsTime();
      if (ms !== null) {
        const index = lyricIndexAt(useLyrics.getState().lines, ms);
        if (index !== useOverlay.getState().index) useOverlay.setState({ index });
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);
}
