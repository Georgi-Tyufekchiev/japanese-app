import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

import { browseKanji, getCustomLists, searchKanji } from '@/services/db/queries';
import { LEITNER_BOXES, leitnerName, type BoxFilter, type CustomList, type JlptFilter, type KanjiFilters, type KanjiSummary } from '@/types/kanji';

import { useDataStore } from '../dataStore';
import { useNavTarget } from '../nav';
import { keepPlace, placeOf, step } from '../trail';
import { WordPane } from '../words/WordPane';
import { anchorTile } from './density';
import { KanjiPane, KanjiTiles } from './KanjiPane';
import { PageHeader } from '../../ui/PageHeader';
import { Empty, Failed, FilteredEmpty, Loading } from '../../ui/States';

/** Kanji drawn at once; every Joyo + Jinmeiyo kanji is ~2,800. */
const PAGE = 500;
const SEARCH_LIMIT = 200;

const NO_FILTERS: KanjiFilters = { jlpt: 'all', grade: 'all', box: 'all', list: 'all' };

/** What the pane beside the grid shows: a kanji, or a word opened from it (with a way back). */
type Open = { kind: 'kanji'; literal: string } | { kind: 'word'; id: number; from: string };

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * Kanji (docs/pc-reader.md 4.9): the grid and a kanji's details side by side. Search by kanji, reading or meaning,
 * filter by JLPT, writing box and list; ← → step through the grid, Esc closes the pane, / searches.
 */
export function KanjiView() {
  const revision = useDataStore((s) => s.revision);
  // The grid as this visit left it (trail.ts).
  const [kept] = useState(() => placeOf('kanji'));
  const [filters, setFilters] = useState<KanjiFilters>(kept.filters ?? NO_FILTERS);
  const [typed, setTyped] = useState(kept.typed ?? '');
  const [text, setText] = useState(() => (kept.typed ?? '').trim());
  const [pages, setPages] = useState(kept.pages ?? 1);
  const [kanji, setKanji] = useState<KanjiSummary[] | null>(null);
  const [lists, setLists] = useState<CustomList[]>([]);
  const [open, setOpen] = useState<Open | null>(kept.open ?? null);
  const [compact, setCompact] = useState(kept.compact ?? false);
  useEffect(() => {
    keepPlace('kanji', { filters, typed, pages, open, compact });
  }, [filters, typed, pages, open, compact]);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  /** The tile to hold still while the grid changes, and where it was. */
  const anchor = useRef<{ index: number; top: number } | null>(null);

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
        setLists(allLists);
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      active = false;
    };
  }, [filters, text, pages, revision, attempt]);

  const change = (next: Partial<KanjiFilters>) => {
    setFilters((f) => ({ ...f, ...next }));
    setPages(1);
  };
  const openKanji = (literal: string) => setOpen({ kind: 'kanji', literal });
  useNavTarget('kanji', (target) => openKanji(target.literal));
  // A link in the pane opens another page: Back returns to the one it was on. The grid and the arrows only choose.
  const follow = (next: Open) => {
    step();
    setOpen(next);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      if (event.key === 'Escape') {
        setOpen((o) => (o?.kind === 'word' ? { kind: 'kanji', literal: o.from } : null));
        return;
      }
      if (isTyping(event.target) || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && kanji && kanji.length > 0 && open?.kind !== 'word') {
        event.preventDefault();
        const at = open ? kanji.findIndex((k) => k.literal === open.literal) : -1;
        const next = kanji[Math.min(kanji.length - 1, Math.max(0, at + (event.key === 'ArrowRight' ? 1 : -1)))];
        openKanji(next.literal);
        grid.current?.querySelector(`[data-literal="${next.literal}"]`)?.scrollIntoView({ block: 'nearest' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const current = open?.kind === 'kanji' ? open.literal : open?.kind === 'word' ? open.from : null;

  const tiles = () => [...(grid.current?.querySelectorAll('.kanji-tile') ?? [])];
  const switchTo = (next: boolean) => {
    const main = document.querySelector('.main');
    const all = tiles();
    if (next === compact) return;
    if (main && all.length > 0) {
      const boxes = all.map((t) => t.getBoundingClientRect());
      const index = anchorTile(boxes, main.getBoundingClientRect(), all.findIndex((t) => t.classList.contains('open')));
      anchor.current = { index, top: boxes[index].top };
    }
    setCompact(next);
  };
  useLayoutEffect(() => {
    const held = anchor.current;
    anchor.current = null;
    const tile = held && tiles()[held.index];
    const main = document.querySelector('.main');
    if (held && tile && main) main.scrollTop += tile.getBoundingClientRect().top - held.top;
  }, [compact]);

  // The grid is hidden under a full-page pane (narrow), which takes the focus with it: give it to the kanji left.
  const left = useRef<string | null>(current);
  useEffect(() => {
    if (current === null && left.current !== null && document.activeElement === document.body)
      grid.current?.querySelector<HTMLElement>(`[data-literal="${left.current}"]`)?.focus({ preventScroll: true });
    left.current = current;
  }, [current]);

  const filtered = typed.trim() !== '' || filters.jlpt !== 'all' || filters.box !== 'all' || filters.list !== 'all';

  return (
    <div className={`words list-detail${open ? ' with-pane' : ''}`}>
      <div className="words-main">
        <PageHeader
          title="Kanji"
          actions={
            <div className="segmented" role="group" aria-label="Grid">
              {[false, true].map((value) => (
                <button key={String(value)} className={compact === value ? 'on' : ''} aria-pressed={compact === value} onClick={() => switchTo(value)}>
                  {value ? 'Compact' : 'Meanings'}
                </button>
              ))}
            </div>
          }
        />
        <div className="words-toolbar" role="group" aria-label="Search and filters">
          <input
            type="search"
            className="search"
            placeholder="Search: kanji, reading (kana or romaji) or meaning"
            aria-label="Search kanji"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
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
          <li className="muted">Writing progress</li>
          {[null, ...LEITNER_BOXES].map((box) => (
            <li key={box ?? 'new'} style={{ '--box': `var(--box-${box ?? 'new'})` } as CSSProperties}>
              <span className="kanji-mark" />
              {leitnerName(box)}
            </li>
          ))}
        </ul>
        {error && kanji !== null && <p className="error">{error}</p>}
        {kanji === null ? (
          error ? (
            <Failed
              message={error}
              onRetry={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }}
            />
          ) : (
            <Loading>Loading kanji…</Loading>
          )
        ) : kanji.length === 0 ? (
          filtered ? (
            <FilteredEmpty
              onClear={() => {
                setTyped('');
                setText('');
                change(NO_FILTERS);
              }}
            >
              No kanji match.
            </FilteredEmpty>
          ) : (
            <Empty>No kanji match.</Empty>
          )
        ) : (
          <>
            <div ref={grid}>
              <KanjiTiles kanji={kanji} onOpen={openKanji} selected={current} meanings={!compact} />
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
          onOpenKanji={(literal) => follow({ kind: 'kanji', literal })}
          onOpenWord={(id) => follow({ kind: 'word', id, from: open.literal })}
          onClose={() => setOpen(null)}
        />
      )}
      {open?.kind === 'word' && (
        <WordPane
          id={open.id}
          onOpenWord={(id) => follow({ ...open, id })}
          onClose={() => setOpen({ kind: 'kanji', literal: open.from })}
        />
      )}
    </div>
  );
}
