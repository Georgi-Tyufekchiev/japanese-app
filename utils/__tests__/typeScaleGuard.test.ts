// The app's tsconfig has no Node types (shared code must run on the phone), so the Node modules come in through
// require and are typed here.
interface Entry {
  name: string;
  isDirectory(): boolean;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { readdirSync, readFileSync } = require('node:fs') as {
  readdirSync(path: string, options: { withFileTypes: true }): Entry[];
  readFileSync(path: string, encoding: 'utf8'): string;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { join, relative, resolve } = require('node:path') as {
  join(...parts: string[]): string;
  relative(from: string, to: string): string;
  resolve(...parts: string[]): string;
};
declare const __dirname: string;

/**
 * Text sizes come from `Type` (constants/theme.ts), so a size change is one edit and 12 stays the floor. A `fontSize`
 * written as a number under 44 is a stray size: use `Type.xs` .. `Type.display`. A kanji glyph drawn at its own size
 * (a lookalike tile, a radical) may keep a number: mark the line, or the line above it, with `// kanji size`. Sizes
 * of 44 and up (flashcard and drill glyphs) are not checked, and neither is SVG text, which is in drawing units.
 */
const ROOT = resolve(__dirname, '..', '..');
const FOLDERS = ['app', 'components'];
const PATTERN = /\bfontSize(?:: ?| ?= ?\{? ?)(\d+(?:\.\d+)?)\b/g;
const LIMIT = 44;
const ALLOW = '// kanji size';

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : tsxFiles(path);
    return entry.name.endsWith('.tsx') ? [path] : [];
  });
}

/** `file:line` of every number font size under 44 that is not marked as a kanji size. */
function violations(): string[] {
  const found: string[] = [];
  for (const file of FOLDERS.flatMap((folder) => tsxFiles(join(ROOT, folder)))) {
    const lines = readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n');
    lines.forEach((line, i) => {
      if (line.includes('SvgText')) return;
      const small = [...line.matchAll(PATTERN)].some((match) => Number(match[1]) < LIMIT);
      if (!small) return;
      if (line.includes(ALLOW) || (i > 0 && lines[i - 1].includes(ALLOW))) return;
      found.push(`${relative(ROOT, file).replace(/\\/g, '/')}:${i + 1}`);
    });
  }
  return found;
}

describe('type scale', () => {
  it('counts the font sizes still off the scale', () => {
    const found = violations();
    console.log(`typeScaleGuard: ${found.length} font sizes off the scale`);
    expect(found.length).toBeGreaterThanOrEqual(0);
  });

  it('no font size under 44 is a stray number (use Type, or mark a kanji glyph with // kanji size)', () => {
    expect(violations()).toEqual([]);
  });
});
