import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { Season } from '@/utils/garden';

import { CATALOGUE } from '../../../shop/catalogue';
import { SHOP_KOI } from '../art/Pond';
import { GardenItem, hasItemArt, ITEM_VIEW, itemWidth } from '../art/ShopItems';
import { BasketVariant, Stall } from '../art/Stall';

const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const placeable = CATALOGUE.filter((item) => item.fits);

describe('what the shop sells for the garden is drawn', () => {
  it('has art for every placeable item, drawn by its own kind of place', () => {
    for (const item of placeable) {
      if (item.fits?.includes('koi')) expect(SHOP_KOI[item.id], item.id).toBeDefined();
      else if (item.fits?.includes('basket')) expect(['basket-bamboo', 'basket-zabuton', 'kotatsu']).toContain(item.id);
      else expect(hasItemArt(item.id), item.id).toBe(true);
    }
  });

  it('draws every item in every season without trouble, and every item has a box', () => {
    for (const item of placeable.filter((i) => hasItemArt(i.id))) {
      expect(ITEM_VIEW[item.id], item.id).toMatch(/^-?\d+ -?\d+ \d+ \d+$/);
      expect(itemWidth(item.id)).toBeGreaterThan(10);
      for (const season of SEASONS) expect(renderToStaticMarkup(createElement('svg', null, createElement(GardenItem, { id: item.id, season }))), `${item.id} ${season}`).toContain('<');
    }
    expect(renderToStaticMarkup(createElement('svg', null, createElement(GardenItem, { id: 'future-lantern', season: 'spring' })))).toBe('<svg></svg>');
  });

  it('puts snow on the winter lantern and nowhere else', () => {
    const draw = (season: Season) => renderToStaticMarkup(createElement('svg', null, createElement(GardenItem, { id: 'yukimi-doro', season })));
    expect(draw('winter')).toContain('#FFFFFF');
    expect(draw('summer')).not.toContain('#FFFFFF');
  });

  it('draws the basket variants, and the stall by day, by night and with its new-stock tag', () => {
    for (const id of ['basket-bamboo', 'basket-zabuton', 'kotatsu']) {
      expect(renderToStaticMarkup(createElement('svg', null, createElement(BasketVariant, { id, occupant: null, awayNote: false })))).toContain('<g');
    }
    const day = renderToStaticMarkup(createElement('svg', null, createElement(Stall, { night: false, fresh: false })));
    const night = renderToStaticMarkup(createElement('svg', null, createElement(Stall, { night: true, fresh: true })));
    expect(day).toContain('開');
    expect(day).not.toContain('新入荷');
    expect(night).toContain('準備中');
    expect(night).toContain('新入荷');
  });

  it('sells nothing that looks like a journey gift', () => {
    // The dearest piece is a bridge, not a lantern or a tanuki: the gifts' own art lives in Gifts.tsx and Scenery.tsx.
    expect(placeable.some((item) => /tanuki|狸|daruma|だるま|furin|風鈴/i.test(item.name + item.english))).toBe(false);
  });
});
