import type { GapMode } from '@/utils/gapRound';
import type { TaskKind } from '@/utils/gapTasks';

export const MODES: readonly GapMode[] = ['mix', 'read', 'meaning', 'listen'];

export const MODE_LABEL: Readonly<Record<GapMode, string>> = { read: 'Read', meaning: 'Meaning', listen: 'Listen', mix: 'Mix' };

/** What a line asks, over it in Mix. */
export const TASK_LABEL: Readonly<Record<TaskKind, string>> = { order: 'Build the line', sense: 'Line meaning' };

/** One line under the mode buttons (the prototype's wording). */
export const MODE_NOTE: Readonly<Record<GapMode, string>> = {
  read: 'Pick the missing word',
  meaning: 'Pick the Japanese for the meaning',
  listen: 'Catch the line by ear',
  mix: 'Gaps, line building and line meanings',
};

/** A song plays as the game with its video when it has one and its lyrics are timed. */
export const playsWithVideo = (song: { videoId: string | null; synced: boolean }): boolean => !!song.videoId && song.synced;
