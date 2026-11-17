import type { ReactNode } from 'react';

/** A part of Stats: a small heading over its content, a hairline above it, no box (docs/pc-redesign.md 4, P7). */
export function StatBlock({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`st-block${className ? ` ${className}` : ''}`}>
      <h2 className="section-title">{title}</h2>
      {children}
    </section>
  );
}
