// The app's tsconfig has no Node types (shared code must run on the phone), so the Node modules come in through
// require and are typed here.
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
const path = require('node:path') as {
  join(...parts: string[]): string;
  resolve(...parts: string[]): string;
};
declare const __dirname: string;

/**
 * Routes that moved (docs/navigation-redesign.md 7). Old links still land through the redirect files, but no source
 * file may name them: callers use the new routes. Extend this list when a route moves.
 */
const OLD_ROUTES: { name: string; pattern: RegExp }[] = [
  // `/words/grammar/[id]` stays a live re-export in the Words stack.
  { name: '/words/grammar', pattern: /\/words\/grammar(?!\/\[id\]|\/\$\{)\b/ },
  { name: '/words/lesson', pattern: /\/words\/lesson\b/ },
  { name: '/words/questions', pattern: /\/words\/questions\b/ },
  { name: '/words/connectors', pattern: /\/words\/connectors\b/ },
  { name: '/words/kosoado', pattern: /\/words\/kosoado\b/ },
  { name: '/words/numbers', pattern: /\/words\/numbers\b/ },
  { name: '/kanji/lists', pattern: /\/kanji\/lists\b/ },
  // The four drills are formats of /practice-session (docs/practice.md 1); `/drills/words` stays.
  { name: '/drills/{reading,listening,cloze,compounds}', pattern: /\/drills\/(reading|listening|cloze|compounds)\b/ },
];

const ROOT = path.resolve(__dirname, '..', '..');
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(rel, out);
    else if (/\.(tsx?|js)$/.test(entry.name)) out.push(rel);
  }
  return out;
}

/** Every route file under app/ as a URL pattern: groups dropped, `index` dropped, `[x]` matches one segment. */
function routePatterns(): RegExp[] {
  return walk('app')
    .filter((f) => !f.endsWith('_layout.tsx'))
    .map((f) => {
      const parts = f
        .replace(/^app\//, '')
        .replace(/\.(tsx?|js)$/, '')
        .split('/')
        .filter((s) => !/^\(.*\)$/.test(s) && s !== 'index');
      const body = parts.map((s) => (/^\[.*\]$/.test(s) ? '[^/]+' : s.split('.').join('\\.'))).join('/');
      return new RegExp(`^/${body}$`);
    });
}

function widgetLinks(): string[] {
  const links = new Set<string>();
  const swift = read('targets/widget/KanjiWidgets.swift');
  for (const m of swift.matchAll(/kanjiapp:\/\/(\/[^"]*)/g)) links.add(m[1].replace(/\\\([^)]*\)/g, 'x'));
  for (const m of swift.matchAll(/\?\? "(\/[^"]*)"/g)) links.add(m[1]);
  const snapshot = read('utils/widgetSnapshot.ts');
  for (const m of snapshot.matchAll(/[`'](\/[a-z][^`'\s]*)[`']/g)) links.add(m[1].replace(/\$\{[^}]*\}/g, '1'));
  return [...links].map((l) => l.split('?')[0]).map((l) => (l.length > 1 ? l.replace(/\/$/, '') : l));
}

describe('routes', () => {
  it('finds the widget links', () => {
    const links = widgetLinks();
    for (const l of ['/', '/review', '/journey', '/kanji/x']) expect(links).toContain(l);
  });

  it('every widget link resolves to a route file', () => {
    const patterns = routePatterns();
    for (const link of widgetLinks()) {
      expect({ link, found: patterns.some((p) => p.test(link)) }).toEqual({ link, found: true });
    }
  });

  it('no source file outside the redirect files names an old route', () => {
    const files = ['app', 'components', 'utils', 'hooks', 'services', 'constants']
      .flatMap((d) => walk(d))
      .filter((f) => !f.includes('__tests__') && !f.includes('__testSupport__'));
    const hits: string[] = [];
    for (const f of files) {
      const text = read(f);
      if (f.startsWith('app/') && text.includes('<Redirect')) continue;
      for (const { name, pattern } of OLD_ROUTES) if (pattern.test(text)) hits.push(`${f}: ${name}`);
    }
    expect(hits).toEqual([]);
  });

  it('the old routes still redirect', () => {
    const patterns = routePatterns();
    for (const url of ['/words/grammar', '/words/lesson/3', '/words/grammar/level/N5', '/words/questions', '/words/connectors', '/words/kosoado', '/words/numbers', '/drills/reading', '/drills/listening', '/drills/cloze', '/drills/compounds']) {
      expect({ url, found: patterns.some((p) => p.test(url)) }).toEqual({ url, found: true });
    }
  });

  it('every page of the navigation panel resolves to a route file, Speak and Repeat after me included', () => {
    const patterns = routePatterns();
    const panel = read('components/navigation/NavPanel.tsx');
    const hrefs = [...panel.matchAll(/href: '(\/[^']*)'/g)].map((m) => m[1]);
    expect(hrefs).toEqual(expect.arrayContaining(['/words/lists', '/speak', '/journey', '/settings']));
    for (const url of [...hrefs, '/speak/repeat']) {
      expect({ url, found: patterns.some((p) => p.test(url)) }).toEqual({ url, found: true });
    }
    // Speak comes right after Review.
    expect(panel.indexOf("key: 'speak'")).toBeGreaterThan(panel.indexOf("key: 'review'"));
    expect(read('app/speak/index.tsx')).toContain("pathname: '/speak/repeat'");
  });
});
