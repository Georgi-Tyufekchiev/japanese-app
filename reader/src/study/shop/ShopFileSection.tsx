import { useEffect, useRef, useState } from 'react';

import { localDateString } from '@/services/srs/dates';

import { boughtSinceDownload, parseShopFile, serializeShopFile, shopFileName } from '../../shop/shopFile';
import { useShop } from '../../shop/store';

/** A shop file is a few kilobytes; anything near this is not one. */
const MAX_SHOP_FILE_BYTES = 5 * 1024 * 1024;

type Status = { kind: 'idle' } | { kind: 'loaded'; added: number } | { kind: 'error'; message: string };

/**
 * Data's Shop row (docs/pc-shop.md 5.2): what was bought lives on this PC only, so this is how it moves to another PC
 * or is kept safe. Loading merges (the same file twice changes nothing). Backups and sync never carry it.
 */
export function ShopFileSection() {
  const shop = useShop((s) => s.shop);
  const loaded = useShop((s) => s.loaded);
  const picker = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  useEffect(() => {
    // Data can be the first thing opened; the store is normally loaded by the shop provider already.
    if (!loaded) void useShop.getState().load();
  }, [loaded]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([serializeShopFile(shop)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = shopFileName(localDateString(new Date()));
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    useShop.getState().markDownloaded();
  };

  const load = async (file: File | undefined) => {
    if (!file) return;
    try {
      if (file.size >= MAX_SHOP_FILE_BYTES) throw new Error('This is not a shop file: it is too large.');
      const incoming = parseShopFile(await file.text());
      setStatus({ kind: 'loaded', ...useShop.getState().loadFile(incoming) });
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    } finally {
      if (picker.current) picker.current.value = '';
    }
  };

  const since = boughtSinceDownload(shop);
  return (
    <section className="card data-action" aria-label="Shop">
      <h2 className="section-title">Shop</h2>
      <p>
        What you bought in the shop (土産屋) stays on this PC, not in a backup or on the phone. Download the shop file to keep it safe or
        to move it to another PC; loading one adds what it holds and never takes anything away.
      </p>
      <input ref={picker} type="file" accept="application/json,.json" hidden onChange={(e) => void load(e.target.files?.[0])} />
      <div className="data-buttons">
        <button className="button outline" onClick={download}>
          Download the shop file
        </button>
        <button className="button outline" onClick={() => picker.current?.click()}>
          Load a shop file…
        </button>
      </div>
      {since > 0 && (
        <p className="muted">
          Bought since the last shop file: {since} {since === 1 ? 'item' : 'items'}.
        </p>
      )}
      {status.kind === 'loaded' && (
        <p>{status.added > 0 ? `Loaded: ${status.added} new ${status.added === 1 ? 'item' : 'items'}.` : 'Loaded: nothing new in this file.'}</p>
      )}
      {status.kind === 'error' && <p className="error">{status.message}</p>}
    </section>
  );
}
