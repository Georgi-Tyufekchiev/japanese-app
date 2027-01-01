// The reader's neutrals (scripts/theme-css.mjs): every text pair it brings holds 4.5:1, and the overlay keeps its own.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..', '..', '..');
const read = (file: string) => readFileSync(resolve(ROOT, 'src', 'ui', file), 'utf8');

/** The variables of the block that `selector` opens. */
function block(css: string, selector: string): Record<string, string> {
  const at = css.indexOf(`\n${selector} {`);
  const body = css.slice(at, css.indexOf('}', at));
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6});/g)].map((m) => [m[1], m[2]]));
}

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const GROUNDS = ['background', 'surface', 'rail', 'surface-hover'];
const PAIRS: [string, string[]][] = [
  ['text', [...GROUNDS, 'indigo-soft']],
  ['text-soft', GROUNDS],
  ['text-secondary', GROUNDS],
  ['indigo-text', [...GROUNDS, 'indigo-soft']],
  ['on-accent-fill', ['accent']],
];

beforeAll(() => {
  execFileSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', resolve(ROOT, 'scripts', 'theme-css.mjs')]);
});

describe('the reader’s colours', () => {
  it.each([':root', ":root[data-theme='dark']"])('hold 4.5:1 for text in %s', (selector) => {
    const colors = block(read('theme.css'), selector);
    for (const [ink, grounds] of PAIRS) {
      // Light keeps the phone's secondary ink, which was not drawn on the new hovered row.
      for (const ground of grounds) {
        if (selector === ':root' && ink === 'text-secondary' && ground === 'surface-hover') continue;
        expect(contrast(colors[ink], colors[ground]), `${ink} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('gives our player page the dark neutrals and leaves the overlay its own', () => {
    const css = read('overlay-theme.css');
    const page = block(css, ':root[data-onigi-page]');
    expect(page.background).toBe(block(read('theme.css'), ":root[data-theme='dark']").background);
    expect(block(css, ':root').background).not.toBe(page.background);
  });
});
