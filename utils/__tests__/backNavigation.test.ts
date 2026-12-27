import { stackOfSegments, stackRoutes, type StackName } from '@/hooks/stackRoutes';
import { REFERENCE_PAGES } from '@/utils/referencePages';

// The app's tsconfig has no Node types (see routes.test.ts).
interface Entry {
  name: string;
  isDirectory(): boolean;
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('node:fs') as {
  readdirSync(path: string, options: { withFileTypes: true }): Entry[];
  readFileSync(path: string, encoding: 'utf8'): string;
};
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('node:path') as { join(...parts: string[]): string; resolve(...parts: string[]): string };
declare const __dirname: string;

const ROOT = path.resolve(__dirname, '..', '..');

function walk(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${dir}/${entry.name}`;
    return entry.isDirectory() ? walk(rel) : [rel];
  });
}

/** '/words/lists/[id]' for app/(tabs)/words/lists/[id].tsx. */
const ROUTES = new Set(
  walk('app')
    .filter((f) => f.endsWith('.tsx') && !f.endsWith('_layout.tsx'))
    .map((f) => f.replace(/^app/, '').replace(/\/\(tabs\)/, '').replace(/\.tsx$/, '').replace(/\/index$/, '')),
);

const pathOf = (href: unknown) => (typeof href === 'string' ? href : (href as { pathname: string }).pathname);

/** Every place a shared page can be opened at from a stack. */
function targets(stack: StackName): string[] {
  const r = stackRoutes(stack);
  return [
    r.kanji.page('国'),
    r.kanji.compare('国', '玉'),
    r.kanji.sentence({ kanjiId: '1', literal: '国' }),
    r.kanji.addToList('1', '国'),
    r.kanji.word(1),
    r.word(1),
    r.addToList(1, '国'),
    r.breakdown('国'),
    r.pattern('duration'),
    r.grammarLevel('5'),
    r.mistakes(),
    r.references(),
    ...REFERENCE_PAGES.map((page) => r.reference(page)),
    r.lesson(1),
    r.lists(),
    r.list(1),
    r.pasteInto({ listId: '1', name: 'x' }),
    r.photoWords(),
    r.importWords(),
    r.myWords(),
    r.savedLines(),
    r.savedLine('k'),
    r.tricky(),
    r.stats(),
  ].map(pathOf);
}

describe('Back returns to the page a page was opened from', () => {
  it.each(['words', 'lessons', 'kanji', 'over'] as const)('from %s, every page opens in that stack or over it, never in another tab', (stack) => {
    for (const target of targets(stack)) {
      expect({ target, exists: ROUTES.has(target) }).toEqual({ target, exists: true });
      expect({ target, stays: target.startsWith(`/${stack}/`) || target.startsWith('/over/') }).toEqual({ target, stays: true });
    }
  });

  it('a list’s, a lesson’s and Today’s kanji each stay where they were opened', () => {
    const kanjiFrom = (segments: string[]) => pathOf(stackRoutes(stackOfSegments(segments)).kanji.page('国'));
    expect(kanjiFrom(['(tabs)', 'words', 'lists', '[id]'])).toBe('/words/kanji/[literal]');
    expect(kanjiFrom(['(tabs)', 'lessons', '[n]'])).toBe('/lessons/kanji/[literal]');
    expect(kanjiFrom(['(tabs)', 'kanji'])).toBe('/kanji/[literal]');
    expect(kanjiFrom(['(tabs)'])).toBe('/over/kanji/[literal]');
    expect(kanjiFrom(['(tabs)', 'review'])).toBe('/over/kanji/[literal]');
    expect(kanjiFrom(['practice-session'])).toBe('/over/kanji/[literal]');
    expect(kanjiFrom(['over', 'word', '[id]'])).toBe('/over/kanji/[literal]');
  });

  it('no screen pushes into another tab’s stack', () => {
    const hits: string[] = [];
    for (const file of [...walk('app'), ...walk('components')]) {
      if (!/\.tsx?$/.test(file) || file.includes('__tests__')) continue;
      const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
      if (text.includes('<Redirect')) continue;
      // `withAnchor` puts the other tab's first page under the one opened. The side panel alone may (utils/navTargets.ts).
      if (!file.endsWith('_layout.tsx') && /withAnchor: true/.test(text)) hits.push(`${file}: withAnchor`);
      const own = /^app\/\(tabs\)\/(words|lessons|kanji)\//.exec(file)?.[1];
      for (const m of text.matchAll(/router\.(?:push|replace)\(\s*(?:\{\s*pathname:\s*)?['"`]\/(words|lessons|kanji)\b[^'"`]*/g)) {
        if (m[1] !== own) hits.push(`${file}: ${m[0]}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
