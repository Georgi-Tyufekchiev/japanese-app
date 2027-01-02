import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { storage: { onChanged: { addListener: () => {}, removeListener: () => {} } } } }));
vi.mock('@/services/db/connection', () => ({ getDatabase: () => ({}) }));

import type { KanjiSummary } from '@/types/kanji';

import { anchorTile } from '../density';
import { KanjiTiles } from '../KanjiPane';

const kanji = [
  { id: 1, literal: '日', meanings: ['day', 'sun'], leitnerBox: 2 },
  { id: 2, literal: '々', meanings: [], leitnerBox: null },
] as unknown as KanjiSummary[];
const html = (meanings: boolean) => renderToStaticMarkup(createElement(KanjiTiles, { kanji, onOpen: () => {}, selected: '日', meanings }));

describe('the kanji tiles', () => {
  it('give the first meaning and name the writing box', () => {
    const shown = html(true);
    expect(shown).toContain('>day</span>');
    expect(shown).not.toContain('>sun<');
    expect(shown.match(/class="kanji-mark"/g)).toHaveLength(2);
    expect(shown).toContain('aria-label="日, day, ');
    expect(shown).toContain('aria-label="々, New"');
    expect(shown.match(/kanji-tile open/g)).toHaveLength(1);
  });

  it('stay small where nothing asks for meanings', () => {
    const shown = html(false);
    for (const gone of ['kanji-tile-gloss', 'kanji-mark', 'meanings']) expect(shown).not.toContain(gone);
  });

  it('hold the chosen tile in place while the grid changes, else the first on screen', () => {
    const tiles = [0, 100, 200, 300].map((top) => ({ top, bottom: top + 90 }));
    const view = { top: 150, bottom: 350 };
    expect(anchorTile(tiles, view, 2)).toBe(2);
    expect(anchorTile(tiles, view, 0)).toBe(1);
    expect(anchorTile(tiles, view, -1)).toBe(1);
    expect(anchorTile(tiles, { top: 900, bottom: 1000 }, -1)).toBe(0);
  });
});
