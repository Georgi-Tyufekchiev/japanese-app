import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { ListIndex } from '../ListIndex';

const list = (id: number, name: string, kanjiCount = 0, wordCount = 0) => ({ id, name, createdAt: '', kanjiCount, wordCount });

describe('the index of lists', () => {
  const lists = [list(1, 'Empty list'), list(2, 'Both', 3, 4), ...Array.from({ length: 30 }, (_, i) => list(i + 3, `A long list name ${'x'.repeat(80)} ${i}`, 0, 1))];
  const html = renderToStaticMarkup(createElement(ListIndex, { lists, selected: 2, onPick: () => {} }));

  it('has every list, the chosen one marked, long names in full on hover', () => {
    expect(html.match(/role="listitem"/g)).toHaveLength(32);
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    expect(html).toContain(`title="${lists[31].name}"`);
  });

  it('leaves a count of none blank', () => {
    expect(html).toContain('<span class="lists-index-count"></span><span class="lists-index-count"></span>');
    expect(html).toContain('<span class="lists-index-count">3</span><span class="lists-index-count">4</span>');
  });
});
