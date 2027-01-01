// The guard of the redesign's scales (docs/pc-redesign.md P1): a stylesheet sets font sizes, spacing and radii from the
// tokens (ui/tokens.css), never a pixel literal. The allowlist starts with every stylesheet that still has literals and
// only shrinks: a step that touches a file converts it and takes it off the list, and a file that is clean while still
// listed fails here, so the list cannot go stale.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..', '..', '..');

/** Stylesheets that still have literals. P9 converted the overlay, the player and the sites: empty; never add one. */
const ALLOWLIST: readonly string[] = [];

/** What the scales cover: type, spacing and radius. Widths, borders, shadows and positions are not scaled. */
const GUARDED = /^(font-size|padding(-[a-z]+)*|margin(-[a-z]+)*|gap|row-gap|column-gap|border(-[a-z]+)*-radius)$/;

/** A value without its var() fallbacks: the overlay's shadow roots never load tokens.css, so `var(--space-sm, 8px)` keeps one. */
function withoutFallbacks(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; ) {
    if (value.startsWith('var(', i)) {
      let depth = 0;
      let j = i + 3;
      for (; j < value.length; j++) {
        if (value[j] === '(') depth++;
        else if (value[j] === ')' && --depth === 0) break;
      }
      out += 'var()';
      i = j + 1;
    } else out += value[i++];
  }
  return out;
}

/** Every guarded declaration of a stylesheet that holds a px literal, as `property: value`. Custom properties (the tokens) are exempt. */
function literals(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\r\n/g, '\n');
  const found: string[] = [];
  for (const m of text.matchAll(/([a-z-]+)\s*:\s*([^;{}]+)[;}]/g)) {
    const [, property, value] = m;
    if (!GUARDED.test(property)) continue;
    if (/(^|[^\w.-])\d*\.?\d+px\b/.test(withoutFallbacks(value))) found.push(`${property}: ${value.trim()}`);
  }
  return found;
}

function stylesheets(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) stylesheets(path, out);
    else if (entry.name.endsWith('.css')) out.push(relative(ROOT, path).replace(/\\/g, '/'));
  }
  return out;
}

const FILES = [...stylesheets(join(ROOT, 'src')), ...stylesheets(join(ROOT, 'entrypoints'))].sort();
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');

describe('the guard itself', () => {
  it('finds literals in the three families and nowhere else', () => {
    expect(literals('a { font-size: 13px; padding: 0 6px; gap: 2px; border-radius: 6px; margin-top: 10px }')).toHaveLength(5);
    expect(literals('a { width: 13px; border: 1px solid red; --space-sm: 8px; box-shadow: 0 8px 28px red; top: 4px }')).toEqual([]);
  });
  it('lets tokens, relative units, zero and var() fallbacks through', () => {
    const css =
      'a { font-size: var(--text-sm, 13px); padding: 0 var(--space-md); margin: calc(-1 * var(--space-md, 16px)); gap: 0.25em; border-radius: 50%; font-size: clamp(1em, 2cqh, 3em) }';
    expect(literals(css)).toEqual([]);
  });
  it('sees a literal beside a token', () => {
    expect(literals('a { padding: var(--space-sm) 6px }')).toHaveLength(1);
  });
});

describe('the scales', () => {
  it('has stylesheets to look at', () => {
    expect(FILES.length).toBeGreaterThan(20);
  });

  it('keeps every stylesheet off literals unless it is on the allowlist', () => {
    const offenders = FILES.filter((f) => !ALLOWLIST.includes(f)).filter((f) => literals(read(f)).length > 0);
    expect(offenders.map((f) => `${f}: ${literals(read(f))[0]}`)).toEqual([]);
  });

  it('keeps the allowlist honest: every entry exists and still has a literal', () => {
    for (const file of ALLOWLIST) expect(FILES, `${file} is gone: take it off the list`).toContain(file);
    const clean = ALLOWLIST.filter((f) => FILES.includes(f) && literals(read(f)).length === 0);
    expect(clean, 'converted: take these off the allowlist').toEqual([]);
  });

  it('has the shell, the frame, the system files and the Library and reading pages on the scales', () => {
    for (const f of [
      'src/study/shell.css',
      'src/study/words/words.css',
      'src/study/breakdown.css',
      'src/study/grammar/grammar.css',
      'src/study/kanji/kanji.css',
      'src/study/lists/lists.css',
      'src/text/text.css',
      'src/ui/base.css',
      'src/daily/daily.css',
      'src/study/journey/journey.css',
      'src/study/study.css',
      'src/ui/tokens.css',
      'src/ui/overlay-scale.css',
      'src/overlay/grammar.css',
      'src/overlay/mine.css',
      'src/player/player.css',
      'src/lyrics/lyrics.css',
      'src/lyrics/words.css',
      'entrypoints/youtube.content/style.css',
      'entrypoints/youtube.content/panel.css',
      'entrypoints/youtube.content/control.css',
      'entrypoints/applemusic.content/style.css',
      'entrypoints/anypage.content/style.css',
    ]) {
      expect(ALLOWLIST).not.toContain(f);
      expect(literals(read(f)), f).toEqual([]);
    }
  });
});

describe('the tokens (the choices of docs/pc-redesign.md 3, one value each)', () => {
  const tokens = read('src/ui/tokens.css');
  const value = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(tokens)?.[1].trim();

  it('has the spacing scale 4, 8, 12, 16, 24, 40', () => {
    expect(['xs', 'sm', 'ms', 'md', 'lg', 'xl'].map((n) => value(`--space-${n}`))).toEqual(['4px', '8px', '12px', '16px', '24px', '40px']);
  });
  it('has the type scale 12, 13, 15, 18, 22, 28 and keeps the body size', () => {
    expect(['xs', 'sm', 'md', 'lg', 'xl', '2xl'].map((n) => value(`--text-${n}`))).toEqual(['12px', '13px', '15px', '18px', '22px', '28px']);
    expect(tokens).toMatch(/font-size:\s*var\(--text-md\)/);
  });
  it('grows the scale once for a wide window, at 1700 and 2200', () => {
    const step = (width: number) => {
      const block = new RegExp(`@media \\(min-width: ${width}px\\) \\{\\s*:root \\{([^}]*)\\}`).exec(tokens)?.[1] ?? '';
      return (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(block)?.[1].trim();
    };
    const names = ['--text-xs', '--text-sm', '--text-md', '--text-lg', '--text-xl', '--text-2xl', '--text-title', '--text-sentence', '--text-display'];
    expect(['--text-title', '--text-sentence'].map(value)).toEqual(['30px', '32px']);
    expect(names.map(step(1700))).toEqual(['12px', '14px', '16px', '20px', '24px', '30px', '32px', '36px', '44px']);
    expect(names.map(step(2200))).toEqual(['13px', '16px', '19px', '23px', '28px', '36px', '38px', '42px', '52px']);
    expect(['--space-ms', '--space-md', '--space-lg', '--space-xl'].map(step(1700))).toEqual(['12px', '16px', '28px', '44px']);
    expect(['--space-ms', '--space-md', '--space-lg', '--space-xl'].map(step(2200))).toEqual(['14px', '20px', '32px', '52px']);
    expect(['--rail-width', '--control-height', '--frame-top'].map(value)).toEqual(['216px', '40px', '24px']);
  });
  it('has the reading line length and the frame that uses it', () => {
    expect(value('--reading-width')).toBe('1000px');
    expect(read('src/ui/base.css')).toMatch(/\.view\.reading\s*\{\s*max-width:\s*var\(--reading-width/);
    expect(read('src/ui/base.css')).not.toMatch(/max-width:\s*2000px/);
  });
  it('has the overlay scale measured from the line', () => {
    const overlay = read('src/ui/overlay-scale.css');
    expect(overlay).toMatch(/--ov-line:\s*clamp\(16px, 4\.6cqh, 52px\)/);
    expect(overlay).toMatch(/--ov-head:[^;]*\* 0\.6\)/);
    expect(overlay).toMatch(/--ov-body:[^;]*\* 0\.35\)/);
    expect(read('src/ui/base.css')).toContain("@import './overlay-scale.css'");
  });
  it('sizes the word popup from the overlay scale, up to about 40% of the picture, and scrolls what is longer (P9)', () => {
    const popup = read('entrypoints/youtube.content/style.css');
    const rule = /\.onigi-popup\s*\{([^}]*)\}/.exec(popup)?.[1] ?? '';
    expect(rule).toMatch(/max-width:[^;]*40cqw/);
    expect(rule).toMatch(/font-size:\s*var\(--ov-body\)/);
    expect(rule).toMatch(/overflow-y:\s*auto/);
    expect(/\.popup-head\s*\{([^}]*)\}/.exec(popup)?.[1]).toMatch(/font-size:\s*var\(--ov-head\)/);
    // A card on a web page sets its own line size on an element with the scale.
    expect(read('src/ui/overlay-scale.css')).toMatch(/\.ov-scale/);
  });
});
