import { activeNavKey, NAV_GROUPS } from '@/components/navigation/NavPanel';

// The icons are ES modules the Jest transform skips; the panel only passes them on.
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));

const fs = require('node:fs') as { readFileSync(path: string, encoding: 'utf8'): string }; // eslint-disable-line @typescript-eslint/no-require-imports
const path = require('node:path') as { join(...parts: string[]): string }; // eslint-disable-line @typescript-eslint/no-require-imports
declare const __dirname: string;

const state = (name: string) => ({ routes: [{ key: `${name}-1`, name }], index: 0 }) as never;

describe('the navigation panel', () => {
  const study = NAV_GROUPS[0].items;

  it('lists Stats in Study, right after Review', () => {
    const keys = study.map((item) => item.key);
    expect(keys.indexOf('stats')).toBe(keys.indexOf('review') + 1);
    expect(study.find((item) => item.key === 'stats')).toMatchObject({ tab: 'stats' });
  });

  it('lights the row of the tab showing', () => {
    expect(activeNavKey(state('stats'))).toBe('stats');
    expect(activeNavKey(state('review/index'))).toBe('review');
  });

  it('keeps Stats out of the iPhone bottom bar without dropping its route', () => {
    const layout = fs.readFileSync(path.join(__dirname, '..', '..', 'app', '(tabs)', '_layout.tsx'), 'utf8').replace(/\r\n/g, '\n');
    const stats = layout.slice(layout.indexOf('name="stats"'));
    expect(stats).toContain("tabBarItemStyle: { display: 'none' }");
    // `href: null` makes the navigator drop the route from the panel's state.
    expect(stats).not.toMatch(/href:\s*null/);
  });
});
