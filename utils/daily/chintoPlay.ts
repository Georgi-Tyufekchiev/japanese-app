import type { DailyLevel } from '@/types/daily';

import { chintoExtremes, matchChinto, type ChintoAnswer, type ChintoPrompt, type ChintoPuzzle } from './chinto';

/**
 * Playing 珍答 Chintō (docs/daily-games.md 3.4): seven prompts, one answer each; the rarer a valid answer, the more it
 * scores. Pure: an answer is the typed text (spelling or reading), a timeout is an action, so a screen with or without
 * a timer (the Relaxed switch) uses the same rules. The saved result is compact: each prompt's own answer and its
 * most common and rarest answers, not the hundreds of valid ones (those are regenerated from the dictionary to resume).
 */

/** Answered prompts needed for the day to count as solved. */
export const CHINTO_SOLVED_ANSWERS = 4;

/** An answer as kept: enough to show it and to save the word. */
export interface ChintoLite {
  wordId: number;
  text: string;
  reading: string;
  gloss: string;
  score: number;
}

export const lite = (a: ChintoAnswer): ChintoLite => ({ wordId: a.wordId, text: a.text, reading: a.reading, gloss: a.gloss, score: a.score });

export interface ChintoRound {
  status: 'open' | 'scored' | 'passed' | 'timeout';
  /** What was typed. */
  input: string;
  /** The word scored (the most common the input finds, unless the learner picked another). */
  chosen: ChintoLite | null;
  /** Other valid words the same input finds ("Did you mean…"), including the one not chosen. */
  alternatives: ChintoLite[];
  /** Tries that found nothing. */
  misses: number;
}

export interface ChintoPromptView {
  key: string;
  text: string;
  total: number;
  common: ChintoLite;
  rarest: ChintoLite;
}

export interface ChintoPlay {
  day: string;
  level: DailyLevel;
  /** The Relaxed switch: no timer. */
  relaxed: boolean;
  prompts: ChintoPromptView[];
  rounds: ChintoRound[];
}

export function newChintoPlay(puzzle: ChintoPuzzle, relaxed: boolean): ChintoPlay {
  return {
    day: puzzle.day,
    level: puzzle.level,
    relaxed,
    prompts: puzzle.prompts.map((p) => {
      const { common, rarest } = chintoExtremes(p);
      return { key: p.key, text: p.text, total: p.answers.length, common: lite(common), rarest: lite(rarest) };
    }),
    rounds: puzzle.prompts.map(() => ({ status: 'open' as const, input: '', chosen: null, alternatives: [], misses: 0 })),
  };
}

const withRound = (play: ChintoPlay, index: number, round: ChintoRound): ChintoPlay => ({
  ...play,
  rounds: play.rounds.map((r, i) => (i === index ? round : r)),
});

/** The first prompt not yet answered, or null when all are. */
export const chintoCurrent = (play: ChintoPlay): number | null => {
  const i = play.rounds.findIndex((r) => r.status === 'open');
  return i < 0 ? null : i;
};

export const chintoFinished = (play: ChintoPlay): boolean => chintoCurrent(play) === null;
export const chintoAnswered = (play: ChintoPlay): number => play.rounds.filter((r) => r.status === 'scored').length;
export const chintoScore = (play: ChintoPlay): number => play.rounds.reduce((sum, r) => sum + (r.chosen?.score ?? 0), 0);
export const chintoSolved = (play: ChintoPlay): boolean => chintoFinished(play) && chintoAnswered(play) >= CHINTO_SOLVED_ANSWERS;

/** Whether the prompts of a regenerated puzzle are the ones this play was made with (the dictionary may have been rebuilt). */
export const sameChintoPrompts = (play: ChintoPlay, puzzle: ChintoPuzzle): boolean =>
  play.prompts.length === puzzle.prompts.length && play.prompts.every((p, i) => p.key === puzzle.prompts[i].key);

/** An answer to prompt `index`: scored, or a miss that finds no valid word (nothing lost, the prompt stays open). */
export function chintoAnswer(
  play: ChintoPlay,
  prompt: ChintoPrompt,
  index: number,
  input: string,
): { play: ChintoPlay; outcome: 'scored' | 'miss' | 'ignored' } {
  const round = play.rounds[index];
  if (!round || round.status !== 'open' || input.trim() === '') return { play, outcome: 'ignored' };
  const match = matchChinto(prompt, input);
  if (!match) return { play: withRound(play, index, { ...round, misses: round.misses + 1 }), outcome: 'miss' };
  const next: ChintoRound = { ...round, status: 'scored', input: input.trim(), chosen: lite(match.answer), alternatives: match.others.map(lite) };
  return { play: withRound(play, index, next), outcome: 'scored' };
}

/** Gives the prompt up (Pass), or lets its 25 seconds run out: it scores nothing. */
export function chintoSkip(play: ChintoPlay, index: number, reason: 'passed' | 'timeout'): ChintoPlay {
  const round = play.rounds[index];
  if (!round || round.status !== 'open') return play;
  return withRound(play, index, { ...round, status: reason });
}

/** "Did you mean…": switches a scored answer to another word the same input finds (its score follows). */
export function chintoPick(play: ChintoPlay, index: number, wordId: number): ChintoPlay {
  const round = play.rounds[index];
  if (!round || round.status !== 'scored' || !round.chosen || round.chosen.wordId === wordId) return play;
  const picked = round.alternatives.find((a) => a.wordId === wordId);
  if (!picked) return play;
  return withRound(play, index, { ...round, chosen: picked, alternatives: [round.chosen, ...round.alternatives.filter((a) => a.wordId !== wordId)] });
}

/** Closes the prompts still open (the puzzle changed under a saved game): they count as passed. */
export const chintoAbandon = (play: ChintoPlay): ChintoPlay => ({
  ...play,
  rounds: play.rounds.map((r) => (r.status === 'open' ? { ...r, status: 'passed' as const } : r)),
});

/** Every word to save after the round: the learner's own answers, and each prompt's most common and rarest. */
export function chintoWordIds(play: ChintoPlay): number[] {
  const ids: number[] = [];
  play.rounds.forEach((r, i) => {
    if (r.chosen) ids.push(r.chosen.wordId);
    ids.push(play.prompts[i].common.wordId, play.prompts[i].rarest.wordId);
  });
  return [...new Set(ids)];
}

export function toChintoResult(play: ChintoPlay): { solved: boolean; finished: boolean; score: number; result: string } {
  return { solved: chintoSolved(play), finished: chintoFinished(play), score: chintoScore(play), result: JSON.stringify({ v: 1, ...play }) };
}

export function parseChintoResult(json: string): ChintoPlay | null {
  try {
    const s = JSON.parse(json) as Partial<ChintoPlay> & { v?: number };
    if (!s || s.v !== 1 || typeof s.day !== 'string' || !Array.isArray(s.prompts) || !Array.isArray(s.rounds)) return null;
    if (s.prompts.length === 0 || s.prompts.length !== s.rounds.length) return null;
    return { day: s.day, level: s.level as DailyLevel, relaxed: s.relaxed === true, prompts: s.prompts, rounds: s.rounds };
  } catch {
    return null;
  }
}
