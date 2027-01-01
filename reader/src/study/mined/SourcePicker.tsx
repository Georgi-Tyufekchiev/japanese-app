import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { filterGroups } from './selection';
import type { MinedIndex } from './sources';

/**
 * "More sources": every source, grouped by kind, with a search field. Arrows move, Enter chooses, Esc closes and the
 * focus goes back to the button; a click outside or leaving it closes it too.
 */
export function SourcePicker({ index, choice, onChoose }: { index: MinedIndex; choice: string; onChoose: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const id = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const groups = filterGroups(index, query);
  const options = groups.flatMap((g) => g.sources);
  const at = Math.min(active, options.length - 1);

  const close = (refocus: boolean) => {
    setOpen(false);
    if (refocus) button.current?.focus();
  };
  const choose = (source: string) => {
    onChoose(source);
    close(true);
  };

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`${id}-${at}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, at, id]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (options.length > 0) setActive((at + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (options[at]) choose(options[at].id);
    }
  };

  return (
    <div className="mined-more" ref={wrapper} onBlur={(e) => e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button
        ref={button}
        type="button"
        className="pill"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => {
          setQuery('');
          setActive(Math.max(0, index.groups.flatMap((g) => g.sources).findIndex((s) => s.id === choice)));
          setOpen(!open);
        }}
      >
        More sources <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="mined-picker">
          <input
            autoFocus
            type="search"
            role="combobox"
            aria-label="Find a source"
            aria-expanded="true"
            aria-controls={id}
            aria-activedescendant={options[at] ? `${id}-${at}` : undefined}
            placeholder="Find a source"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
          />
          <div className="mined-picker-list" role="listbox" id={id} aria-label="Sources">
            {groups.map((group) => (
              <div key={group.kind} role="group" aria-label={group.label}>
                <p className="mined-picker-kind muted" aria-hidden="true">
                  {group.label}
                </p>
                {group.sources.map((source) => {
                  const n = options.indexOf(source);
                  return (
                    <div
                      key={source.id}
                      id={`${id}-${n}`}
                      role="option"
                      aria-selected={source.id === choice}
                      className={`mined-option${n === at ? ' active' : ''}`}
                      title={source.title}
                      onPointerDown={(e) => e.preventDefault()}
                      onPointerMove={() => setActive(n)}
                      onClick={() => choose(source.id)}
                    >
                      <span>{source.title}</span>
                      <span className="mined-count">{source.lines.length}</span>
                    </div>
                  );
                })}
              </div>
            ))}
            {options.length === 0 && <p className="muted mined-picker-none">No source found</p>}
          </div>
        </div>
      )}
    </div>
  );
}
