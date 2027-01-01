import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { nextTab, TextTabs } from '../TextTabs';

const IDS = ['a', 'b', 'c'] as const;

describe('text tabs', () => {
  it('moves with the arrows, Home and End, wrapping at the ends', () => {
    expect(nextTab(IDS, 'a', 'ArrowRight')).toBe('b');
    expect(nextTab(IDS, 'a', 'ArrowLeft')).toBe('c');
    expect(nextTab(IDS, 'c', 'ArrowRight')).toBe('a');
    expect(nextTab(IDS, 'b', 'Home')).toBe('a');
    expect(nextTab(IDS, 'b', 'End')).toBe('c');
    expect(nextTab(IDS, 'b', 'Enter')).toBeNull();
  });

  it('is a tablist with one tab stop on the chosen tab', () => {
    const html = renderToStaticMarkup(createElement(TextTabs, { tabs: IDS.map((id) => ({ id, label: id })), value: 'b', onChange: () => {}, label: 'Pages' }));
    expect(html).toContain('role="tablist" aria-label="Pages"');
    expect(html.match(/tabindex="0"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-selected="true" tabindex="0">b</);
  });
});
