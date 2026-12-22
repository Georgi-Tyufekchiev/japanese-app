import { readStarter, starterNames, videoChanges, type StarterList } from '@/utils/songStarter';

import { getSongVideosFixed, setSongVideosFixed } from './db/deviceState';
import { correctSongNames, replaceSongVideos } from './db/songs';

let starter: StarterList | null = null;

/** The starter list shipped with the app (`assets/songs-starter.json`: names and ids, no lyrics), read on first use. */
export function loadStarter(): StarterList {
  if (!starter) starter = readStarter(require('../assets/songs-starter.json'));
  return starter;
}

/** Raise it when the list's videos change again. */
const VIDEOS_VERSION = 1;

/** Once per phone, so a video the learner picks again afterwards stays. */
async function correctVideos(): Promise<void> {
  if ((await getSongVideosFixed()) >= VIDEOS_VERSION) return;
  await replaceSongVideos(videoChanges(loadStarter()));
  await setSongVideosFixed(VIDEOS_VERSION);
}

let corrected: Promise<void> | null = null;

/**
 * Once per run: the songs already on the phone get the starter list's artist and title (LRCLIB's "Twice (25)" becomes
 * "TWICE"), and once per phone its album recordings where the music video was another cut than the lyrics. Never rejects;
 * the Songs tab, Reels and the gap game load their songs after it.
 */
export function correctStarterNames(): Promise<void> {
  if (!corrected) {
    corrected = Promise.resolve()
      .then(() => correctSongNames(starterNames(loadStarter())))
      .catch(() => undefined)
      .then(correctVideos)
      .catch(() => undefined);
  }
  return corrected;
}
