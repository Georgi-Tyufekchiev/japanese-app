import type { DailyGame, DailyLevel } from '@/types/daily';

import { chintoScore, type ChintoPlay } from './chintoPlay';
import { crosswordScore, isBlock, letterCells, type CrosswordPlay } from './crosswordPlay';
import { hiveCounts, hivePlayRank, type HivePlay } from './hivePlay';
import { nakamaWon, type NakamaPlay } from './nakamaPlay';
import { narabekaeCounts, narabekaeOutcome, type NarabekaePlay } from './narabekaePlay';
import { wadoScore, type WadoPlay } from './wadoPlay';

/**
 * The text a result is shared as (docs/daily-games.md 2, copied to the clipboard): the game, day and level, then a grid of
 * squares that gives nothing of the answers away.
 */

export const GAME_TITLES: Readonly<Record<DailyGame, { ja: string; name: string }>> = {
  nakama: { ja: '仲間', name: 'Nakama' },
  wado: { ja: '和同開珎', name: 'Wadō' },
  hive: { ja: '巣', name: 'Hive' },
  chinto: { ja: '珍答', name: 'Chintō' },
  crossword: { ja: 'クロスワード', name: 'Crossword' },
  narabekae: { ja: '並べ替え', name: 'Narabekae' },
};

export const levelLabel = (level: DailyLevel): string => `N${level}`;

/** "和同開珎 Wadō · 2026-11-04 · N4". */
export const shareHeader = (game: DailyGame, day: string, level: DailyLevel): string =>
  `${GAME_TITLES[game].ja} ${GAME_TITLES[game].name} · ${day} · ${levelLabel(level)}`;

/** 🟩 solved cleanly, 🟨 solved with hints or misses, ⬛ given up, ⬜ not tried. */
export function wadoShare(play: WadoPlay): string {
  const squares = play.progress.map((p) =>
    p.status === 'open' ? '⬜' : p.status === 'revealed' ? '⬛' : p.hints === 0 && p.guesses.length === 0 ? '🟩' : '🟨',
  );
  return `${shareHeader('wado', play.day, play.level)}\n${squares.join('')} ${wadoScore(play)}`;
}

/** The rank and a bar of the words found: 🟨 level words found, ⬜ not found, so ten squares at most. */
export function hiveShare(play: HivePlay): string {
  const { found, total, bonusFound } = hiveCounts(play);
  const lit = total === 0 ? 0 : Math.round((found / total) * 10);
  const bar = '🟨'.repeat(lit) + '⬜'.repeat(10 - lit);
  const rank = hivePlayRank(play);
  return `${shareHeader('hive', play.puzzle.day, play.puzzle.level)}\n${bar}\n${rank.name} · ${found}/${total}${bonusFound > 0 ? ` +${bonusFound}✦` : ''}`;
}

/** The four group colours, easiest to trickiest: sage, indigo, amber, plum (never vermilion, which marks a miss). */
export const NAKAMA_SQUARES = ['🟩', '🟦', '🟨', '🟪'] as const;

/** One row of four squares per try, coloured by the groups of the words picked (a row of one colour is a find). */
export function nakamaShare(play: NakamaPlay): string {
  const rows = play.guesses.map((g) => g.groups.map((i) => NAKAMA_SQUARES[i] ?? '⬜').join(''));
  const result = nakamaWon(play) ? `${play.mistakes} ${play.mistakes === 1 ? 'mistake' : 'mistakes'}` : 'not this time';
  return [shareHeader('nakama', play.puzzle.day, play.puzzle.level), ...rows, result].join('\n');
}

/** One square per prompt by how rare the answer was: ⬛ none, ⬜ common, 🟩 / 🟦 / 🟪 rarer. */
export function chintoShare(play: ChintoPlay): string {
  const square = (score: number) => (score <= 0 ? '⬛' : score >= 80 ? '🟪' : score >= 50 ? '🟦' : score >= 25 ? '🟩' : '⬜');
  const squares = play.rounds.map((r) => square(r.chosen?.score ?? 0)).join('');
  return [shareHeader('chinto', play.day, play.level), `${squares} ${chintoScore(play)}`].join('\n');
}

/** The grid's shape in squares: ⬛ a block, 🟩 a letter the learner got, 🟨 one that was shown. No letters. */
export function crosswordShare(play: CrosswordPlay): string {
  const rows = Array.from({ length: play.grid.size }, (_, r) =>
    Array.from({ length: play.grid.size }, (_, c) => {
      const i = r * play.grid.size + c;
      return isBlock(play.grid, i) ? '⬛' : play.revealed.includes(i) || play.gaveUp ? '🟨' : '🟩';
    }).join(''),
  );
  const cells = letterCells(play.grid).length;
  const line = play.gaveUp ? 'gave up' : `${crosswordScore(play)} of ${cells}${play.revealed.length > 0 ? `, ${play.revealed.length} shown` : ''}`;
  return [shareHeader('crossword', play.day, play.level), ...rows, line].join('\n');
}

/** One square per sentence: 🟩 all four in order, 🟨 the ★ right only, ⬛ the ★ wrong, ⬜ not done. */
export function narabekaeShare(play: NarabekaePlay): string {
  const squares = play.puzzle.items.map((item, i) => {
    if (!play.submitted[i]) return '⬜';
    const o = narabekaeOutcome(item, play.placed[i]);
    return o.order ? '🟩' : o.star ? '🟨' : '⬛';
  });
  const { stars, orders } = narabekaeCounts(play);
  return [shareHeader('narabekae', play.puzzle.day, play.puzzle.level), `${squares.join('')} ★ ${stars}/${play.puzzle.items.length} · in order ${orders}`].join('\n');
}
