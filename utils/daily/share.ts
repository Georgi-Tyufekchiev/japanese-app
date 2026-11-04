import type { DailyGame, DailyLevel } from '@/types/daily';

import { hiveCounts, hivePlayRank, type HivePlay } from './hivePlay';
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
