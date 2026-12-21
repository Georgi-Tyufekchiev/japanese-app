import { readStarter, type StarterList } from '@/utils/songStarter';

let starter: StarterList | null = null;

/** The starter list shipped with the app (`assets/songs-starter.json`: names and ids, no lyrics), read on first use. */
export function loadStarter(): StarterList {
  if (!starter) starter = readStarter(require('../assets/songs-starter.json'));
  return starter;
}
