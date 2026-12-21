import type { GapMode } from '@/utils/gapRound';

export const MODES: readonly GapMode[] = ['read', 'meaning', 'listen', 'mix'];

export const MODE_LABEL: Readonly<Record<GapMode, string>> = { read: 'Read', meaning: 'Meaning', listen: 'Listen', mix: 'Mix' };

/** One line under the mode buttons (the prototype's wording). */
export const MODE_NOTE: Readonly<Record<GapMode, string>> = {
  read: 'Pick the missing word',
  meaning: 'Pick the Japanese for the meaning',
  listen: 'Catch the line by ear',
  mix: 'Read, Meaning and Listen in turn',
};

/** A song plays as the game with its video when it has one and its lyrics are timed. */
export const playsWithVideo = (song: { videoId: string | null; synced: boolean }): boolean => !!song.videoId && song.synced;
