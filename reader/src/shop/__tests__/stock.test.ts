import { describe, expect, it } from 'vitest';

import { TOTAL_LEGS } from '@/utils/roads';

import { CATALOGUE } from '../catalogue';
import { arriving, inStall, newStock } from '../stock';

describe('stock follows the journey', () => {
  it('has only the station-0 stock on the first day', () => {
    const stall = inStall(0);
    expect(stall.length).toBeGreaterThan(5);
    expect(stall.every((item) => item.station === 0)).toBe(true);
    expect(stall.map((item) => item.id)).toEqual(expect.arrayContaining(['moss-stone', 'theme-sumi', 'toy-yarn', 'cursor-paw']));
  });

  it('adds an item the day Tama reaches its station, and never takes one away', () => {
    expect(inStall(1).map((item) => item.id)).toContain('kadomatsu');
    expect(inStall(0).map((item) => item.id)).not.toContain('kadomatsu');
    for (let leg = 1; leg <= TOTAL_LEGS; leg += 1) {
      const before = new Set(inStall(leg - 1).map((item) => item.id));
      const now = new Set(inStall(leg).map((item) => item.id));
      expect([...before].every((id) => now.has(id))).toBe(true);
    }
  });

  it('sells Yuki’s collar from the station Yuki arrives at', () => {
    expect(inStall(2).map((item) => item.id)).not.toContain('yuki-collar');
    expect(inStall(3).map((item) => item.id)).toContain('yuki-collar');
  });

  it('lists the rest as arriving, nearest first, with the station and the legs away', () => {
    const rest = arriving(30);
    expect(rest.every((a) => a.item.station > 30)).toBe(true);
    expect(rest.map((a) => a.station)).toEqual([...rest.map((a) => a.station)].sort((a, b) => a - b));
    const bridge = rest.find((a) => a.item.id === 'yatsuhashi')!;
    expect(bridge.legsAway).toBe(9);
    // The road's data names the station as the print does (池鯉鮒); the shop's own copy says 知立, the modern name.
    expect(bridge.from).toContain('Chiryū');
  });

  it('has everything in the stall and nothing arriving once every road is walked', () => {
    expect(inStall(TOTAL_LEGS)).toHaveLength(CATALOGUE.length);
    expect(arriving(TOTAL_LEGS)).toHaveLength(0);
  });

  it('tags only stock that arrived since the shop was last opened', () => {
    expect(newStock(0, 0)).toHaveLength(0);
    expect(newStock(0, 1).map((item) => item.id)).toEqual(['kadomatsu']);
    expect(newStock(1, 1)).toHaveLength(0);
    expect(newStock(5, 9).every((item) => item.station > 5 && item.station <= 9)).toBe(true);
  });
});
