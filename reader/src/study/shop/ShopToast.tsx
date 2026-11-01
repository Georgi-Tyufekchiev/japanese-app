import { useEffect } from 'react';

import { itemById } from '../../shop/catalogue';
import { useShop } from '../../shop/store';
import { UNDO_MS, useToast } from './shopUi';

/** "雪見灯籠 is yours · Undo" at the bottom for ten seconds; then the purchase is kept (docs/pc-shop.md 3). */
export function ShopToast() {
  const itemId = useToast((s) => s.itemId);
  const item = itemId ? itemById(itemId) : undefined;

  useEffect(() => {
    if (!itemId) return;
    const timer = setTimeout(() => useToast.getState().hide(), UNDO_MS);
    return () => clearTimeout(timer);
  }, [itemId]);

  if (!item) return null;
  return (
    <div className="shop-toast" role="status">
      <span>
        <span lang="ja">{item.name}</span> is yours
      </span>
      <button
        className="link"
        onClick={() => {
          useShop.getState().undo(item.id);
          useToast.getState().hide();
        }}
      >
        Undo
      </button>
    </div>
  );
}
