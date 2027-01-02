import { useEffect, useRef, type ReactNode } from 'react';

/** The route the last header was shown for: a header for another one is a route change. */
let shownRoute: string | null = null;
/** Set by a page that puts the focus back where it was (Study's way back): that wins over the title. */
let restoring: () => boolean = () => false;

export function holdHeadingFocus(when: () => boolean): void {
  restoring = when;
}

const routeNow = () => (typeof window === 'undefined' ? '' : window.location.hash);

/**
 * Whether a new page's title may take the focus (ui-standard-pc.md 10): only when nothing else has it, that is the
 * page itself or the rail's button that was just pressed, and nothing is about to be given it back.
 */
export function headingMayTakeFocus(active: { tagName: string; closest(selector: string): unknown } | null, returning: boolean): boolean {
  if (returning) return false;
  return active === null || active.tagName === 'BODY' || Boolean(active.closest('.rail'));
}

/**
 * The header every page has: its title, then at the right a fact about it (`note`: a count, a date) and its actions,
 * and a second line for tabs or filters (`children`).
 */
export function PageHeader({
  title,
  over,
  lead,
  note,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  /** A small label over the title (a round's summary: which drill). */
  over?: ReactNode;
  /** Before the title: the brand, on a page without the rail. */
  lead?: ReactNode;
  note?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const route = routeNow();
    const changed = shownRoute !== null && shownRoute !== route;
    shownRoute = route;
    if (changed && headingMayTakeFocus(document.activeElement, restoring())) heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <header className={className ? `view-header ${className}` : 'view-header'}>
      {over && <p className="section-title">{over}</p>}
      <div className="view-head">
        {lead}
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
        {note && <p className="muted view-note">{note}</p>}
        {actions && <div className="view-actions">{actions}</div>}
      </div>
      {children && <div className="view-row">{children}</div>}
    </header>
  );
}
