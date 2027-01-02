// The desktop sizes (ui/desktop.css, beside the base scale of cssScale.test.ts) and the reader pages' own dark ground
// (scripts/desktop-palette.mjs): the values, that no site page gets them, and every pair's contrast.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { beforeAll, describe, expect, it } from 'vitest';

import * as colors from '../../../../constants/colors';

const ROOT = resolve(import.meta.dirname, '..', '..', '..');
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const script = (name: string) => import(/* @vite-ignore */ pathToFileURL(join(ROOT, 'scripts', name)).href);

describe('the desktop sizes', () => {
  const css = read('src/ui/desktop.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const at = (width: number | null) => {
    const start = width === null ? css.indexOf(':root') : css.indexOf(`@media (min-width: ${width}px)`);
    const block = css.slice(start, css.indexOf('}', start));
    return (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1];
  };
  const names = ['--text-title', '--desk-rem', '--rail-width', '--frame-top', '--control-height', '--row-height', '--column-gap'];

  it('has the base, the 1700 and the 2200 values', () => {
    expect(names.map(at(null))).toEqual(['30px', '15px', '216px', '24px', '40px', '48px', '24px']);
    expect(names.map(at(1700))).toEqual(['32px', '16px', '250px', '32px', '42px', '52px', '32px']);
    expect(names.map(at(2200))).toEqual(['38px', '19px', '296px', '40px', '48px', '60px', '40px']);
    expect(['--text-md', '--text-sm', '--text-lg', '--text-xl', '--text-sentence'].map(at(1700))).toEqual(['16px', '14px', '19px', '24px', '36px']);
    expect(['--text-xs', '--text-md', '--text-sm', '--text-lg', '--text-xl', '--text-sentence'].map(at(2200))).toEqual(['13px', '19px', '16px', '23px', '28px', '42px']);
    expect(['xs', 'sm', 'ms', 'md', 'lg', 'xl'].map((n) => at(2200)(`--space-${n}`))).toEqual(['5px', '10px', '15px', '20px', '30px', '48px']);
    expect(at(null)('--frame-max')).toBe('calc(100 * var(--desk-rem))');
    expect(at(null)('--frame-side')).toBe('clamp(32px, 3.8vw, 80px)');
  });

  it('is loaded by the three extension pages only, never into a shadow root or a site', () => {
    for (const page of ['study', 'text', 'player']) expect(read(`entrypoints/${page}/main.tsx`)).toContain("ui/desktop.css'");
    for (const file of ['src/overlay/mount.tsx', 'src/anypage/card.tsx', 'src/player/PlayerPage.tsx']) expect(read(file)).not.toContain('desktop.css');
  });
});

type Palette = Record<string, string>;

describe('the reader pages’ dark ground', () => {
  let files: Record<string, string>;
  let dark: Palette;
  let player: Palette;
  beforeAll(async () => {
    const { themeFiles } = await script('theme-css.mjs');
    const palette = await script('desktop-palette.mjs');
    files = themeFiles(colors);
    dark = { ...colors.Colors.dark, ...palette.DESKTOP_DARK };
    player = palette.DESKTOP_PLAYER;
  });

  it('is in theme.css’s dark blocks and the player’s file, never in overlay-theme.css or light', () => {
    for (const value of ['#101217', '#191C24', '#2B303C', '#F3F5FC', '#A8B1C6', '#A4BAFF']) {
      expect(files['theme.css']).toContain(value);
      expect(files['player-theme.css']).toContain(value);
      expect(files['overlay-theme.css']).not.toContain(value);
    }
    for (const value of ['#151820', '#222C4A', '#5F6880', '#222733', '#C5CCDD']) expect(files['overlay-theme.css']).not.toContain(value);
    expect(files['overlay-theme.css']).not.toMatch(/--(rail|selected|control-border|button-ink)/);
    const light = files['theme.css'].split('@media')[0];
    expect(light).toContain(colors.Colors.light.background);
    expect(light).not.toMatch(/--(rail|selected|control-border|button-ink|button-hover-mix)/);
  });

  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };

  it('reads at 4.5:1 for every text colour on every ground', () => {
    const grounds = [dark.background, dark.rail, dark.surface, dark.selected, dark.indigoSoft, dark.sageSoft, dark.vermilionSoft, dark.amberSoft];
    const inks = ['text', 'textSecondary', 'indigoText', 'sageText', 'amberText', 'vermilionText', 'buttonInk', 'buttonInkSage'];
    for (const ink of inks) for (const ground of grounds) expect(contrast(dark[ink], ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  });

  it('reads on the filled buttons, at rest and under the pointer', () => {
    const mix = (a: string, b: string) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * 0.88 + parseInt(b.slice(i, i + 2), 16) * 0.12).toString(16).padStart(2, '0')).join('')}`;
    for (const fill of [dark.indigo, dark.sage, dark.amber]) {
      expect(contrast(dark.onAccent, fill)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(dark.onAccent, mix(fill, dark.buttonHoverMix))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('edges a field at 3:1 where the edge is its only sign', () => {
    for (const ground of [dark.background, dark.rail, dark.surface]) expect(contrast(dark.controlBorder, ground)).toBeGreaterThanOrEqual(3);
    for (const ground of [player.background, player.surfaceDeep, player.surfaceInput]) expect(contrast(player.borderStrong, ground)).toBeGreaterThanOrEqual(3);
  });

  it('reads on the local video page’s own grounds', () => {
    const grounds = [player.background, player.surface, player.surfaceDeep, player.surfaceInput, player.surfaceRaised];
    const inks = [player.text, player.textSecondary, player.textDim, player.indigoText, colors.Colors.dark.amberText, colors.Colors.dark.vermilionText];
    for (const ink of inks) for (const ground of grounds) expect(contrast(ink, ground), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
  });
});
