import { useMemo, useState } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';

import { NEW_WORDS_SHOWN, newWordsOf } from './panelState';
import { SavePicker } from './SavePicker';
import { setKnown, setKnownMany } from './track';

/**
 * The words of a video or a song not known yet, most frequent first: ✓ marks one known, "Select several…" many at once
 * (marked known, with Undo, or saved to a list); a click on a word goes to its first line.
 */
export function NewWords({
  of,
  lines,
  knowledge,
  onJump,
  saveAll = false,
}: {
  of: 'video' | 'song';
  lines: readonly (SentenceBreakdown | null)[];
  knowledge: Readonly<Record<number, WordKnowledge>>;
  onJump: (line: number) => void;
  /** One press to save every new word (a song's are few). */
  saveAll?: boolean;
}) {
  const [allWords, setAllWords] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  /** "Save to…" open: for the selected words, or for all of them. */
  const [picking, setPicking] = useState<'selected' | 'all' | null>(null);
  const [marked, setMarked] = useState<number[] | null>(null);
  const newWords = useMemo(() => newWordsOf(lines, knowledge), [lines, knowledge]);

  // Words marked known leave the list, and the selection with them.
  const listed = new Set(newWords.map((w) => w.word.id));
  const chosen = [...selected].filter((id) => listed.has(id));
  const toggle = (id: number) =>
    setSelected((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
    setPicking(null);
  };
  const markKnown = () => {
    const ids = chosen;
    setSelected(new Set());
    setPicking(null);
    void setKnownMany(ids, true).then(() => setMarked(ids));
  };
  const undoMarked = () => {
    if (marked) void setKnownMany(marked, false);
    setMarked(null);
  };
  const pickingIds = picking === 'all' ? newWords.map((w) => w.word.id) : picking === 'selected' ? chosen : [];

  if (newWords.length === 0 && !marked) return null;
  return (
        <details className="panel-new" lang="en">
          <summary>
            New words in this {of} <span className="panel-count">{newWords.length}</span>
          </summary>
          {selecting ? (
            <div className="panel-select" lang="en">
              <span className="panel-selected">{chosen.length} selected</span>
              <button onClick={() => setSelected(new Set(listed))}>All {newWords.length}</button>
              <button onClick={() => setSelected(new Set([...listed].filter((id) => !selected.has(id))))}>Invert</button>
              <button onClick={() => setSelected(new Set())}>None</button>
              <span className="panel-select-gap" />
              <button className="panel-act known" disabled={chosen.length === 0} onClick={markKnown}>
                ✓ Known
              </button>
              <button className="panel-act save" disabled={chosen.length === 0} onClick={() => setPicking('selected')}>
                Save to…
              </button>
              <button onClick={stopSelecting}>Done</button>
            </div>
          ) : (
            <p className="panel-hint">
              Most frequent first.{' '}
              <button className="panel-link" onClick={() => setSelecting(true)}>
                Select several…
              </button>
              {saveAll && (
                <>
                  {' '}
                  <button className="panel-link" onClick={() => setPicking((p) => (p ? null : 'all'))}>
                    Save all {newWords.length} to…
                  </button>
                </>
              )}
            </p>
          )}
          {marked && (
            <p className="panel-hint panel-done" lang="en">
              {marked.length === 1 ? 'One word' : `${marked.length} words`} marked known.{' '}
              <button className="panel-link" onClick={undoMarked}>
                Undo
              </button>
            </p>
          )}
          {pickingIds.length > 0 && <SavePicker wordIds={pickingIds} onClose={() => setPicking(null)} />}
          <ul className={`panel-words${selecting ? ' selecting' : ''}`} lang="ja">
            {(allWords || selecting ? newWords : newWords.slice(0, NEW_WORDS_SHOWN)).map(({ word, count, firstLine }) => (
              <li key={word.id} className={`panel-word known-${knowledge[word.id] ?? 'new'}${selected.has(word.id) ? ' selected' : ''}`}>
                <button
                  className="panel-word-text"
                  title={`${word.reading} · ${word.meaning}`}
                  aria-pressed={selecting ? selected.has(word.id) : undefined}
                  onClick={() => (selecting ? toggle(word.id) : onJump(firstLine))}
                >
                  {word.word}
                  {count > 1 && <span className="panel-word-count">×{count}</span>}
                </button>
                {!selecting && (
                  <button className="panel-word-known" title="I know this word" aria-label={`I know ${word.word}`} onClick={() => void setKnown(word.id, true)}>
                    ✓
                  </button>
                )}
              </li>
            ))}
          </ul>
          {newWords.length > NEW_WORDS_SHOWN && !selecting && (
            <button className="panel-more" lang="en" onClick={() => setAllWords((a) => !a)}>
              {allWords ? 'Show fewer' : `Show all ${newWords.length}`}
            </button>
          )}
        </details>
  );
}
