import { getDailyResults } from '@/services/db/daily';
import { DAILY_GAMES, type DailyGame, type DailyLevel, type DailyResult } from '@/types/daily';
import { parseChintoResult, chintoAnswered } from '@/utils/daily/chintoPlay';
import { crosswordCorrect, letterCells, parseCrosswordResult } from '@/utils/daily/crosswordPlay';
import { hiveCounts, hivePlayRank, parseHiveResult } from '@/utils/daily/hivePlay';
import { nakamaWon, parseNakamaResult } from '@/utils/daily/nakamaPlay';
import { narabekaeCounts, parseNarabekaeResult } from '@/utils/daily/narabekaePlay';
import { playedOn, puzzleDay, puzzlesWaiting } from '@/utils/daily/schedule';
import { parseWadoResult } from '@/utils/daily/wadoPlay';

import { levelFor, type DailyPrefs } from './prefs';

/** Games with a screen in this build; a game without one shows its tile as "coming soon" (docs/daily-games.md 10). */
export const PLAYABLE: readonly DailyGame[] = ['nakama', 'wado', 'hive', 'chinto', 'crossword', 'narabekae'];

export interface Tile {
  game: DailyGame;
  level: DailyLevel;
  /** The puzzle's day: today's, or an earlier one still waiting (docs/daily-games.md 7). */
  day: string;
  /** Puzzles after this one, up to today's. */
  waiting: number;
  result: DailyResult | null;
  /** What the tile says: "✓ ✓ ·", "一人前 · 14 / 31", "" when not started. */
  summary: string;
  state: 'new' | 'open' | 'solved' | 'over';
}

/** One line about a game's saved result. */
export function summarize(result: DailyResult): string {
  if (result.game === 'wado') {
    const play = parseWadoResult(result.result);
    if (play) return `${play.progress.map((p) => (p.status === 'solved' ? '✓' : p.status === 'revealed' ? '×' : '·')).join(' ')} · ${result.score ?? 0}`;
  }
  if (result.game === 'hive') {
    const play = parseHiveResult(result.result);
    if (play) {
      const { found, total } = hiveCounts(play);
      return `${hivePlayRank(play).name} · ${found} / ${total}`;
    }
  }
  if (result.game === 'nakama') {
    const play = parseNakamaResult(result.result);
    if (play) return nakamaWon(play) ? `✓ ${play.mistakes} ${play.mistakes === 1 ? 'mistake' : 'mistakes'}` : result.finishedAt ? '✗ 4 mistakes' : `${play.found.length} of 4 groups`;
  }
  if (result.game === 'chinto') {
    const play = parseChintoResult(result.result);
    if (play) return `${result.score ?? 0} · ${chintoAnswered(play)} of ${play.rounds.length}`;
  }
  if (result.game === 'crossword') {
    const play = parseCrosswordResult(result.result);
    if (play) return result.solved ? `✓ ${result.score ?? 0} points` : `${crosswordCorrect(play)} of ${letterCells(play.grid).length} cells`;
  }
  if (result.game === 'narabekae') {
    const play = parseNarabekaeResult(result.result);
    if (play) {
      const { stars, orders, done } = narabekaeCounts(play);
      return result.finishedAt ? `★ ${stars}/${play.puzzle.items.length} · in order ${orders}` : `${done} of ${play.puzzle.items.length}`;
    }
  }
  return result.solved ? 'solved' : result.finishedAt ? 'finished' : 'started';
}

export function tileFor(game: DailyGame, level: DailyLevel, result: DailyResult | null, day = result?.day ?? '', waiting = 0): Tile {
  if (!result) return { game, level, day, waiting, result, summary: '', state: 'new' };
  const state = result.solved && result.finishedAt ? 'solved' : result.finishedAt ? 'over' : result.solved ? 'solved' : 'open';
  return { game, level, day, waiting, result, summary: summarize(result), state };
}

/** The puzzle a game shows today at a level, and its result if it was started. */
export function puzzleFor(results: readonly DailyResult[], game: DailyGame, level: DailyLevel, today: string): { day: string; result: DailyResult | null } {
  const day = puzzleDay(results, game, level, today);
  return { day, result: results.find((r) => r.day === day && r.game === game && r.level === level) ?? null };
}

/**
 * One tile per game, each at the level the learner plays it, on the puzzle it is at: today's, or an earlier one that
 * waited (the other levels' puzzles are still in the table).
 */
export function dayTiles(results: readonly DailyResult[], today: string, prefs: DailyPrefs): Tile[] {
  return DAILY_GAMES.map((game) => {
    const level = levelFor(prefs, game);
    const { day, result } = puzzleFor(results, game, level, today);
    return tileFor(game, level, result, day, puzzlesWaiting(day, today));
  });
}

/** Games solved on `day` (played that day, whatever the puzzle's day) at any level: "Daily · 3 of 6". */
export const solvedOn = (results: readonly DailyResult[], day: string): number =>
  new Set(results.filter((r) => r.solved && playedOn(r) === day).map((r) => r.game)).size;

/** For the calendar: per day played, how many games were played and how many solved (distinct games). */
export function monthMarks(results: readonly DailyResult[]): Map<string, { played: number; solved: number }> {
  const played = new Map<string, Set<DailyGame>>();
  const solved = new Map<string, Set<DailyGame>>();
  for (const r of results) {
    const day = playedOn(r);
    if (!played.has(day)) played.set(day, new Set());
    played.get(day)!.add(r.game);
    if (r.solved) {
      if (!solved.has(day)) solved.set(day, new Set());
      solved.get(day)!.add(r.game);
    }
  }
  return new Map([...played].map(([day, games]) => [day, { played: games.size, solved: solved.get(day)?.size ?? 0 }]));
}

/** The results played on `day` (whatever the puzzle's day), in the games' order, then by level. */
export function playedOnDay(results: readonly DailyResult[], day: string): DailyResult[] {
  return results
    .filter((r) => playedOn(r) === day)
    .sort((a, b) => DAILY_GAMES.indexOf(a.game) - DAILY_GAMES.indexOf(b.game) || b.level - a.level || (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

/** The first day of the month `months` after (or before) the month `day` is in. */
export function shiftMonth(day: string, months: number): string {
  const [y, m] = day.split('-').map(Number);
  const d = new Date(y, m - 1 + months, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

/** First and last day (YYYY-MM-DD) of the month `day` is in. */
export function monthRange(day: string): { from: string; to: string; days: number } {
  const [y, m] = day.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(days)}`, days };
}

export interface Overview {
  /** Today. */
  day: string;
  prefs: DailyPrefs;
  /** Every result, every game and level: a waiting puzzle may be months old (a few rows a day, so it stays small). */
  results: DailyResult[];
}

export async function loadOverview(day: string, prefs: DailyPrefs): Promise<Overview> {
  return { day, prefs, results: await getDailyResults() };
}
