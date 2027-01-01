import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

import { browseKanji, getCustomLists, searchKanji } from '@/services/db/queries';
import { LEITNER_BOXES, leitnerName, type BoxFilter, type CustomList, type JlptFilter, type KanjiFilters, type KanjiSummary, type LeitnerStatus } from '@/types/kanji';

import { useDataStore } from '../dataStore';
import { useNavTarget } from '../nav';
import { WordPane } from '../words/WordPane';
import { KanjiPane, KanjiTiles } from './KanjiPane';
import { PageHeader } from '../../ui/PageHeader';
import { byName } from '../lists/order';
import { usePaneReturn } from '../words/paneReturn';
import { gridStep } from './gridStep';

/** Kanji drawn at once; every Joyo + Jinmeiyo kanji is ~2,800. */
const PAGE = 500;
const SEARCH_LIMIT = 200;

/** What the pane beside the grid shows: a kanji, or a word opened from it (with a way back). */
type Open = { kind: 'kanji'; literal: string } | { kind: 'word'; id: number; from: string };

type Density = 'meanings' | 'compact';
/** Kept while Study stays open; nothing is stored. */
let lastDensity: Density = 'meanings';

const tileSelector = (literal: string) => `.kanji-tile[data-literal="${literal}"]`;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * Kanji (docs/pc-reader.md 4.9): the grid and a kanji's details side by side. Search by kanji, reading or meaning,
 * filter by JLPT, writing box and list; ← → step through the grid (↑ ↓ by a row while one is open), Esc closes the
 * pane, / searches.
 */
export function KanjiView() {
  const revision = useDataStore((s) => s.revision);
  const [filters, setFilters] = useState<KanjiFilters>({ jlpt: 'all', grade: 'all', box: 'all', list: 'all' });
  const [typed, setTyped] = useState('');
  const [text, setText] = useState('');
  const [pages, setPages] = useState(1);
  const [kanji, setKanji] = useState<KanjiSummary[] | null>(null);
  const [lists, setLists] = useState<CustomList[]>([]);
  const [open, setOpen] = useState<Open | null>(null);
  const [error, setError] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const [density, setDensity] = useState<Density>(lastDensity);
  /** The kanji to keep in sight across a change of density. */
  const anchor = useRef<string | null>(null);
  const current = open?.kind === 'kanji' ? open.literal : open?.kind === 'word' ? open.from : null;
  const root = usePaneReturn(current, tileSelector);

  useEffect(() => {
    const timer = setTimeout(() => setText(typed.trim()), 200);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    let active = true;
    Promise.all([text ? searchKanji(text, SEARCH_LIMIT, filters) : browseKanji(filters, PAGE * pages, 0), getCustomLists()]).then(
      ([found, allLists]) => {
        if (!active) return;
        setKanji(found);
        setLists(byName(allLists));
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      active = false;
    };
  }, [filters, text, pages, revision]);

  const change = (next: Partial<KanjiFilters>) => {
    setFilters((f) => ({ ...f, ...next }));
    setPages(1);
  };
  const openKanji = (literal: string) => setOpen({ kind: 'kanji', literal });
  useNavTarget('kanji', (target) => openKanji(target.literal));

  // A pane opening narrows the grid: the chosen kanji stays in sight.
  useLayoutEffect(() => {
    if (current !== null) root.current?.querySelector(`.kanji-grid ${tileSelector(current)}`)?.scrollIntoView({ block: 'nearest' });
  }, [current, root]);

  const changeDensity = (next: Density) => {
    const main = root.current?.closest('.main');
    const tiles = [...(root.current?.querySelectorAll<HTMLElement>('.kanji-grid .kanji-tile') ?? [])];
    const top = main?.getBoundingClientRect().top ?? 0;
    // Nothing to hold while the page is at its top.
    anchor.current = current ?? (main && main.scrollTop > 0 ? (tiles.find((t) => t.getBoundingClientRect().top >= top)?.dataset.literal ?? null) : null);
    lastDensity = next;
    setDensity(next);
  };
  useLayoutEffect(() => {
    if (anchor.current) root.current?.querySelector(`.kanji-grid ${tileSelector(anchor.current)}`)?.scrollIntoView({ block: current ? 'nearest' : 'start' });
    anchor.current = null;
  }, [density, current, root]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen((o) => (o?.kind === 'word' ? { kind: 'kanji', literal: o.from } : null));
        return;
      }
      if (isTyping(event.target) || event.altKey || event.ctrlKey) return;
      if (event.key === '/') {
        event.preventDefault();
        search.current?.focus();
        return;
      }
      if (!kanji || kanji.length === 0 || open?.kind === 'word') return;
      const row = event.key === 'ArrowUp' || event.key === 'ArrowDown';
      // ↑ ↓ scroll the page or the pane unless a kanji is open and the keys aren't the pane's.
      if (row && (!open || (event.target instanceof Element && event.target.closest('.detail-pane')))) return;
      const tiles = [...(root.current?.querySelectorAll<HTMLElement>('.kanji-grid .kanji-tile') ?? [])];
      // The pane may have taken the grid's place: no rows to step by then.
      if (row && !tiles[0]?.offsetParent) return;
      const columns = tiles.filter((t) => t.offsetTop === tiles[0]?.offsetTop).length;
      const at = open ? kanji.findIndex((k) => k.literal === open.literal) : -1;
      const to = gridStep(at, event.key, columns, kanji.length);
      if (to === null) return;
      event.preventDefault();
      // The focus goes along when it is on the grid, so only one tile is ringed.
      if (tiles.includes(document.activeElement as HTMLElement)) tiles[to]?.focus({ preventScroll: true });
      openKanji(kanji[to].literal);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div ref={root} className={`words browse${open ? ' with-pane' : ''}`}>
      <div className="words-main">
        <PageHeader
          title="Kanji"
          aside={
            <div className="segmented" role="group" aria-label="Tiles">
              {(['meanings', 'compact'] as Density[]).map((d) => (
                <button key={d} className={density === d ? 'on' : ''} aria-pressed={density === d} onClick={() => changeDensity(d)}>
                  {d === 'meanings' ? 'Meanings' : 'Compact'}
                </button>
              ))}
            </div>
          }
        />
        <div className="words-toolbar">
          <div className="search-field">
            <input
              ref={search}
              type="search"
              className="search"
              placeholder="Search kanji"
              title="Kanji, reading or meaning"
              aria-label="Search kanji"
              aria-keyshortcuts="/"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
            <kbd aria-hidden="true">/</kbd>
          </div>
          <select
            value={String(filters.jlpt)}
            aria-label="JLPT level"
            onChange={(e) => change({ jlpt: e.target.value === 'all' || e.target.value === 'none' ? e.target.value : (Number(e.target.value) as JlptFilter) })}
          >
            <option value="all">Any level</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                N{n}
              </option>
            ))}
            <option value="none">Not in the JLPT lists</option>
          </select>
          <select
            value={String(filters.box)}
            aria-label="Writing box"
            onChange={(e) => change({ box: e.target.value === 'all' || e.target.value === 'new' ? e.target.value : (Number(e.target.value) as BoxFilter) })}
          >
            <option value="all">Any progress</option>
            <option value="new">New</option>
            {LEITNER_BOXES.map((box) => (
              <option key={box} value={box}>
                {leitnerName(box)}
              </option>
            ))}
          </select>
          <select value={String(filters.list)} aria-label="List" onChange={(e) => change({ list: e.target.value === 'all' ? 'all' : Number(e.target.value) })}>
            <option value="all">Any list</option>
            {lists.map((list) => (
              <option key={list.id} value={list.id}>
                {list.name}
              </option>
            ))}
          </select>
        </div>
        <ul className="box-legend" aria-label="Writing progress">
          <li aria-hidden="true">Writing progress</li>
          {([null, ...LEITNER_BOXES] as LeitnerStatus[]).map((status) => (
            <li key={status ?? 'new'} style={{ '--box': `var(--box-${status ?? 'new'})` } as CSSProperties}>
              <span className={`box-dot${status === null ? ' new' : ''}`} />
              {leitnerName(status)}
            </li>
          ))}
        </ul>
        {error && <p className="error">{error}</p>}
        {kanji === null ? (
          <p className="muted">Loading kanji…</p>
        ) : kanji.length === 0 ? (
          <p className="empty">No kanji match.</p>
        ) : (
          <>
            <div className="kanji-grid">
              <KanjiTiles kanji={kanji} onOpen={openKanji} selected={current} meanings={density === 'meanings'} />
            </div>
            <p className="muted table-foot">
              {kanji.length} kanji
              {!text && kanji.length >= PAGE * pages && (
                <>
                  {' · '}
                  <button className="link" onClick={() => setPages((p) => p + 1)}>
                    Show more
                  </button>
                </>
              )}
            </p>
          </>
        )}
      </div>
      {open?.kind === 'kanji' && (
        <KanjiPane
          literal={open.literal}
          back="Kanji"
          onOpenKanji={openKanji}
          onOpenWord={(id) => setOpen({ kind: 'word', id, from: open.literal })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'word' && (
        <WordPane
          id={open.id}
          back={open.from}
          onOpenWord={(id) => setOpen({ ...open, id })}
          onClose={() => setOpen({ kind: 'kanji', literal: open.from })}
        />
      )}
    </div>
  );
}
