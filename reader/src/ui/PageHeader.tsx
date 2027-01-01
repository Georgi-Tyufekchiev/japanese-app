import type { ReactNode } from 'react';

/** A page's head: its title, what sits opposite it (a fact or an option), and an optional second row (filters). */
export function PageHeader({ title, aside, children }: { title: ReactNode; aside?: ReactNode; children?: ReactNode }) {
  return (
    <header className="view-header">
      <h1>{title}</h1>
      {aside}
      {children && <div className="view-header-more">{children}</div>}
    </header>
  );
}
