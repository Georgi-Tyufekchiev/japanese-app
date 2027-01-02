import type { ReactNode } from 'react';

/** The four things a page can be besides its content. A failed load never reads as "nothing saved". */
export function Loading({ children = 'Loading…' }: { children?: ReactNode }) {
  return (
    <p className="state muted" role="status">
      {children}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="state muted">{children}</p>;
}

/** Things are there, but the filters hide them all. */
export function FilteredEmpty({ children = 'Nothing matches', onClear }: { children?: ReactNode; onClear: () => void }) {
  return (
    <div className="state state-block" role="status">
      <p className="state muted">{children}</p>
      <button className="button small quiet" onClick={onClear}>
        Clear filters
      </button>
    </div>
  );
}

/** `message`: one sentence, the cause and the fix. */
export function Failed({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="state state-block" role="alert">
      <p className="state error">{message}</p>
      {onRetry && (
        <button className="button small outline" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
