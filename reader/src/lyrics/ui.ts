import { browser } from 'wxt/browser';
import { create } from 'zustand';

import { LYRICS_ON_VIDEO_KEY, readLineOnVideo } from './onVideo';
import type { SongStatus } from './status';

/** Open or closed, for this PC (the × on the panel, the tab that brings it back). Open until the learner closes it. */
const KEY = 'onigi-reader:songs-panel';

interface SongsUi {
  open: boolean;
  /** Full-screen lyrics over the video (YouTube) while the video is full screen; L turns them off and on. */
  fullShown: boolean;
  /** The line being sung over the video like a caption ("On the video" in the panel); on at first, kept for this PC. */
  lineOnVideo: boolean;
  status: SongStatus;
}

export const useSongsUi = create<SongsUi>(() => ({ open: true, fullShown: true, lineOnVideo: true, status: { kind: 'idle' } }));

export async function loadSongsPanel(): Promise<void> {
  try {
    const kept = await browser.storage.local.get([KEY, LYRICS_ON_VIDEO_KEY]);
    if (kept[KEY] === false) useSongsUi.setState({ open: false });
    useSongsUi.setState({ lineOnVideo: readLineOnVideo(kept[LYRICS_ON_VIDEO_KEY]) });
  } catch {
    // Storage unavailable: open, the default.
  }
}

export function setSongsPanel(open: boolean): void {
  useSongsUi.setState({ open });
  void browser.storage.local.set({ [KEY]: open }).catch(() => undefined);
}

/** Turns the line over the video on or off; kept for this PC. */
export function setLineOnVideo(lineOnVideo: boolean): void {
  useSongsUi.setState({ lineOnVideo });
  void browser.storage.local.set({ [LYRICS_ON_VIDEO_KEY]: lineOnVideo }).catch(() => undefined);
}
