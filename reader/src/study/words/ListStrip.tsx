import { useEffect, useId, useLayoutEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';

import type { CustomList } from '@/types/kanji';

import { fitCount, matchingLists } from './listFit';

export type ListChoice = number | 'mine' | 'all';

interface Props {
  lists: CustomList[];
  value: ListChoice;
  mineCount: number;
  /** The data type of a drag of words. */
  dragType: string;
  onPick: (list: ListChoice) => void;
  onDrop: (event: DragEvent, target: number | 'mine') => void;
}

/**
 * The lists over the Words table, in one row: All, My words, the chosen list, then as many as fit. The rest are behind
 * "More lists", which a drag of words opens and can be dropped into.
 */
export function ListStrip({ lists, value, mineCount, dragType, onPick, onDrop }: Props) {
  const row = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const filter = useRef<HTMLInputElement>(null);
  const optionsId = useId();
  /** How many of the other lists fit; null while all are drawn to be measured. */
  const [fit, setFit] = useState<number | null>(null);
  const [open, setOpen] = useState<'click' | 'drag' | null>(null);
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  /** Where the popover hangs: under its button, kept inside the row. */
  const [left, setLeft] = useState(0);
  const [over, setOver] = useState<number | 'mine' | null>(null);

  const chosen = lists.find((l) => l.id === value);
  const others = lists.filter((l) => l !== chosen);
  const shown = fit === null ? others : others.slice(0, fit);
  const hidden = others.length - shown.length;
  const found = matchingLists(lists, text);

  /** The row's width the fit was measured at. */
  const measured = useRef(0);

  // Measured again whenever what is in the row changes.
  useLayoutEffect(() => setFit(null), [lists, value, mineCount]);
  useLayoutEffect(() => {
    const el = row.current;
    if (!el || fit !== null) return;
    const width = (node: Element) => node.getBoundingClientRect().width;
    const { columnGap, paddingLeft, paddingRight } = getComputedStyle(el);
    const gap = parseFloat(columnGap) || 0;
    const inner = el.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
    const taken = [...el.querySelectorAll('[data-fixed]')].reduce((sum, node) => sum + width(node) + gap, 0);
    const widths = [...el.querySelectorAll('[data-other]')].map(width);
    measured.current = el.clientWidth;
    setFit(fitCount(widths, inner - taken, gap, more.current ? width(more.current) : 0));
  }, [fit, lists, value]);
  // The row's width changes with the window and the pane, the pills' with the fonts as they arrive.
  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const again = () => setFit(null);
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== measured.current) again();
    });
    observer.observe(el);
    document.fonts.addEventListener('loadingdone', again);
    void document.fonts.ready.then(again);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', again);
    };
  }, []);

  const close = (refocus: boolean) => {
    setOpen(null);
    setText('');
    setAt(0);
    setOver(null);
    if (refocus) more.current?.focus();
  };

  useLayoutEffect(() => {
    const box = popover.current;
    const button = more.current;
    const wrap = box?.offsetParent;
    if (!open || !box || !button || !wrap) return;
    const from = button.getBoundingClientRect().left - wrap.getBoundingClientRect().left;
    setLeft(Math.max(0, Math.min(from, wrap.clientWidth - box.offsetWidth)));
  }, [open]);

  useEffect(() => {
    if (open === 'click') filter.current?.focus();
    if (!open) return;
    const outside = (event: Event) => {
      if (!popover.current?.contains(event.target as Node) && !more.current?.contains(event.target as Node)) close(false);
    };
    const dragged = () => close(false);
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('dragend', dragged);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('dragend', dragged);
    };
  }, [open]);

  const pick = (id: number) => {
    onPick(value === id ? 'all' : id);
    close(true);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // The popover's keys are its own: not the table's arrows, nor its Esc.
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = Math.min(found.length - 1, Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)));
      setAt(next);
      document.getElementById(`${optionsId}-${next}`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && found[at]) {
      event.preventDefault();
      pick(found[at].id);
    }
  };

  const drops = (target: number | 'mine') => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(dragType)) return;
      e.preventDefault();
      setOver(target);
    },
    onDragLeave: () => setOver(null),
    onDrop: (e: DragEvent) => {
      onDrop(e, target);
      close(false);
    },
  });

  const chip = (list: CustomList, kind: 'data-fixed' | 'data-other') => (
    <button
      key={list.id}
      {...{ [kind]: '' }}
      className={`list-chip${value === list.id ? ' on' : ''}${over === list.id ? ' drop' : ''}`}
      aria-pressed={value === list.id}
      title={list.name}
      onClick={() => onPick(value === list.id ? 'all' : list.id)}
      {...drops(list.id)}
    >
      <span className="list-chip-name">{list.name}</span> <span className="muted">{list.wordCount}</span>
    </button>
  );

  return (
    <div className="list-strip-wrap">
      <div ref={row} className="list-strip" role="group" aria-label="Lists: click to filter, drop words to add them" title="Drag words onto a list">
        <button data-fixed="" className={`list-chip${value === 'all' ? ' on' : ''}`} aria-pressed={value === 'all'} onClick={() => onPick('all')}>
          All
        </button>
        <button
          data-fixed=""
          className={`list-chip mine${value === 'mine' ? ' on' : ''}${over === 'mine' ? ' drop' : ''}`}
          aria-pressed={value === 'mine'}
          title="Drop words here"
          onClick={() => onPick(value === 'mine' ? 'all' : 'mine')}
          {...drops('mine')}
        >
          My words <span className="muted">{mineCount}</span>
        </button>
        {chosen && chip(chosen, 'data-fixed')}
        {shown.map((list) => chip(list, 'data-other'))}
        {(fit === null ? others.length > 0 : hidden > 0) && (
          <button
            ref={more}
            className="list-chip list-more"
            aria-expanded={open !== null}
            aria-haspopup="dialog"
            onClick={() => (open ? close(true) : setOpen('click'))}
            onDragEnter={(e) => e.dataTransfer.types.includes(dragType) && setOpen((o) => o ?? 'drag')}
            onDragOver={(e) => e.dataTransfer.types.includes(dragType) && e.preventDefault()}
          >
            More lists <span className="muted">{hidden}</span> <span aria-hidden="true">▾</span>
          </button>
        )}
      </div>
      {open && (
        <div ref={popover} className="list-popover" style={{ left }} role="dialog" aria-label="All lists" onKeyDown={onKeyDown}>
          <input
            ref={filter}
            type="search"
            placeholder="Find a list"
            aria-label="Find a list"
            role="combobox"
            aria-expanded="true"
            aria-controls={optionsId}
            aria-activedescendant={found[at] ? `${optionsId}-${at}` : undefined}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setAt(0);
            }}
          />
          <ul id={optionsId} role="listbox" aria-label="Lists">
            {found.map((list, index) => (
              <li
                key={list.id}
                id={`${optionsId}-${index}`}
                role="option"
                aria-selected={value === list.id}
                className={`${index === at ? 'at' : ''}${over === list.id ? ' drop' : ''}`}
                onClick={() => pick(list.id)}
                {...drops(list.id)}
              >
                <span>{list.name}</span>
                <span className="muted">{list.wordCount}</span>
              </li>
            ))}
          </ul>
          {found.length === 0 && <p className="muted">No list matches</p>}
          <p className="muted list-popover-hint">Drag words onto a list</p>
        </div>
      )}
    </div>
  );
}
