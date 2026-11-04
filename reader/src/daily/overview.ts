import { getDailyResults } from '@/services/db/daily';
import { DAILY_GAMES, type DailyGame, type DailyLevel, type DailyResult } from '@/types/daily';
import { parseChintoResult, chintoAnswered } from '@/utils/daily/chintoPlay';
import { crosswordCorrect, letterCells, parseCrosswordResult } from '@/utils/daily/crosswordPlay';
import { hiveCounts, hivePlayRank, parseHiveResult } from '@/utils/daily/hivePlay';
import { nakamaWon, parseNakamaResult } from '@/utils/daily/nakamaPlay';
import { parseWadoResult } from '@/utils/daily/wadoPlay';

import { levelFor, type DailyPrefs } from './prefs';

/** Games with a screen in this build; the others show their tile as "soon" (docs/daily-games.md 10). */
export const PLAYABLE: readonly DailyGame[] = ['nakama', 'wado', 'hive', 'chinto', 'crossword'];

export interface Tile {
  game: DailyGame;
  level: DailyLevel;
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
  return result.solved ? 'solved' : result.finishedAt ? 'finished' : 'started';
}

export function tileFor(game: DailyGame, level: DailyLevel, result: DailyResult | null): Tile {
  if (!result) return { game, level, result, summary: '', state: 'new' };
  const state = result.solved && result.finishedAt ? 'solved' : result.finishedAt ? 'over' : result.solved ? 'solved' : 'open';
  return { game, level, result, summary: summarize(result), state };
}

/** One tile per game for `day`, each at the level the learner plays it (the day's other levels are still in the table). */
export function dayTiles(results: readonly DailyResult[], day: string, prefs: DailyPrefs): Tile[] {
  return DAILY_GAMES.map((game) => {
    const level = levelFor(prefs, game);
    return tileFor(game, level, results.find((r) => r.day === day && r.game === game && r.level === level) ?? null);
  });
}

/** Games solved on `day` at any level: "Daily · 3 of 6". */
export const solvedOn = (results: readonly DailyResult[], day: string): number =>
  new Set(results.filter((r) => r.day === day && r.solved).map((r) => r.game)).size;

/** For the calendar: per day, how many games were played and how many solved (distinct games). */
export function monthMarks(results: readonly DailyResult[]): Map<string, { played: number; solved: number }> {
  const played = new Map<string, Set<DailyGame>>();
  const solved = new Map<string, Set<DailyGame>>();
  for (const r of results) {
    if (!played.has(r.day)) played.set(r.day, new Set());
    played.get(r.day)!.add(r.game);
    if (r.solved) {
      if (!solved.has(r.day)) solved.set(r.day, new Set());
      solved.get(r.day)!.add(r.game);
    }
  }
  return new Map([...played].map(([day, games]) => [day, { played: games.size, solved: solved.get(day)?.size ?? 0 }]));
}

/** First and last day (YYYY-MM-DD) of the month `day` is in. */
export function monthRange(day: string): { from: string; to: string; days: number } {
  const [y, m] = day.split('-').map(Number);
  const days = new Date(y, m, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return { from: `${y}-${pad(m)}-01`, to: `${y}-${pad(m)}-${pad(days)}`, days };
}

export interface Overview {
  day: string;
  prefs: DailyPrefs;
  /** The whole month's results, every game and level. */
  results: DailyResult[];
}

export async function loadOverview(day: string, prefs: DailyPrefs): Promise<Overview> {
  const { from, to } = monthRange(day);
  return { day, prefs, results: await getDailyResults(from, to) };
}
