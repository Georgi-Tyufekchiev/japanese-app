import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';

import type { CustomList } from '@/types/kanji';

import { filterLists, moveHighlight } from './listStrip';

/**
 * The lists that don't fit the row: a search, each with its word count, ↑ ↓ and Enter. Dragged words open it and it
 * stays open while they cross into it; each row takes a drop as the chips do.
 */
export function MoreLists({
  lists,
  dragType,
  dropTarget,
  onPick,
  dropProps,
}: {
  lists: CustomList[];
  dragType: string;
  dropTarget: number | null;
  onPick: (id: number) => void;
  dropProps: (id: number) => {
    onDragOver: (e: DragEvent) => void;
    onDragLeave: () => void;
    onDrop: (e: DragEvent) => void;
  };
}) {
  const [open, setOpen] = useState<'typed' | 'dragged' | null>(null);
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const button = useRef<HTMLButtonElement>(null);
  const found = filterLists(lists, text);
  const highlighted = found[Math.min(at, found.length - 1)];

  const close = () => {
    setOpen(null);
    setText('');
    setAt(0);
  };
  // A drag that ends anywhere, dropped or not, is over.
  useEffect(() => {
    if (!open) return;
    window.addEventListener('dragend', close);
    return () => window.removeEventListener('dragend', close);
  }, [open]);

  const pick = (id: number) => {
    close();
    onPick(id);
    button.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (!open || event.nativeEvent.isComposing) return;
    // The page's own ↑ ↓ and Esc must not act under the open box.
    if (event.key === 'Escape') {
      close();
      button.current?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') setAt((n) => moveHighlight(n, event.key === 'ArrowDown', found.length));
    else if (event.key === 'Enter' && highlighted && event.target instanceof HTMLInputElement) pick(highlighted.id);
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div
      className="more-lists"
      onKeyDown={onKeyDown}
      onBlur={(e) => open === 'typed' && !e.currentTarget.contains(e.relatedTarget) && close()}
    >
      <button
        ref={button}
        className="list-chip"
        aria-expanded={open !== null}
        onClick={() => (open ? close() : setOpen('typed'))}
        onDragEnter={(e) => e.dataTransfer.types.includes(dragType) && setOpen('dragged')}
      >
        More lists <span className="muted">{lists.length}</span>
      </button>
      {open && (
        <div className="more-lists-box">
          <input
            className="search"
            type="search"
            role="combobox"
            aria-expanded="true"
            aria-controls="more-lists-options"
            aria-activedescendant={highlighted ? `more-list-${highlighted.id}` : undefined}
            aria-label="Find a list"
            placeholder="Find a list"
            autoFocus={open === 'typed'}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setAt(0);
            }}
          />
          {/* The field keeps the focus while an option is clicked. */}
          <ul id="more-lists-options" role="listbox" aria-label="More lists" onMouseDown={(e) => e.preventDefault()}>
            {found.map((list) => (
              <li
                key={list.id}
                id={`more-list-${list.id}`}
                role="option"
                aria-selected={list === highlighted}
                className={dropTarget === list.id ? 'drop' : list === highlighted ? 'on' : undefined}
                onClick={() => pick(list.id)}
                {...dropProps(list.id)}
              >
                <span className="more-lists-name">{list.name}</span>
                <span className="muted">{list.wordCount}</span>
              </li>
            ))}
          </ul>
          {found.length === 0 && <p className="muted">No list matches</p>}
        </div>
      )}
    </div>
  );
}
