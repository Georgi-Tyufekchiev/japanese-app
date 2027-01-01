import { useEffect, useRef, useState } from 'react';

import { addCoreLists, addCourseLists, CORE_CHUNK, type CourseListsResult } from '@/services/db/coursePresets';
import { getCourseLessons } from '@/services/db/lesson';
import { addListToMyWords } from '@/services/db/myWords';
import {
  addKanjiFromText,
  createCustomList,
  deleteCustomList,
  getCustomLists,
  getKanjiInList,
  getWordsInList,
  renameCustomList,
  setKanjiInList,
  setWordInList,
} from '@/services/db/queries';
import { importWords, matchImportRows, type ImportMatch } from '@/services/db/wordImport';
import type { CustomList, KanjiSummary, Word, WordKnowledge } from '@/types/kanji';
import { COURSE_PRESETS } from '@/utils/coursePresets';
import { listNameFromFile, parseWordExport } from '@/utils/wordImport';

import { InfoButton } from '../../ui/InfoButton';
import { Linker } from '../../ui/WordRuby';
import { useDataStore } from '../dataStore';
import { KanjiTiles } from '../kanji/KanjiPane';
import { navigate, useNavTarget } from '../nav';
import { PageHeader } from '../../ui/PageHeader';
import { byName } from './order';

/** A word file this size or larger is not a Shirabe Jisho export (pc-reader.md 10.2). */
const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

type Panel = { kind: 'list'; id: number } | { kind: 'import' } | { kind: 'courses' } | null;

/** The list that was open last, kept while Study stays open so coming back lands where the learner was (nothing is stored). */
let lastOpened: number | null = null;

const STATE_LABEL: Record<WordKnowledge, string> = { new: 'New', learning: 'Learning', known: 'Known' };

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Lists (docs/pc-reader.md 4.9): the learner's lists of kanji and words (the UI says "list", never "tag"), each
 * opened beside them with its contents; new lists, a Shirabe Jisho word file, and the course lists. Words also
 * reach lists from the Words table (drag onto a list chip), and kanji from the kanji pane.
 */
export function ListsView() {
  const revision = useDataStore((s) => s.revision);
  const changed = useDataStore((s) => s.changed);
  const [lists, setLists] = useState<CustomList[] | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [error, setError] = useState<string | null>(null);

  useNavTarget('lists', (target) => setPanel({ kind: 'list', id: target.listId }));

  // A list is open straight away (docs/pc-redesign.md 6, F1): the one open last, else the first; with no list at all, the
  // course lists, which is where a first list comes from. Import and the courses stay one click away.
  useEffect(() => {
    if (lists === null || panel !== null) return;
    const pick = lists.find((l) => l.id === lastOpened) ?? lists[0];
    setPanel(pick ? { kind: 'list', id: pick.id } : { kind: 'courses' });
  }, [lists, panel]);
  useEffect(() => {
    if (panel?.kind === 'list') lastOpened = panel.id;
  }, [panel]);

  useEffect(() => {
    let active = true;
    getCustomLists().then(
      (found) => active && setLists(byName(found)),
      (e: unknown) => active && setError(message(e)),
    );
    return () => {
      active = false;
    };
  }, [revision]);

  const newList = () => {
    const name = window.prompt('Name of the new list')?.trim();
    if (!name) return;
    createCustomList(name).then((id) => {
      setPanel({ kind: 'list', id });
      changed();
    }, (e: unknown) => setError(message(e)));
  };

  // The one filled button only while there is nothing here yet.
  const none = lists !== null && lists.length === 0;

  return (
    <div className="lists">
      <PageHeader
        title="Lists"
        aside={
          <div className="lists-tools">
            <button className={`button${none ? '' : ' outline'}`} onClick={newList}>
              New list
            </button>
            <button className={`button quiet${panel?.kind === 'import' ? ' on' : ''}`} aria-pressed={panel?.kind === 'import'} onClick={() => setPanel({ kind: 'import' })}>
              Import a word file
            </button>
            <button className={`button quiet${panel?.kind === 'courses' ? ' on' : ''}`} aria-pressed={panel?.kind === 'courses'} onClick={() => setPanel({ kind: 'courses' })}>
              Add course lists
            </button>
          </div>
        }
      />
      {error && <p className="error">{error}</p>}
      <nav className="lists-side" aria-label="Lists">
        {lists === null ? (
          <p className="muted">Loading…</p>
        ) : lists.length === 0 ? (
          <p className="empty">No lists yet</p>
        ) : (
          <div className="lists-index" role="list">
            <p className="lists-index-head" aria-hidden="true">
              <span>List</span>
              <span>Kanji</span>
              <span>Words</span>
            </p>
            {lists.map((list) => (
              <div key={list.id} role="listitem">
                <button
                  className={panel?.kind === 'list' && panel.id === list.id ? 'on' : ''}
                  aria-current={panel?.kind === 'list' && panel.id === list.id}
                  title={list.name}
                  onClick={() => setPanel({ kind: 'list', id: list.id })}
                >
                  <span className="lists-index-name">{list.name}</span>
                  <span className="lists-index-count" aria-label={list.kanjiCount ? `${list.kanjiCount} kanji` : undefined}>
                    {list.kanjiCount || ''}
                  </span>
                  <span className="lists-index-count" aria-label={list.wordCount ? `${list.wordCount} words` : undefined}>
                    {list.wordCount || ''}
                  </span>
                </button>
              </div>
            ))}
          </div>
        )}
      </nav>
      <section className="lists-main">
        {panel?.kind === 'list' && (
          <ListPanel
            key={panel.id}
            listId={panel.id}
            onDeleted={() => {
              lastOpened = null;
              setLists((all) => all && all.filter((l) => l.id !== panel.id));
              setPanel(null);
            }}
          />
        )}
        {panel?.kind === 'import' && <ImportPanel onDone={(id) => setPanel(id ? { kind: 'list', id } : null)} />}
        {panel?.kind === 'courses' && <CoursesPanel />}
        {panel === null && <p className="muted">Loading…</p>}
      </section>
    </div>
  );
}

function ListPanel({ listId, onDeleted }: { listId: number; onDeleted: () => void }) {
  const revision = useDataStore((s) => s.revision);
  const changed = useDataStore((s) => s.changed);
  const [data, setData] = useState<{ list: CustomList; kanji: KanjiSummary[]; words: Word[] } | null>(null);
  const [pasted, setPasted] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getCustomLists(), getKanjiInList(listId), getWordsInList(listId)]).then(
      ([lists, kanji, words]) => {
        const list = lists.find((l) => l.id === listId);
        if (active && list) setData({ list, kanji, words });
      },
      (e: unknown) => active && setError(message(e)),
    );
    return () => {
      active = false;
    };
  }, [listId, revision]);

  const act = (work: () => Promise<unknown>, done?: (value: unknown) => string) =>
    work().then(
      (value) => {
        if (done) setNote(done(value));
        changed();
      },
      (e: unknown) => setError(message(e)),
    );

  if (!data) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  const { list, kanji, words } = data;

  const empty = kanji.length === 0 && words.length === 0;
  const paste = (
    <div className="paste-kanji">
      <textarea lang="ja" rows={2} value={pasted} aria-label="Paste text to add its kanji" placeholder="Paste text: its kanji are added" onChange={(e) => setPasted(e.target.value)} />
      <button
        className="button outline"
        disabled={!pasted.trim()}
        onClick={() =>
          void act(
            () => addKanjiFromText(list.id, pasted),
            (r) => {
              const result = r as Awaited<ReturnType<typeof addKanjiFromText>>;
              setPasted('');
              return `${result.added} kanji added${result.alreadyInList ? `, ${result.alreadyInList} already there` : ''}${result.unknown.length ? `; not in the dictionary: ${result.unknown.join(' ')}` : ''}.`;
            },
          )
        }
      >
        Add kanji
      </button>
    </div>
  );

  return (
    <div className="view list-panel">
      <header className="list-header">
        <h2>{list.name}</h2>
        <button
          className="button quiet small"
          onClick={() => {
            const name = window.prompt('New name', list.name)?.trim();
            if (name && name !== list.name) void act(() => renameCustomList(list.id, name));
          }}
        >
          Rename
        </button>
        <button
          className="button quiet small"
          onClick={() => {
            if (window.confirm(`Delete the list “${list.name}”? Its kanji and words stay in your study.`))
              void act(() => deleteCustomList(list.id)).then(onDeleted);
          }}
        >
          Delete
        </button>
      </header>
      {note && <p className="notice" role="status" onAnimationEnd={() => setNote(null)}>{note}</p>}
      {error && <p className="error">{error}</p>}

      {empty ? (
        <p className="empty">Nothing in this list yet: drag words from Words</p>
      ) : (
        <>
          <section className="list-section">
            <header className="list-header">
              <h3 className="section-title">Words · {words.length}</h3>
              {words.length > 0 && (
                <button className="button quiet small" onClick={() => void act(() => addListToMyWords(list.id), (n) => `${String(n)} added to My words.`)}>
                  Add all to My words
                </button>
              )}
            </header>
            {words.length > 0 ? (
              <table className="word-table list-words">
                <colgroup>
                  <col className="col-state" />
                  <col className="col-word" />
                  <col className="col-reading" />
                  <col />
                  <col className="col-remove" />
                </colgroup>
                <tbody>
                  {words.map((w) => (
                    <tr key={w.id}>
                      <td>
                        <span className={`state-dot ${w.knowledge ?? 'new'}`} role="img" aria-label={STATE_LABEL[w.knowledge ?? 'new']} title={STATE_LABEL[w.knowledge ?? 'new']} />
                      </td>
                      <td lang="ja" className="cell-word" title={w.word}>
                        <button className="word-link" onClick={() => navigate({ section: 'words', wordId: w.id })}>
                          {w.word}
                          <Linker conjugation={w.conjugation} />
                        </button>
                      </td>
                      <td lang="ja" title={w.reading}>
                        {w.reading}
                      </td>
                      <td className="cell-meaning" title={w.meaning}>
                        {w.meaning}
                      </td>
                      <td>
                        <button className="remove" aria-label={`Remove ${w.word} from the list`} title="Remove from the list" onClick={() => void act(() => setWordInList(list.id, w.id, false))}>
                          ×
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="empty">No words yet: drag them from Words</p>
            )}
          </section>

          <section className="list-section">
            <h3 className="section-title">Kanji · {kanji.length}</h3>
            {kanji.length > 0 ? (
              <>
                <KanjiTiles kanji={kanji} onOpen={(literal) => navigate({ section: 'kanji', literal })} />
                <details>
                  <summary className="muted">Remove kanji</summary>
                  <div className="remove-chips">
                    {kanji.map((k) => (
                      <button key={k.id} className="list-chip" lang="ja" aria-label={`Remove ${k.literal} from the list`} onClick={() => void act(() => setKanjiInList(list.id, k.id, false))}>
                        {k.literal} <span aria-hidden="true">×</span>
                      </button>
                    ))}
                  </div>
                </details>
              </>
            ) : (
              <p className="empty">No kanji yet</p>
            )}
          </section>
        </>
      )}
      {paste}
    </div>
  );
}

/**
 * A Shirabe Jisho export (TSV or CSV) into lists, as KanjiApp's import: each row matched through every spelling
 * and reading (`matchImportRows`), the ones found under another spelling and the ones not found listed first.
 */
function ImportPanel({ onDone }: { onDone: (listId: number | null) => void }) {
  const changed = useDataStore((s) => s.changed);
  const picker = useRef<HTMLInputElement>(null);
  const [matches, setMatches] = useState<ImportMatch[] | null>(null);
  const [name, setName] = useState('');
  const [split, setSplit] = useState(true);
  const [myWords, setMyWords] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const read = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      if (file.size >= MAX_IMPORT_BYTES) throw new Error('This file is too large to be a word export.');
      const rows = parseWordExport(await file.text());
      if (rows.length === 0) throw new Error('No words found in this file.');
      setMatches(await matchImportRows(rows));
      setName(listNameFromFile(file.name));
    } catch (e) {
      setError(message(e));
    }
  };

  const run = async () => {
    if (!matches || busy) return;
    setBusy(true);
    try {
      const items = matches.flatMap((m) => (m.word ? [{ wordId: m.word.id, kind: m.kind }] : []));
      const result = await importWords(name, items, { myWords, split });
      changed();
      onDone(result.lists[0]?.listId ?? null);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };

  const found = matches?.filter((m) => m.word) ?? [];
  const checks = matches?.filter((m) => m.word && m.check) ?? [];
  const missing = matches?.filter((m) => !m.word) ?? [];

  return (
    <div className="view">
      <div className="settings-heading">
        <h2>Import a word file</h2>
        <InfoButton label="the word file">
          A Shirabe Jisho export, TSV or CSV: spelling, readings, meanings. An optional fourth column names the kind.
        </InfoButton>
      </div>
      <input ref={picker} type="file" accept=".tsv,.csv,.txt,text/plain,text/csv" hidden onChange={(e) => void read(e.target.files?.[0])} />
      <div>
        <button className="button outline" onClick={() => picker.current?.click()}>
          Choose a file…
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {matches && (
        <section className="import-summary">
          <p>
            <strong>{found.length}</strong> of {matches.length} words found in the dictionary.
          </p>
          {checks.length > 0 && (
            <details>
              <summary>{checks.length} found under another spelling</summary>
              <ul>
                {checks.map((m) => (
                  <li key={m.row.line} lang="ja">
                    {m.row.spelling || m.row.readings.join('、')} → {m.word?.word} ({m.word?.reading})
                  </li>
                ))}
              </ul>
            </details>
          )}
          {missing.length > 0 && (
            <details open>
              <summary className="error">{missing.length} not found, left out</summary>
              <ul>
                {missing.map((m) => (
                  <li key={m.row.line} lang="ja">
                    line {m.row.line}: {m.row.spelling || m.row.readings.join('、')} · {m.row.meaning}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <label className="field">
            List name <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} /> Separate lists by kind
          </label>
          <label className="check">
            <input type="checkbox" checked={myWords} onChange={(e) => setMyWords(e.target.checked)} /> Also add to My words
          </label>
          <div>
            <button className="button" disabled={busy || !name.trim() || found.length === 0} onClick={() => void run()}>
              Import {found.length} {found.length === 1 ? 'word' : 'words'}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

/** The course lists (Minna no Nihongo up to a lesson) and the core vocabulary, as on the phone. Safe to run again. */
function CoursesPanel() {
  const changed = useDataStore((s) => s.changed);
  const [preset, setPreset] = useState(COURSE_PRESETS[0]?.id ?? '');
  const [lesson, setLesson] = useState(1);
  const [core, setCore] = useState(CORE_CHUNK);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chosen = COURSE_PRESETS.find((p) => p.id === preset);
  // The lessons whose page has words (the preset's or the learner's notes'); each gets its own list.
  const [lessons, setLessons] = useState<number[]>([]);
  useEffect(() => {
    if (!chosen) return;
    let active = true;
    getCourseLessons(chosen).then(
      (found) => {
        if (!active) return;
        setLessons(found);
        setLesson((l) => (found.includes(l) ? l : (found[found.length - 1] ?? 1)));
      },
      (e: unknown) => setError(message(e)),
    );
    return () => {
      active = false;
    };
  }, [chosen]);

  const report = (r: CourseListsResult) =>
    setResult(
      `${r.lists} ${r.lists === 1 ? 'list' : 'lists'} made or topped up, ${r.words} ${r.words === 1 ? 'word' : 'words'} added${r.missing.length ? `; not in the dictionary: ${r.missing.join('、')}` : ''}.`,
    );
  const run = (work: () => Promise<CourseListsResult>) => {
    setError(null);
    work().then(
      (r) => {
        report(r);
        changed();
      },
      (e: unknown) => setError(message(e)),
    );
  };

  return (
    <div className="view">
      <h2>Add course lists</h2>
      {chosen && (
        <section className="course">
          <h3 className="section-title">Course</h3>
          <p>A list per lesson, with your notes’ words, up to your lesson.</p>
          <div className="words-toolbar">
            <select value={preset} aria-label="Course" onChange={(e) => setPreset(e.target.value)}>
              {COURSE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <select value={lesson} aria-label="Up to lesson" onChange={(e) => setLesson(Number(e.target.value))}>
              {lessons.map((l) => (
                <option key={l} value={l}>
                  up to lesson {l}
                </option>
              ))}
            </select>
            <button className="button outline" onClick={() => run(() => addCourseLists(chosen, lesson))}>
              Add
            </button>
          </div>
        </section>
      )}
      <section className="course">
        <h3 className="section-title">Core vocabulary</h3>
        <p>The most used words, in lists of {CORE_CHUNK}.</p>
        <div className="words-toolbar">
          <select value={core} aria-label="How many words" onChange={(e) => setCore(Number(e.target.value))}>
            {[1, 2, 3].map((n) => (
              <option key={n} value={n * CORE_CHUNK}>
                the first {n * CORE_CHUNK}
              </option>
            ))}
          </select>
          <button className="button outline" onClick={() => run(() => addCoreLists(core))}>
            Add
          </button>
        </div>
      </section>
      {result && <p className="sage-text">{result}</p>}
      {error && <p className="error">{error}</p>}
    </div>
  );
}
