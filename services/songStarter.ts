import { readStarter, starterNames, type StarterList } from '@/utils/songStarter';

import { correctSongNames } from './db/songs';

let starter: StarterList | null = null;

/** The starter list shipped with the app (`assets/songs-starter.json`: names and ids, no lyrics), read on first use. */
export function loadStarter(): StarterList {
  if (!starter) starter = readStarter(require('../assets/songs-starter.json'));
  return starter;
}

let corrected: Promise<void> | null = null;

/**
 * Once per run: the songs already on the phone get the starter list's artist and title (LRCLIB's "Twice (25)" becomes
 * "TWICE"). Never rejects; the Songs tab loads its songs after it.
 */
export function correctStarterNames(): Promise<void> {
  if (!corrected) {
    corrected = Promise.resolve()
      .then(() => correctSongNames(starterNames(loadStarter())))
      .then(() => undefined)
      .catch(() => undefined);
  }
  return corrected;
}
