import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from 'react';

import { addMyWords, countMyWords } from '@/services/db/myWords';
import { deleteSavedLine, getSavedLines, getSavedLineWords } from '@/services/db/savedLines';
import { addWordsToList, createCustomList, getCustomLists, getWordListIds } from '@/services/db/queries';
import { setWordsKnown } from '@/services/db/wordStates';
import { browseAllWords, searchWordsInGroup } from '@/services/db/words';
import type { CustomList, JlptFilter, Word, WordKnowledge } from '@/types/kanji';
import type { WordFilters, WordGroupFilter, WordKnownFilter } from '@/types/words';
import type { SavedLine } from '@/utils/savedLines';
import { wordType } from '@/utils/partOfSpeech';

import { speakJapanese } from '../../speech';
import { useDataStore } from '../dataStore';
import { useNavTarget } from '../nav';
import { LOOKUP_MIN, readLookups, type Lookups } from '../../overlay/lookups';
import { loadLookedUpWords, loadNextWords } from './nextWords';
import { actionTargets, clickRow, NO_SELECTION, nextSort, sortWords, type Selection, type Sort, type SortColumn } from './table';
import { SavedLineItem } from '../../ui/SavedLineItem';
import { SavedLineStudy } from './SavedLineStudy';
import { WordPane } from './WordPane';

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
  // Lines saved from videos (on the overlay's Save to…), shown in place of the table by their chip.
  const [savedLines, setSavedLines] = useState<{ lines: SavedLine[]; words: Map<number, Word> }>({ lines: [], words: new Map() });
  const [showLines, setShowLines] = useState(false);
  // The saved line studied beside the list; the newest when none is chosen (or the chosen one was deleted).
  const [lineKey, setLineKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>({ column: 'order', descending: false });
  const [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [open, setOpen] = useState<number | null>(null);
  const [shown, setShown] = useState(SHOWN);
  const [menu, setMenu] = useState<{ x: number; y: number; ids: number[] } | null>(null);
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);

  useNavTarget('words', (target) => setOpen(target.wordId));

  // Typing settles for a moment before searching.
  useEffect(() => {
    const timer = setTimeout(() => setQuery((q) => (q.text === typed ? q : { ...q, text: typed })), 200);
    return () => clearTimeout(timer);
  }, [typed]);

  useEffect(() => {
    let active = true;
    Promise.all([loadWords(query, pages), getCustomLists(), getWordListIds(), countMyWords(), getSavedLines(), getSavedLineWords(), readLookups()]).then(
      ([found, allLists, memberships, mine, lines, lineWords, looked]) => {
        if (!active) return;
        setLookups(looked);
        setSavedLines({ lines, words: lineWords });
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
  }, [query, pages, revision]);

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
  const chosenLine = savedLines.lines.find((l) => l.key === lineKey) ?? savedLines.lines[0] ?? null;

  return (
    <div className={`words${open !== null ? ' with-pane' : ''}`}>
      <div className="words-main">
        <header className="view-header">
          <h1>Words</h1>
        </header>
        <div className="words-toolbar">
          <input
            ref={search}
            type="search"
            className="search"
            placeholder="Search: kanji, kana, romaji or English  ( / )"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
          <div className="segmented" role="group" aria-label="Which words">
            <button className={query.scope === 'met' ? 'on' : ''} onClick={() => change({ scope: 'met' })}>
              Words I've met
            </button>
            <button
              className={query.scope === 'next' ? 'on' : ''}
              title="New words you met most often in your videos and songs"
              onClick={() => change({ scope: 'next' })}
            >
              Next to learn
            </button>
            <button
              className={query.scope === 'lookups' ? 'on' : ''}
              title={`New words whose popup you opened ${LOOKUP_MIN} or more times: worth saving`}
              onClick={() => change({ scope: 'lookups' })}
            >
              Looked up {LOOKUP_MIN}+
            </button>
            <button className={query.scope === 'dictionary' ? 'on' : ''} onClick={() => change({ scope: 'dictionary' })}>
              Dictionary
            </button>
          </div>
          {(query.scope === 'next' || query.scope === 'lookups') && rows.length > 0 && (
            <button className="button outline" onClick={() => addToMine(rows.slice(0, 10).map((w) => w.id))}>
              Add the top {Math.min(10, rows.length)} to My words
            </button>
          )}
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
            title="Your own flashcards: drop words here to add them"
            onClick={() => change({ list: query.list === 'mine' ? 'all' : 'mine' })}
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
              e.preventDefault();
              setDropTarget(-1);
            }}
            onDragLeave={() => setDropTarget(null)}
            onDrop={(e) => dropOn(e, 'mine')}
          >
            ★ My words <span className="muted">{mineCount}</span>
          </button>
          {lists.map((list) => (
            <button
              key={list.id}
              className={`list-chip${query.list === list.id ? ' on' : ''}${dropTarget === list.id ? ' drop' : ''}`}
              onClick={() => change({ list: query.list === list.id ? 'all' : list.id })}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
                e.preventDefault();
                setDropTarget(list.id);
              }}
              onDragLeave={() => setDropTarget(null)}
              onDrop={(e) => dropOn(e, list.id)}
            >
              {list.name} <span className="muted">{list.wordCount}</span>
            </button>
          ))}
          {savedLines.lines.length > 0 && (
            <button
              className={`list-chip saved${showLines ? ' on' : ''}`}
              title="Lines you kept with a word on a video"
              onClick={() => setShowLines((v) => !v)}
            >
              ▶ Saved lines <span className="muted">{savedLines.lines.length}</span>
            </button>
          )}
          <span className="muted list-hint">Drag words onto a list to add them.</span>
        </div>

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
              ★ Add to My words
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
        {error && <p className="error">{error}</p>}

        {showLines ? (
          <div className="saved-lines">
            <div className="saved-lines-list">
              <p className="muted">Newest first. Each word&apos;s flashcard shows its line on the back, here and on the phone.</p>
              {savedLines.lines.map((line) => {
                const word = line.wordId === null ? undefined : savedLines.words.get(line.wordId);
                return (
                  <SavedLineItem
                    key={line.key}
                    line={line}
                    word={word?.word ?? null}
                    onOpenWord={word ? () => setOpen(word.id) : undefined}
                    onDelete={() => void deleteSavedLine(line.key).then(changed)}
                    selected={line.key === chosenLine?.key}
                    onSelect={() => (setLineKey(line.key), setOpen(null))}
                  />
                );
              })}
            </div>
            {chosenLine && open === null && <SavedLineStudy line={chosenLine} onOpenWord={setOpen} />}
          </div>
        ) : words === null ? (
          <p className="muted">Loading words…</p>
        ) : rows.length === 0 ? (
          <p className="muted">
            {query.scope === 'met' && !query.text
              ? 'No words met yet: words with a flashcard, in My words or in a list show here. Search the dictionary to add some.'
              : query.scope === 'next' && !query.text
                ? 'Nothing yet: watch a video or play a song with the overlay, and its new words come here, the most frequent first.'
                : query.scope === 'lookups' && !query.text
                  ? `Nothing yet: a new word whose popup you open ${LOOKUP_MIN} times comes here, the most looked up first.`
                  : 'No words match.'}
          </p>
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
                    <th key={column} aria-sort={sort.column === column ? (sort.descending ? 'descending' : 'ascending') : undefined}>
                      <button onClick={() => setSort(nextSort(sort, column))} title={column === 'state' ? 'State' : undefined}>
                        {label || '●'}
                        {sort.column === column ? (sort.descending ? ' ▾' : ' ▴') : ''}
                      </button>
                    </th>
                  ))}
                  <th>Kind</th>
                  <th>Lists</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shown).map((w, index) => (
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
                      {w.conjugation === 'adj-na' && <span className="na">な</span>}
                      {query.scope === 'lookups' && lookups[w.id] && <span className="muted"> ×{lookups[w.id].n}</span>}
                    </td>
                    <td lang="ja">{w.reading}</td>
                    <td className="cell-meaning">{w.meaning}</td>
                    <td>{w.jlpt ? `N${w.jlpt}` : ''}</td>
                    <td className="cell-number">{w.usage}</td>
                    <td className="muted">{wordType(w.senses)}</td>
                    <td className="muted">{(listIds.get(w.id) ?? []).map((id) => listName.get(id)).filter(Boolean).join(', ')}</td>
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
      </div>

      {open !== null && <WordPane id={open} onOpenWord={setOpen} onClose={() => setOpen(null)} />}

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
              ★ Add to My words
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
