import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } } }));
vi.mock('@/services/db/connection', () => ({ getDatabase: () => ({}) }));

import { GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';

import { trail } from '../../trail';
import { GrammarView } from '../GrammarView';
import { revealScroll } from '../tabs';

const pattern = GRAMMAR_PATTERNS.find((p) => p.notes.length > 0)!;

beforeEach(() => {
  let state: unknown = null;
  vi.stubGlobal('window', {
    location: { hash: '#/grammar' },
    history: {
      get state() {
        return state;
      },
      pushState: (next: unknown) => (state = next),
      replaceState: (next: unknown) => (state = next),
      go: () => {},
    },
  });
  trail.arrive();
});

const page = (place: Parameters<typeof trail.keepPlace<'grammar'>>[1]) => {
  trail.keepPlace('grammar', { tab: 'patterns', query: '', levels: undefined, ...place });
  return renderToStaticMarkup(createElement(GrammarView));
};

describe('a pattern’s page', () => {
  it('has the worked sentence once, straight under the meaning, and the further notes folded', () => {
    const html = page({ pattern: pattern.id });
    const order = ['class="grammar-meaning"', 'class="grammar-example"', 'class="grammar-formation"', 'class="grammar-points"', 'class="grammar-more"'];
    const at = order.map((part) => html.indexOf(part));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(html.match(/class="grammar-example"/g)).toHaveLength(1);
    expect(html).toContain('<details class="grammar-more">');
    expect(html).toContain(stripRuby(pattern.title));
  });

  it('offers to clear a search that matches nothing', () => {
    const html = page({ pattern: pattern.id, query: 'zzzz' });
    expect(html).toContain('No pattern matches.');
    expect(html).toContain('Clear filters');
  });

  it('has all nine pages in one row of tabs', () => {
    const html = page({ pattern: pattern.id });
    expect(html.match(/role="tab"/g)).toHaveLength(9);
    expect(html).toContain('Counters &amp; numbers');
  });
});

describe('the tab row', () => {
  it('moves only as far as shows the open tab whole', () => {
    expect(revealScroll(0, 80, 0, 300)).toBe(0);
    expect(revealScroll(500, 120, 0, 300)).toBe(320);
    expect(revealScroll(100, 80, 320, 300)).toBe(100);
    expect(revealScroll(400, 80, 320, 300)).toBe(320);
  });
});
