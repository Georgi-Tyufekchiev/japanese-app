import { useCallback, useEffect, useMemo, useState, type DragEvent, type MouseEvent } from 'react';

import { addMyWords, countMyWords } from '@/services/db/myWords';
import { addWordsToList, createCustomList, getCustomLists, getWordListIds } from '@/services/db/queries';
import { setWordsKnown } from '@/services/db/wordStates';
import { browseAllWords, searchWordsInGroup } from '@/services/db/words';
import type { CustomList, JlptFilter, Word, WordKnowledge } from '@/types/kanji';
import type { WordFilters, WordGroupFilter, WordKnownFilter } from '@/types/words';
import { wordType } from '@/utils/partOfSpeech';

import { speakJapanese } from '../../speech';
import { useDataStore } from '../dataStore';
import { navigate, useNavTarget } from '../nav';
import { keepPlace, placeOf } from '../trail';
import { Linker } from '../../ui/WordRuby';
import { LOOKUP_MIN, readLookups, type Lookups } from '../../overlay/lookups';
import { loadLookedUpWords, loadNextWords } from './nextWords';
import { actionTargets, clickRow, NO_SELECTION, nextSort, sortWords, type Selection, type Sort, type SortColumn } from './table';
import { WordPane } from './WordPane';
import { isFiltered, NO_FILTERS } from './filters';
import { splitLists } from './listStrip';
import { MoreLists } from './MoreLists';
import { PageHeader } from '../../ui/PageHeader';
import { Empty, Failed, FilteredEmpty, Loading } from '../../ui/States';

/** Words met are few enough to load at once; the dictionary is paged. */
const MET_LIMIT = 5000;
const PAGE = 300;
/** Rows drawn at once; more on request, so a long table stays quick. */
const SHOWN = 400;
const DRAG_TYPE = 'application/x-onigi-words';

type Scope = 'met' | 'next' | 'lookups' | 'dictionary';

const GROUPS: { value: WordGroupFilter; label: string }[] = [
  { value: 'all', label: 'Every kind' },
  { value: 'verb', label: 'Verbs' },
  { value: 'adjective', label: 'Adjectives' },
  { value: 'i-adjective', label: 'い-adjectives' },
  { value: 'na-adjective', label: 'な-adjectives' },
  { value: 'no-adjective', label: 'の-adjectives' },
  { value: 'adverb', label: 'Adverbs' },
  { value: 'suru-noun', label: 'Nouns + する' },
];
const STATES: { value: WordKnownFilter; label: string }[] = [
  { value: 'all', label: 'Any state' },
  { value: 'new', label: 'New' },
  { value: 'learning', label: 'Learning' },
  { value: 'known', label: 'Known' },
];
const COLUMNS: { column: SortColumn; label: string }[] = [
  { column: 'state', label: '' },
  { column: 'word', label: 'Word' },
  { column: 'reading', label: 'Reading' },
  { column: 'meaning', label: 'Meaning' },
  { column: 'jlpt', label: 'JLPT' },
  { column: 'usage', label: 'Used' },
];
const SCOPES: { value: Scope; label: string; title?: string }[] = [
  { value: 'met', label: "Words I've met" },
  { value: 'next', label: 'Next to learn', title: 'Most met in videos and songs' },
  { value: 'lookups', label: `Looked up ${LOOKUP_MIN}+`, title: `New words you opened ${LOOKUP_MIN}+ times` },
  { value: 'dictionary', label: 'Dictionary' },
];
const STATE_LABEL: Record<WordKnowledge, string> = { new: 'New', learning: 'Learning', known: 'Known' };

export interface Query {
  scope: Scope;
  text: string;
  group: WordGroupFilter;
  jlpt: JlptFilter;
  state: WordKnownFilter;
  /** A list, My words, or every word. */
  list: number | 'mine' | 'all';
}

/** "Next to learn" searched: by spelling, reading or meaning, in the ranked list itself. */
const matches = (word: Word, text: string) =>
  word.word.includes(text) || word.reading.includes(text) || word.meaning.toLowerCase().includes(text.toLowerCase());

async function loadWords(query: Query, pages: number): Promise<Word[]> {
  if (query.scope === 'next' || query.scope === 'lookups') {
    const text = query.text.trim();
    const next = await (query.scope === 'next' ? loadNextWords() : loadLookedUpWords());
    return text ? next.filter((word) => matches(word, text)) : next;
  }
  // "Met" is the learner's study: words learning or known, unless one state is picked.
  const known: WordKnownFilter = query.state === 'all' && query.scope === 'met' && query.list === 'all' ? 'met' : query.state;
  const filters: WordFilters = { group: query.group, jlpt: query.jlpt, kanji: 'all', list: query.list, known };
  const text = query.text.trim();
  if (text) return searchWordsInGroup(text, filters, PAGE * pages);
  return browseAllWords(filters, query.scope === 'met' ? MET_LIMIT : PAGE * pages, 0);
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * Words, designed for the PC (docs/pc-reader.md 4.9, 7.4): one searchable, sortable table of the words the learner
 * has met (or the whole dictionary), several selected with Shift / Ctrl-click, put into lists by dragging them onto
 * a list or with the bar and the right-click menu, and the chosen word open in a pane beside the table.
 */
export function WordsView() {
  const revision = useDataStore((s) => s.revision);
  const changed = useDataStore((s) => s.changed);
  // The table as this visit left it (trail.ts), so Back shows the same row.
  const [kept] = useState(() => placeOf('words'));
  const [query, setQuery] = useState<Query>(kept.query ?? { scope: 'met', text: '', group: 'all', jlpt: 'all', state: 'all', list: 'all' });
  const [typed, setTyped] = useState(kept.typed ?? '');
  const [pages, setPages] = useState(kept.pages ?? 1);
  const [words, setWords] = useState<Word[] | null>(null);
  const [lists, setLists] = useState<CustomList[]>([]);
  const [listIds, setListIds] = useState<Map<number, number[]>>(new Map());
  const [mineCount, setMineCount] = useState(0);
  const [lookups, setLookups] = useState<Lookups>({});
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>(kept.sort ?? { column: 'order', descending: false });
  const [selection, setSelection] = useState<Selection>(kept.selection ?? NO_SELECTION);
  const [open, setOpen] = useState<number | null>(kept.open ?? null);
  const [shown, setShown] = useState(kept.shown ?? SHOWN);
  const [menu, setMenu] = useState<{ x: number; y: number; ids: number[] } | null>(null);
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useNavTarget('words', (target) => {
    setOpen(target.wordId);
    keepPlace('words', { from: target.from });
  });
  useEffect(() => {
    keepPlace('words', { query, typed, pages, sort, selection, shown, open });
  }, [query, typed, pages, sort, selection, shown, open]);

  // Typing settles for a moment before searching.
  useEffect(() => {
    const timer = setTimeout(() => setQuery((q) => (q.text === typed ? q : { ...q, text: typed })), 200);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    let active = true;
    Promise.all([loadWords(query, pages), getCustomLists(), getWordListIds(), countMyWords(), readLookups()]).then(
      ([found, allLists, memberships, mine, looked]) => {
        if (!active) return;
        setLookups(looked);
        setWords(found);
        setLists(allLists);
        setListIds(memberships);
        setMineCount(mine);
        setError(null);
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      active = false;
    };
  }, [query, pages, revision, attempt]);

  const change = (next: Partial<Query>) => {
    setQuery((q) => ({ ...q, ...next }));
    setPages(1);
    setShown(SHOWN);
  };

  const rows = useMemo(() => (words ? sortWords(words, sort) : []), [words, sort]);
  const rowIds = useMemo(() => rows.map((w) => w.id), [rows]);
  const listName = useMemo(() => new Map(lists.map((l) => [l.id, l.name])), [lists]);

  const run = useCallback(
    (work: () => Promise<unknown>, done?: string) => {
      setMenu(null);
      work().then(
        () => {
          if (done) setNotice(done);
          changed();
        },
        (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
      );
    },
    [changed],
  );

  const markKnown = (ids: number[], known: boolean) =>
    run(() => setWordsKnown(ids, known), `${ids.length} ${ids.length === 1 ? 'word' : 'words'} marked ${known ? 'known' : 'not known'}.`);
  const addToMine = (ids: number[]) =>
    run(async () => setNotice(`${await addMyWords(ids)} added to My words.`));
  const addToList = (listId: number | 'new', ids: number[]) =>
    run(async () => {
      let id = listId;
      if (id === 'new') {
        const name = window.prompt('Name of the new list')?.trim();
        if (!name) return;
        id = await createCustomList(name);
      }
      const added = await addWordsToList(id, ids);
      setNotice(`${added} added to ${listName.get(id) ?? 'the new list'}.`);
    });

  // Keys: ↑ / ↓ move, Esc closes the pane. Ctrl+A is the system's select all.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.isComposing) return;
      // The right-click menu lies over the table: it takes Esc alone, and the rows under it stay still.
      if (menu) return void (event.key === 'Escape' && setMenu(null));
      if (event.key === 'Escape') {
        if (open !== null) setOpen(null);
        else setSelection(NO_SELECTION);
        return;
      }
      if (isTyping(event.target) || event.altKey) return;
      const ctrl = event.ctrlKey || event.metaKey;
      if (ctrl && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        setSelection({ ids: new Set(rowIds), anchor: rowIds[0] ?? null });
      } else if (!ctrl && !event.shiftKey && (event.key === 'ArrowDown' || event.key === 'ArrowUp') && rowIds.length > 0) {
        event.preventDefault();
        const from = open !== null ? rowIds.indexOf(open) : -1;
        const to = Math.min(rowIds.length - 1, Math.max(0, from + (event.key === 'ArrowDown' ? 1 : -1)));
        const id = rowIds[to];
        setSelection((s) => clickRow(s, rowIds, id));
        keepPlace('words', { from: undefined });
        setOpen(id);
        document.querySelector(`[data-row="${to}"]`)?.scrollIntoView({ block: 'nearest' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onRowClick = (event: MouseEvent, id: number) => {
    setSelection((s) => clickRow(s, rowIds, id, { shift: event.shiftKey, ctrl: event.ctrlKey || event.metaKey }));
    if (event.shiftKey || event.ctrlKey) return;
    keepPlace('words', { from: undefined });
    setOpen(id);
  };

  const onContextMenu = (event: MouseEvent, id: number) => {
    event.preventDefault();
    if (!selection.ids.has(id)) setSelection(clickRow(selection, rowIds, id));
    // Kept on screen: the menu is about 240 px wide and grows with the lists.
    const height = 200 + lists.length * 30;
    setMenu({
      x: Math.min(event.clientX, window.innerWidth - 250),
      y: Math.max(8, Math.min(event.clientY, window.innerHeight - height)),
      ids: actionTargets(selection, id),
    });
  };

  /** A list chip or row that takes the dragged words; -1 stands for My words. */
  const dropProps = (target: number | 'mine') => ({
    onDragOver: (e: DragEvent) => {
      if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
      e.preventDefault();
      setDropTarget(target === 'mine' ? -1 : target);
    },
    onDragLeave: () => setDropTarget(null),
    onDrop: (e: DragEvent) => dropOn(e, target),
  });

  const clearFilters = () => {
    setTyped('');
    change(NO_FILTERS);
  };

  const onDragStart = (event: DragEvent, id: number) => {
    const ids = actionTargets(selection, id);
    event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(ids));
    event.dataTransfer.effectAllowed = 'copy';
  };

  const dropOn = (event: DragEvent, target: number | 'mine') => {
    event.preventDefault();
    setDropTarget(null);
    try {
      const ids: unknown = JSON.parse(event.dataTransfer.getData(DRAG_TYPE) || '[]');
      if (!Array.isArray(ids) || !ids.every((id) => Number.isInteger(id))) return;
      if (target === 'mine') run(async () => setNotice(`${await addMyWords(ids as number[])} added to My words.`));
      else addToList(target, ids as number[]);
    } catch {
      // Not our drag: nothing to add.
    }
  };

  const selected = [...selection.ids];
  const { shown: onRow, more } = splitLists(lists, query.list);
  const ranked = query.scope === 'next' || query.scope === 'lookups';

  return (
    <div className={`words list-detail${open !== null ? ' with-pane' : ''}`}>
      <div className="words-main">
        <PageHeader
          title="Words"
          actions={
            ranked &&
            rows.length > 0 && (
              <button className="button outline" onClick={() => addToMine(rows.slice(0, 10).map((w) => w.id))}>
                Add the top {Math.min(10, rows.length)} to My words
              </button>
            )
          }
        >
          <div className="tabs" role="group" aria-label="Which words">
            {SCOPES.map((scope) => (
              <button
                key={scope.value}
                className={query.scope === scope.value ? 'on' : ''}
                aria-pressed={query.scope === scope.value}
                title={scope.title}
                onClick={() => change({ scope: scope.value })}
              >
                {scope.label}
              </button>
            ))}
          </div>
        </PageHeader>
        <div className="words-toolbar" role="group" aria-label="Search and filters">
          <input
            type="search"
            className="search"
            placeholder="Search words"
            aria-label="Search words"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <select value={query.group} aria-label="Kind" onChange={(e) => change({ group: e.target.value as WordGroupFilter })}>
            {GROUPS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
          <select
            value={String(query.jlpt)}
            aria-label="JLPT level"
            onChange={(e) => change({ jlpt: e.target.value === 'all' || e.target.value === 'none' ? e.target.value : (Number(e.target.value) as JlptFilter) })}
          >
            <option value="all">Any level</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                ≈ N{n}
              </option>
            ))}
            <option value="none">No estimate</option>
          </select>
          <select value={query.state} aria-label="State" onChange={(e) => change({ state: e.target.value as WordKnownFilter })}>
            {STATES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>

        <div className="list-strip" aria-label="Lists: click to filter, drop words to add them">
          <button className={`list-chip${query.list === 'all' ? ' on' : ''}`} onClick={() => change({ list: 'all' })}>
            All
          </button>
          <button
            className={`list-chip mine${query.list === 'mine' ? ' on' : ''}${dropTarget === -1 ? ' drop' : ''}`}
            title="Drop words here"
            onClick={() => change({ list: query.list === 'mine' ? 'all' : 'mine' })}
            {...dropProps('mine')}
          >
            My words <span className="muted">{mineCount}</span>
          </button>
          {onRow.map((list) => (
            <button
              key={list.id}
              className={`list-chip${query.list === list.id ? ' on' : ''}${dropTarget === list.id ? ' drop' : ''}`}
              title={list.name}
              onClick={() => change({ list: query.list === list.id ? 'all' : list.id })}
              {...dropProps(list.id)}
            >
              <span className="list-chip-name">{list.name}</span> <span className="muted">{list.wordCount}</span>
            </button>
          ))}
          {more.length > 0 && (
            <MoreLists lists={more} dragType={DRAG_TYPE} dropTarget={dropTarget} dropProps={dropProps} onPick={(id) => change({ list: id })} />
          )}
          <span className="muted list-hint">Drag words onto a list</span>
        </div>

        {selected.length > 0 && (
          <div className="bulk-bar">
            <strong>{selected.length} selected</strong>
            <button className="link" onClick={() => markKnown(selected, true)}>
              Mark known
            </button>
            <button className="link" onClick={() => markKnown(selected, false)}>
              Not known
            </button>
            <button className="link" onClick={() => addToMine(selected)}>
              Add to My words
            </button>
            <select value="" aria-label="Add the selected words to a list" onChange={(e) => e.target.value && addToList(e.target.value === 'new' ? 'new' : Number(e.target.value), selected)}>
              <option value="">Add to list…</option>
              {lists.map((list) => (
                <option key={list.id} value={list.id}>
                  {list.name}
                </option>
              ))}
              <option value="new">New list…</option>
            </select>
            <button className="link" onClick={() => setSelection(NO_SELECTION)}>
              Clear <kbd>Esc</kbd>
            </button>
          </div>
        )}
        {notice && (
          <p className="notice" role="status" onAnimationEnd={() => setNotice(null)}>
            {notice}
          </p>
        )}
        {error && words !== null && <p className="error">{error}</p>}

        {words === null ? (
          error ? (
            <Failed
              message={error}
              onRetry={() => {
                setError(null);
                setAttempt((n) => n + 1);
              }}
            />
          ) : (
            <Loading>Loading words…</Loading>
          )
        ) : rows.length === 0 ? (
          isFiltered(query) ? (
            <FilteredEmpty onClear={clearFilters}>No words match</FilteredEmpty>
          ) : (
            <Empty>
              {query.scope === 'met'
                ? 'No words met yet'
                : query.scope === 'next'
                  ? 'Nothing yet: watch a video or play a song'
                  : query.scope === 'lookups'
                    ? `Nothing looked up ${LOOKUP_MIN}+ times yet`
                    : 'No words match'}
            </Empty>
          )
        ) : (
          <>
            <table className="word-table">
              <colgroup>
                {COLUMNS.map(({ column }) => (
                  <col key={column} className={`col-${column}`} />
                ))}
                <col className="col-kind" />
                <col className="col-lists" />
              </colgroup>
              <thead>
                <tr>
                  {COLUMNS.map(({ column, label }) => (
                    <th key={column} className={`head-${column}`} aria-sort={sort.column === column ? (sort.descending ? 'descending' : 'ascending') : undefined}>
                      <button onClick={() => setSort(nextSort(sort, column))} title={column === 'state' ? 'State' : undefined}>
                        {label || '●'}
                        {sort.column === column ? (sort.descending ? ' ▾' : ' ▴') : ''}
                      </button>
                    </th>
                  ))}
                  <th className="cell-kind">Kind</th>
                  <th className="cell-lists">Lists</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shown).map((w, index) => {
                  const kind = wordType(w.senses, w.conjugation);
                  const inLists = (listIds.get(w.id) ?? []).map((id) => listName.get(id)).filter(Boolean).join(', ');
                  return (
                  <tr
                    key={w.id}
                    data-row={index}
                    className={`${selection.ids.has(w.id) ? 'selected' : ''}${open === w.id ? ' open' : ''}`}
                    draggable
                    onDragStart={(e) => onDragStart(e, w.id)}
                    onClick={(e) => onRowClick(e, w.id)}
                    onContextMenu={(e) => onContextMenu(e, w.id)}
                  >
                    <td>
                      <span className={`state-dot ${w.knowledge ?? 'new'}`} title={STATE_LABEL[w.knowledge ?? 'new']} />
                    </td>
                    <td lang="ja" className="cell-word">
                      {w.word}
                      <Linker conjugation={w.conjugation} />
                      {query.scope === 'lookups' && lookups[w.id] && <span className="muted"> ×{lookups[w.id].n}</span>}
                    </td>
                    <td lang="ja" className="cell-reading">
                      {w.reading}
                    </td>
                    <td className="cell-meaning">
                      {w.meaning}
                      {/* Kind and Lists when their columns have no room. */}
                      {(kind || inLists) && <span className="row-second muted">{[kind, inLists].filter(Boolean).join(' · ')}</span>}
                    </td>
                    <td>{w.vocabJlpt ? `N${w.vocabJlpt}` : ''}</td>
                    <td className="cell-number">{w.usage}</td>
                    <td className="muted cell-kind">{kind}</td>
                    <td className="muted cell-lists">{inLists}</td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
            <p className="muted table-foot">
              {rows.length} {rows.length === 1 ? 'word' : 'words'}
              {rows.length > shown && (
                <>
                  {' · '}
                  <button className="link" onClick={() => setShown((n) => n + SHOWN)}>
                    Show {Math.min(SHOWN, rows.length - shown)} more
                  </button>
                </>
              )}
              {query.scope === 'dictionary' && words.length >= PAGE * pages && (
                <>
                  {' · '}
                  <button className="link" onClick={() => setPages((p) => p + 1)}>
                    Load more from the dictionary
                  </button>
                </>
              )}
            </p>
          </>
        )}
      </div>

      {open !== null && <WordPane id={open} back="Words" onOpenWord={(wordId) => navigate({ section: 'words', wordId })} onClose={() => setOpen(null)} />}

      {menu && (
        <>
          <div className="menu-backdrop" onClick={() => setMenu(null)} onContextMenu={(e) => (e.preventDefault(), setMenu(null))} />
          <ul className="context-menu" role="menu" style={{ left: menu.x, top: menu.y }}>
            {menu.ids.length === 1 && (
              <li role="menuitem" onClick={() => (keepPlace('words', { from: undefined }), setOpen(menu.ids[0]), setMenu(null))}>
                Open
              </li>
            )}
            {menu.ids.length === 1 && (
              <li
                role="menuitem"
                onClick={() => {
                  const w = words?.find((x) => x.id === menu.ids[0]);
                  if (w) void speakJapanese(w.reading);
                  setMenu(null);
                }}
              >
                Hear it
              </li>
            )}
            <li role="menuitem" onClick={() => markKnown(menu.ids, true)}>
              Mark known
            </li>
            <li role="menuitem" onClick={() => markKnown(menu.ids, false)}>
              Mark not known
            </li>
            <li role="menuitem" onClick={() => addToMine(menu.ids)}>
              Add to My words
            </li>
            <li className="menu-label">Add to list</li>
            {lists.map((list) => (
              <li key={list.id} role="menuitem" className="indent" onClick={() => addToList(list.id, menu.ids)}>
                {list.name}
              </li>
            ))}
            <li role="menuitem" className="indent" onClick={() => addToList('new', menu.ids)}>
              New list…
            </li>
          </ul>
        </>
      )}
    </div>
  );
}
