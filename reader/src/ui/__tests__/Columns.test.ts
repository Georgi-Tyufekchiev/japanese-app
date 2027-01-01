import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { Columns, nextColumn } from '../Bars';

const columns = [
  { key: 'a', label: '1/12', value: 3 },
  { key: 'b', label: '8/12', value: 0 },
  { key: 'c', label: '15/12', value: 6 },
  { key: 'd', label: '22/12', value: 9, detail: '9 reviews' },
];

describe('Columns', () => {
  it('moves with the arrows and stops at the ends', () => {
    expect(nextColumn('ArrowLeft', 0, 4)).toBe(0);
    expect(nextColumn('ArrowRight', 2, 4)).toBe(3);
    expect(nextColumn('ArrowRight', 3, 4)).toBe(3);
    expect(nextColumn('Home', 2, 4)).toBe(0);
    expect(nextColumn('End', 0, 4)).toBe(3);
    expect(nextColumn('Enter', 0, 4)).toBeNull();
  });

  it('says every number, reads out the pinned one and labels every second from it', () => {
    const markup = renderToStaticMarkup(createElement(Columns, { name: 'Reviews per week', columns }));
    expect(markup).toContain('aria-label="Reviews per week: 1/12 · 3, 8/12 · 0, 15/12 · 6, 22/12 · 9 reviews"');
    expect(markup).toContain('>22/12 · 9 reviews</p>');
    expect(markup).toContain('<span>8/12</span>');
    expect(markup).not.toContain('<span>15/12</span>');
  });
});
