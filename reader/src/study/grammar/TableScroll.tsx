import type { ReactNode } from 'react';

/** A wide or long table's own scroll: a labelled region, reachable from the keyboard. */
export function TableScroll({ label, tall = false, children }: { label: string; tall?: boolean; children: ReactNode }) {
  return (
    <div className={`table-scroll${tall ? ' tall' : ''}`} role="region" aria-label={label} tabIndex={0}>
      {children}
    </div>
  );
}
