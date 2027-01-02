import { useEffect, useMemo, useState, type MouseEvent } from 'react';

import { addMyWords } from '@/services/db/myWords';
import { addWordsToList, createCustomList } from '@/services/db/queries';
import { getWordsByIds } from '@/services/db/dailyWords';
import { getWordKnowledge, setWordsKnown } from '@/services/db/wordStates';
import type { CustomList, Word, WordKnowledge } from '@/types/kanji';

import { readLists } from '../study/lists/order';
import { WordRuby } from '../ui/WordRuby';
import { useDataStore } from '../study/dataStore';
import { actionTargets, clickRow, NO_SELECTION, type Selection } from '../study/words/table';

const STATE_LABEL: Record<WordKnowledge, string> = { new: 'New', learning: 'Learning', known: 'Known' };

/**
 * The words a game ended on (docs/daily-games.md 5): furigana, meaning, known state and Save to… (My words or a list).
 * Shift or Ctrl-click selects several, a click opens the word in the detail pane beside the game. This is how the games
 * feed the flashcards without being reviews themselves.
 */
export function GameWords({
  title,
  wordIds,
  openId,
  onOpenWord,
  marks = {},
}: {
  title: string;
  wordIds: readonly number[];
  openId: number | null;
  onOpenWord: (id: number | null) => void;
  /** A short note beside a word (the rarity of a Chintō answer, ✦ for a bonus word). */
  marks?: Readonly<Record<number, string>>;
}) {
  const changed = useDataStore((s) => s.changed);
  const [words, setWords] = useState<Word[]>([]);
  const [knowledge, setKnowledge] = useState<Map<number, WordKnowledge>>(new Map());
  const [lists, setLists] = useState<CustomList[]>([]);
  const [selection, setSelection] = useState<Selection>(NO_SELECTION);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const key = wordIds.join(',');

  const reload = async () => {
    const [list, state, all] = await Promise.all([getWordsByIds(wordIds), getWordKnowledge(wordIds), readLists()]);
    setWords(list);
    setKnowledge(state);
    setLists(all);
  };
  useEffect(() => {
    reload().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
    // Reload when the words change; `reload` closes over `wordIds`, which `key` stands for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const ids = useMemo(() => words.map((w) => w.id), [words]);
  const run = (work: () => Promise<string>) =>
    work().then(
      async (done) => {
        setNotice(done);
        await reload();
        changed();
      },
      (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
    );

  const markKnown = (targets: number[], known: boolean) =>
    run(async () => {
      await setWordsKnown(targets, known);
      return `${targets.length} ${targets.length === 1 ? 'word' : 'words'} marked ${known ? 'known' : 'not known'}.`;
    });
  const saveToMine = (targets: number[]) => run(async () => `${await addMyWords(targets)} added to My words.`);
  const saveToList = (value: string, targets: number[]) =>
    run(async () => {
      let id = Number(value);
      let name = lists.find((l) => l.id === id)?.name ?? 'the list';
      if (value === 'new') {
        const typed = window.prompt('Name of the new list')?.trim();
        if (!typed) return 'Nothing saved.';
        id = await createCustomList(typed);
        name = typed;
      }
      return `${await addWordsToList(id, targets)} added to ${name}.`;
    });

  const onRow = (event: MouseEvent, id: number) => {
    setSelection((s) => clickRow(s, ids, id, { shift: event.shiftKey, ctrl: event.ctrlKey || event.metaKey }));
    if (!event.shiftKey && !event.ctrlKey && !event.metaKey) onOpenWord(id);
  };
  const selected = [...selection.ids];
  const targets = selected.length > 0 ? selected : [];

  return (
    <section className="card game-words" aria-label={title}>
      <h2 className="section-title">{title}</h2>
      {targets.length > 0 && (
        <div className="bulk-bar">
          <strong>{targets.length} selected</strong>
          <button className="link" onClick={() => markKnown(targets, true)}>Mark known</button>
          <button className="link" onClick={() => saveToMine(targets)}>Add to My words</button>
          <select
            value=""
            aria-label="Save the selected words to a list"
            onChange={(e) => e.target.value && saveToList(e.target.value, targets)}
          >
            <option value="">Save to a list…</option>
            {lists.map((l) => (
              <option key={l.id} value={l.id}>{l.name}</option>
            ))}
            <option value="new">New list…</option>
          </select>
          <button className="link" onClick={() => setSelection(NO_SELECTION)}>Clear</button>
        </div>
      )}
      {notice && <p className="notice" role="status" onAnimationEnd={() => setNotice(null)}>{notice}</p>}
      {error && <p className="error">{error}</p>}
      <table className="word-table game-word-table">
        <tbody>
          {words.map((w) => {
            const state = knowledge.get(w.id) ?? 'new';
            return (
              <tr
                key={w.id}
                className={`${selection.ids.has(w.id) ? 'selected' : ''}${openId === w.id ? ' open' : ''}`}
                onClick={(e) => onRow(e, w.id)}
              >
                <td>
                  <button
                    className="known-toggle"
                    aria-label={`${STATE_LABEL[state]}: ${state === 'known' ? 'mark not known' : 'mark known'}`}
                    title={`${STATE_LABEL[state]} (click to ${state === 'known' ? 'unmark' : 'mark known'})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void markKnown([w.id], state !== 'known');
                    }}
                  >
                    <span className={`state-dot ${state}`} />
                  </button>
                </td>
                <td lang="ja" className="cell-word">
                  <WordRuby segments={w.furigana} conjugation={w.conjugation} />
                </td>
                <td className="cell-meaning">{w.meaning}</td>
                <td className="muted game-mark">{marks[w.id] ?? ''}</td>
                <td>
                  <button
                    className="link"
                    title="Add to My words (flashcards)"
                    onClick={(e) => {
                      e.stopPropagation();
                      void saveToMine(actionTargets(selection, w.id));
                    }}
                  >
                    ＋ Save
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {words.length === 0 && <p className="muted">No words to show.</p>}
    </section>
  );
}
