import type { TaskKind } from '@/utils/gapTasks';

/** What a whole line asks. */
export const TASK_LABEL: Readonly<Record<TaskKind, string>> = { order: 'Build the line', sense: 'Line meaning' };

/** A song plays as the game with its video when it has one and its lyrics are timed. */
export const playsWithVideo = (song: { videoId: string | null; synced: boolean }): boolean => !!song.videoId && song.synced;
