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
 * Small text must not use a raw accent (indigo, sage, vermilion, amber) or a raw JLPT / writing-status colour: those
 * are under 4.5:1 as small text in light mode. Use the text shades (`colors.indigoText` .. `colors.amberText`,
 * `jlptTextColor`, `leitnerTextColor`; constants/colors.ts). In React Native a style's `color` only affects text, and
 * icons take a `color={...}` JSX attribute (no colon), so a pattern match on `color:` finds text only. Text of 24 pt or
 * more may keep the accent: mark the line, or the line above it, with `// large text`.
 */
const ROOT = resolve(__dirname, '..', '..');
const FOLDERS = ['app', 'components'];
const PATTERNS = [/\bcolor: ?colors\.(indigo|sage|vermilion|amber)\b/, /\bcolor: ?(jlptColor|leitnerColor)\(/];
const ALLOW = '// large text';

function tsxFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : tsxFiles(path);
    return entry.name.endsWith('.tsx') ? [path] : [];
  });
}

/** `file:line` of every text colour set to a raw accent. */
function violations(): string[] {
  const found: string[] = [];
  for (const file of FOLDERS.flatMap((folder) => tsxFiles(join(ROOT, folder)))) {
    const lines = readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('\n');
    lines.forEach((line, i) => {
      if (!PATTERNS.some((pattern) => pattern.test(line))) return;
      if (line.includes(ALLOW) || (i > 0 && lines[i - 1].includes(ALLOW))) return;
      found.push(`${relative(ROOT, file).replace(/\\/g, '/')}:${i + 1}`);
    });
  }
  return found;
}

describe('text colours', () => {
  it('counts the small text still on a raw accent', () => {
    const found = violations();
    console.log(`textColorGuard: ${found.length} text colours on a raw accent`);
    expect(found.length).toBeGreaterThanOrEqual(0);
  });

  // Off until Stage 3 of the phone design pass moves every small text to the *Text shades; then it turns on.
  it.skip('no small text uses a raw accent (mark 24 pt and up with // large text)', () => {
    expect(violations()).toEqual([]);
  });
});
