import { useEffect, useRef, type KeyboardEvent } from 'react';

/** The tab an arrow, Home or End goes to; null for any other key. */
export function nextTab<T extends string>(ids: readonly T[], current: T, key: string): T | null {
  const at = ids.indexOf(current);
  const to =
    key === 'ArrowRight' ? (at + 1) % ids.length : key === 'ArrowLeft' ? (at - 1 + ids.length) % ids.length : key === 'Home' ? 0 : key === 'End' ? ids.length - 1 : -1;
  return ids[to] ?? null;
}

/** A row of text tabs: one tab stop, arrows move and choose, and the chosen one is scrolled into view. */
export function TextTabs<T extends string>({ tabs, value, onChange, label }: { tabs: readonly { id: T; label: string; title?: string }[]; value: T; onChange: (id: T) => void; label: string }) {
  const list = useRef<HTMLDivElement>(null);
  const chosen = () => list.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');

  useEffect(() => {
    chosen()?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [value]);

  const onKeyDown = (event: KeyboardEvent) => {
    const to = nextTab(tabs.map((t) => t.id), value, event.key);
    if (to === null) return;
    // Taken here: the page's own arrow keys are not for this.
    event.preventDefault();
    event.stopPropagation();
    onChange(to);
    requestAnimationFrame(() => chosen()?.focus());
  };

  return (
    <div ref={list} className="text-tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <button key={tab.id} type="button" role="tab" aria-selected={tab.id === value} tabIndex={tab.id === value ? 0 : -1} title={tab.title} onClick={() => onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </div>
  );
}
