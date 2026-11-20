import type { ReactNode } from 'react';

import { InfoButton } from '../ui/InfoButton';

/**
 * A part of Stats: a small heading over its content, a hairline above it, no box (docs/pc-redesign.md 4, P7). How to
 * read it, when worth saying, goes behind a ? beside the heading (`info`).
 */
export function StatBlock({ title, info, children, className }: { title: string; info?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`st-block${className ? ` ${className}` : ''}`}>
      {info ? (
        <div className="settings-heading">
          <h2 className="section-title">{title}</h2>
          <InfoButton label={title}>{info}</InfoButton>
        </div>
      ) : (
        <h2 className="section-title">{title}</h2>
      )}
      {children}
    </section>
  );
}
