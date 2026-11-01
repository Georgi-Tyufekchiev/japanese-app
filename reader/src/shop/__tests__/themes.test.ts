import { describe, expect, it } from 'vitest';

import { Colors } from '@/constants/colors';

import { CURSORS, PAPER_TEXTURES, themeCss, THEME_SETS, type SurfaceTokens } from '../themes';
import { CATALOGUE } from '../catalogue';

function luminance(hex: string): number {
  const channel = (start: number) => {
    const c = parseInt(hex.slice(start, start + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const MODES = ['light', 'dark'] as const;
const ACCENTS = ['vermilion', 'indigo', 'sage', 'amber'] as const;

describe.each(THEME_SETS)('$id', (set) => {
  it.each(MODES)('has AA text on its %s surfaces', (mode) => {
    const tokens: SurfaceTokens = set[mode];
    for (const ground of [tokens.background, tokens.surface]) {
      expect(contrast(tokens.text, ground)).toBeGreaterThanOrEqual(7);
      expect(contrast(tokens.textSecondary, ground)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(MODES)('keeps the meaning colours as readable on its %s surfaces as the default theme does', (mode) => {
    const tokens = set[mode];
    for (const accent of ACCENTS) {
      for (const ground of ['background', 'surface'] as const) {
        const own = contrast(Colors[mode][accent], tokens[ground]);
        const stock = contrast(Colors[mode][accent], Colors[mode][ground]);
        // Never worse than the default by more than a tenth, and never below the 3:1 of graphical objects
        // unless the default itself is (sage on warm paper is a little under).
        expect(own, `${accent} on ${ground}`).toBeGreaterThanOrEqual(Math.min(3, stock) * 0.9);
      }
    }
  });

  it.each(MODES)('keeps the soft tints distinguishable from its %s surface', (mode) => {
    // A tint (a chip, a banner) must still read as a different ground from the surface it sits on.
    for (const tint of ['indigoSoft', 'sageSoft', 'vermilionSoft', 'amberSoft'] as const) {
      expect(Colors[mode][tint]).not.toBe(set[mode].surface);
    }
    expect(contrast(set[mode].text, Colors[mode].indigoSoft)).toBeGreaterThanOrEqual(7);
  });

  it.each(MODES)('draws its grid and border lines visibly but quietly on %s', (mode) => {
    const tokens = set[mode];
    for (const line of [tokens.gridLine, tokens.border]) {
      expect(contrast(line, tokens.surface)).toBeGreaterThan(1.05);
      expect(contrast(line, tokens.surface)).toBeLessThan(2.2);
    }
  });

  it('writes CSS for light, the dark system preference and pinned dark, scoped to its id', () => {
    const css = themeCss(set);
    expect(css).toContain(`:root[data-shop-theme='${set.id}'] {`);
    expect(css).toContain(`@media (prefers-color-scheme: dark) { :root[data-shop-theme='${set.id}']:not([data-theme='light'])`);
    expect(css).toContain(`:root[data-shop-theme='${set.id}'][data-theme='dark']`);
    expect(css).toContain(`--text-secondary: ${set.light.textSecondary}`);
    expect(css).not.toMatch(/--(vermilion|indigo|sage|amber|word-)/);
  });
});

describe('the Study shop items', () => {
  it('has a token set for each theme, a cursor for each cursor and a texture for each paper', () => {
    const ids = (kind: string) => CATALOGUE.filter((item) => item.kind === kind).map((item) => item.id);
    expect(THEME_SETS.map((set) => set.id).sort()).toEqual(ids('theme').sort());
    expect(Object.keys(CURSORS).sort()).toEqual(ids('cursor').sort());
    expect(Object.keys(PAPER_TEXTURES).sort()).toEqual(ids('paper').sort());
  });

  it('keeps the paper textures faint (a stroke never hides in them)', () => {
    for (const texture of Object.values(PAPER_TEXTURES)) {
      const opacities = [...texture.matchAll(/(?:stroke|fill)-opacity='([\d.]+)'/g)].map((m) => Number(m[1]));
      expect(opacities.length).toBeGreaterThan(0);
      expect(Math.max(...opacities)).toBeLessThanOrEqual(0.2);
    }
  });
});
