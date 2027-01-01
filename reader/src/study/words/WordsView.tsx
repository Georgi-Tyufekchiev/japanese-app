import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from 'react';

import { addMyWords, countMyWords } from '@/services/db/myWords';
import { addWordsToList, createCustomList, getCustomLists, getWordListIds } from '@/services/db/queries';
import { setWordsKnown } from '@/services/db/wordStates';
import { browseAllWords, searchWordsInGroup } from '@/services/db/words';
import type { CustomList, JlptFilter, Word, WordKnowledge } from '@/types/kanji';
import type { WordFilters, WordGroupFilter, WordKnownFilter } from '@/types/words';
import { wordType } from '@/utils/partOfSpeech';

import { speakJapanese } from '../../speech';
import { useDataStore } from '../dataStore';
import { useNavTarget } from '../nav';
import { Linker } from '../../ui/WordRuby';
import { TextTabs } from '../../ui/TextTabs';
import { byName } from '../lists/order';
import { ListStrip } from './ListStrip';
import { usePaneReturn } from './paneReturn';
import { LOOKUP_MIN, readLookups, type Lookups } from '../../overlay/lookups';
import { loadLookedUpWords, loadNextWords } from './nextWords';
import { actionTargets, clickRow, NO_SELECTION, nextSort, sortWords, type Selection, type Sort, type SortColumn } from './table';
import { WordPane } from './WordPane';
import { PageHeader } from '../../ui/PageHeader';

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
const SCOPES: { id: Scope; label: string; title?: string }[] = [
  { id: 'met', label: "Words I've met" },
  { id: 'next', label: 'Next to learn', title: 'Most met in videos and songs' },
  { id: 'lookups', label: `Looked up ${LOOKUP_MIN}+`, title: `New words you opened ${LOOKUP_MIN}+ times` },
  { id: 'dictionary', label: 'Dictionary' },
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
const STATE_LABEL: Record<WordKnowledge, string> = { new: 'New', learning: 'Learning', known: 'Known' };

interface Query {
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
  const [query, setQuery] = useState<Query>({ scope: 'met', text: '', group: 'all', jlpt: 'all', state: 'all', list: 'all' });
  const [typed, setTyped] = useState('');
  const [pages, setPages] = useState(1);
  const [words, setWords] = useState<Word[] | null>(null);
  const [lists, setLists] = useState<CustomList[]>([]);
  const [listIds, setListIds] = useState<Map<number, number[]>>(new Map());
  const [mineCount, setMineCount] = useState(0);
  const [lookups, setLookups] = useState<Lookups>({});
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>({ column: 'order', descending: false });
  const [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [open, setOpen] = useState<number | null>(null);
  const [shown, setShown] = useState(SHOWN);
  const [menu, setMenu] = useState<{ x: number; y: number; ids: number[] } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const root = usePaneReturn(open === null ? null : String(open), (id) => `[data-id="${id}"]`);

  useNavTarget('words', (target) => setOpen(target.wordId));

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
        setLists(byName(allLists));
        setListIds(memberships);
        setMineCount(mine);
        setError(null);
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      active = false;
    };
  }, [query, pages, revision]);

  const change = (next: Partial<Query>) => {
    setQuery((q) => ({ ...q, ...next }));
    setPages(1);
    setShown(SHOWN);
  };

  const rows = useMemo(() => (words ? sortWords(words, sort) : []), [words, sort]);
  const rowIds = useMemo(() => rows.map((w) => w.id), [rows]);
  const listName = useMemo(() => new Map(lists.map((l) => [l.id, l.name])), [lists]);

  const namesOf = (id: number) => (listIds.get(id) ?? []).map((list) => listName.get(list)).filter(Boolean).join(', ');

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

  // Keys: ↑ / ↓ move (Shift extends), Ctrl+A selects all, K marks known, Esc closes the pane, / searches.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenu(null);
        if (open !== null) setOpen(null);
        else setSelection(NO_SELECTION);
        return;
      }
      if (isTyping(event.target) || event.altKey) return;
      if (event.key === '/') {
        event.preventDefault();
        search.current?.focus();
      } else if (event.ctrlKey && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        setSelection({ ids: new Set(rowIds), anchor: rowIds[0] ?? null });
      } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && rowIds.length > 0) {
        event.preventDefault();
        const from = open !== null ? rowIds.indexOf(open) : -1;
        const to = Math.min(rowIds.length - 1, Math.max(0, from + (event.key === 'ArrowDown' ? 1 : -1)));
        const id = rowIds[to];
        setSelection((s) => (event.shiftKey ? clickRow(s, rowIds, id, { shift: true }) : clickRow(s, rowIds, id)));
        setOpen(id);
        document.querySelector(`[data-row="${to}"]`)?.scrollIntoView({ block: 'nearest' });
      } else if (event.key.toLowerCase() === 'k' && !event.ctrlKey) {
        const targets = selection.ids.size > 0 ? [...selection.ids] : open !== null ? [open] : [];
        if (targets.length === 0) return;
        const allKnown = targets.every((id) => words?.find((w) => w.id === id)?.knowledge === 'known');
        markKnown(targets, !allKnown);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const onRowClick = (event: MouseEvent, id: number) => {
    setSelection((s) => clickRow(s, rowIds, id, { shift: event.shiftKey, ctrl: event.ctrlKey || event.metaKey }));
    if (!event.shiftKey && !event.ctrlKey) setOpen(id);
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

  const onDragStart = (event: DragEvent, id: number) => {
    const ids = actionTargets(selection, id);
    event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(ids));
    event.dataTransfer.effectAllowed = 'copy';
  };

  const dropOn = (event: DragEvent, target: number | 'mine') => {
    event.preventDefault();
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
  // With the pane open, Kind and Lists are in it: the table keeps its room for the meaning.
  const wide = open === null;

  return (
    <div ref={root} className={`words browse${open !== null ? ' with-pane' : ''}`}>
      <div className="words-main">
        <PageHeader title="Words">
          <TextTabs tabs={SCOPES} value={query.scope} onChange={(scope) => change({ scope })} label="Which words" />
        </PageHeader>
        <div className="words-toolbar">
          <div className="search-field">
            <input
              ref={search}
              type="search"
              className="search"
              placeholder="Search words"
              aria-label="Search words"
              aria-keyshortcuts="/"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
            <kbd aria-hidden="true">/</kbd>
          </div>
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

        <div className="lists-row">
          <ListStrip lists={lists} value={query.list} mineCount={mineCount} dragType={DRAG_TYPE} onPick={(list) => change({ list })} onDrop={dropOn} />
          {(query.scope === 'next' || query.scope === 'lookups') && rows.length > 0 && (
            <button className="button outline small" onClick={() => addToMine(rows.slice(0, 10).map((w) => w.id))}>
              Add the top {Math.min(10, rows.length)} to My words
            </button>
          )}
        </div>
        {error && <p className="error">{error}</p>}

        {words === null ? (
          <p className="muted">Loading words…</p>
        ) : rows.length === 0 ? (
          <p className="empty">
            {query.scope === 'met' && !query.text
              ? 'No words met yet'
              : query.scope === 'next' && !query.text
                ? 'Nothing yet: watch a video or play a song'
                : query.scope === 'lookups' && !query.text
                  ? `Nothing looked up ${LOOKUP_MIN}+ times yet`
                  : 'No words match'}
          </p>
        ) : (
          <>
            <table className="word-table browse-table">
              <colgroup>
                {COLUMNS.map(({ column }) => (
                  <col key={column} className={`col-${column}`} />
                ))}
                {wide && <col className="col-kind" />}
                {wide && <col className="col-lists" />}
              </colgroup>
              <thead>
                <tr>
                  {COLUMNS.map(({ column, label }) => (
                    <th key={column} aria-sort={sort.column === column ? (sort.descending ? 'descending' : 'ascending') : undefined}>
                      <button
                        onClick={() => setSort(nextSort(sort, column))}
                        title={column === 'state' ? 'State' : undefined}
                        aria-label={column === 'state' ? 'State' : undefined}
                      >
                        {label || '●'}
                        {sort.column === column ? (sort.descending ? ' ▾' : ' ▴') : ''}
                      </button>
                    </th>
                  ))}
                  {wide && <th className="th-plain">Kind</th>}
                  {wide && <th className="th-plain">Lists</th>}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shown).map((w, index) => (
                  <tr
                    key={w.id}
                    data-row={index}
                    data-id={w.id}
                    tabIndex={-1}
                    aria-selected={selection.ids.has(w.id) || open === w.id}
                    className={`${selection.ids.has(w.id) ? 'selected' : ''}${open === w.id ? ' open' : ''}`}
                    draggable
                    onDragStart={(e) => onDragStart(e, w.id)}
                    onClick={(e) => onRowClick(e, w.id)}
                    onContextMenu={(e) => onContextMenu(e, w.id)}
                  >
                    <td>
                      <span className={`state-dot ${w.knowledge ?? 'new'}`} role="img" aria-label={STATE_LABEL[w.knowledge ?? 'new']} title={STATE_LABEL[w.knowledge ?? 'new']} />
                    </td>
                    <td lang="ja" className="cell-word" title={w.word}>
                      {w.word}
                      <Linker conjugation={w.conjugation} />
                      {query.scope === 'lookups' && lookups[w.id] && <span className="muted"> ×{lookups[w.id].n}</span>}
                    </td>
                    <td lang="ja" title={w.reading}>
                      {w.reading}
                    </td>
                    <td className="cell-meaning" title={w.meaning}>
                      {w.meaning}
                    </td>
                    <td>{w.vocabJlpt ? `N${w.vocabJlpt}` : ''}</td>
                    <td className="cell-number">{w.usage}</td>
                    {wide && <td className="muted">{wordType(w.senses, w.conjugation)}</td>}
                    {wide && <td className="muted" title={namesOf(w.id)}>{namesOf(w.id)}</td>}
                  </tr>
                ))}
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

        {/* Floating over the table's foot, so selecting a row moves nothing and the lists stay there to drop on. */}
        {(selected.length > 0 || notice) && (
          <div className="words-dock">
            {notice && (
              <p className="notice" role="status" onAnimationEnd={() => setNotice(null)}>
                {notice}
              </p>
            )}
            {selected.length > 0 && (
              <div className="bulk-bar">
                <strong>{selected.length} selected</strong>
                <button className="link" onClick={() => markKnown(selected, true)}>
                  Mark known <kbd>K</kbd>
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
          </div>
        )}
      </div>

      {open !== null && <WordPane id={open} back="Words" onOpenWord={setOpen} onClose={() => setOpen(null)} />}

      {menu && (
        <>
          <div className="menu-backdrop" onClick={() => setMenu(null)} onContextMenu={(e) => (e.preventDefault(), setMenu(null))} />
          <ul className="context-menu" role="menu" style={{ left: menu.x, top: menu.y }}>
            {menu.ids.length === 1 && (
              <li role="menuitem" onClick={() => (setOpen(menu.ids[0]), setMenu(null))}>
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
