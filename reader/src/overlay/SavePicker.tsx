import { useEffect, useState } from 'react';

import type { WordPlaces } from '../db/api';
import { player } from './player';
import { rememberedChoice, saveWords, showListName, wordPlaces, type SaveChoice } from './save';
import { choiceHasList, choosesList, findList, sameName } from './saveChoice';
import { useOverlay } from './store';

/** A short note in the overlay (above the line) for a moment. */
function note(text: string): void {
  useOverlay.setState({ note: text });
  setTimeout(() => useOverlay.getState().note === text && useOverlay.setState({ note: null }), 2200);
}

/**
 * Saves to the places remembered for this show; false when there are none yet (the picker opens instead). A save that
 * fails says so in the overlay's note (and counts as done: the picker would fail the same way).
 */
export async function quickSave(wordIds: number[], cueIndex: number | null = null): Promise<boolean> {
  try {
    const places = await wordPlaces(wordIds);
    const choice = await rememberedChoice(places.lists);
    if (!choice) return false;
    const { where } = await saveWords(wordIds, choice, cueIndex, places.lists);
    note(`Saved to ${where.join(', ')}`);
  } catch {
    note('This word could not be saved');
  }
  return true;
}

/**
 * "Save to…" (docs/pc-reader.md 4.7), in a word's card or for the words selected in the transcript: My words, the
 * show's own list, other lists; the choice is remembered for the show. A word put in a list joins My words (KanjiApp's
 * rule), so with a list ticked My words is ticked too and can't be unticked.
 */
export function SavePicker({ wordIds, cueIndex = null, onClose }: { wordIds: number[]; cueIndex?: number | null; onClose: () => void }) {
  const several = wordIds.length > 1;
  const idsKey = wordIds.join(',');
  const [places, setPlaces] = useState<WordPlaces | null>(null);
  const [choice, setChoice] = useState<SaveChoice>({ myWords: true, showList: true, lists: [], keepLine: true });
  const [error, setError] = useState<string | null>(null);
  const show = player()?.source().show ?? null;
  const showList = show ? showListName(show) : null;

  useEffect(() => {
    let active = true;
    void wordPlaces(idsKey.split(',').map(Number))
      .then(async (found) => [found, await rememberedChoice(found.lists)] as const)
      .then(
        ([found, remembered]) => {
          if (!active) return;
          setPlaces(found);
          if (remembered) setChoice(remembered);
        },
        (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
      );
    return () => {
      active = false;
    };
  }, [idsKey]);

  const save = () =>
    void saveWords(wordIds, choice, cueIndex, places?.lists).then(
      ({ where }) => {
        note(`Saved ${several ? `${wordIds.length} words ` : ''}to ${where.join(', ')}`);
        onClose();
      },
      (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
    );

  // Enter saves, as the button says; Esc cancels.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.key !== 'Enter' || !places) && event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === 'Escape') onClose();
      else save();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  if (error) return <p className="save-error">{error}</p>;
  if (!places) return <p className="popup-muted">Loading your lists…</p>;
  const otherLists = places.lists.filter((l) => !showList || !sameName(l.name, showList));
  const inList = (id: number) => places.inLists.includes(id);
  const showListId = showList ? findList(places.lists, showList)?.id : undefined;
  const listChosen = choosesList(choice, showList !== null);
  const nothing = !choice.myWords && !listChosen;

  return (
    <div className="save-picker" lang="en">
      <p className="save-title">{several ? `Save ${wordIds.length} words to` : 'Save to'}</p>
      <label className={`save-option${listChosen ? ' disabled' : ''}`} title={listChosen ? 'A word in a list joins My words' : undefined}>
        <input
          type="checkbox"
          checked={choice.myWords || listChosen}
          disabled={listChosen}
          onChange={(e) => setChoice({ ...choice, myWords: e.target.checked })}
        />
        <span>My words</span>
        <span className="popup-muted">{places.myWords ? 'already there' : listChosen ? 'with the list' : 'your flashcards on the phone too'}</span>
      </label>
      {showList && (
        <label className="save-option">
          <input type="checkbox" checked={choice.showList} onChange={(e) => setChoice({ ...choice, showList: e.target.checked })} />
          <span>{showList}</span>
          <span className="popup-muted">{showListId === undefined ? 'made on the first save' : inList(showListId) ? 'already there' : 'this channel’s list'}</span>
        </label>
      )}
      {otherLists.length > 0 && (
        <div className="save-lists">
          {otherLists.map((list) => (
            <label key={list.id} className="save-option">
              <input
                type="checkbox"
                checked={choiceHasList(choice, list.name)}
                onChange={(e) =>
                  setChoice({
                    ...choice,
                    lists: e.target.checked
                      ? [...choice.lists, list.name]
                      : choice.lists.filter((name) => !sameName(name, list.name)),
                  })
                }
              />
              <span>{list.name}</span>
              <span className="popup-muted">{inList(list.id) ? 'already there' : `${list.wordCount} ${list.wordCount === 1 ? 'word' : 'words'}`}</span>
            </label>
          ))}
        </div>
      )}
      {!several && cueIndex !== null && (
        <label className="save-option" title="On the word's page and flashcard in KanjiApp 2.3, after a merge">
          <input
            type="checkbox"
            checked={choice.keepLine !== false}
            onChange={(e) => setChoice({ ...choice, keepLine: e.target.checked })}
          />
          <span>Keep this line with it</span>
          <span className="popup-muted">on its flashcard too</span>
        </label>
      )}
      <div className="popup-actions">
        <button className="button small outline sage" disabled={nothing} onClick={save}>
          Save <kbd>Enter</kbd>
        </button>
        <button className="button small quiet" onClick={onClose}>
          Cancel <kbd>Esc</kbd>
        </button>
      </div>
      <p className="popup-muted save-hint">Remembered for {show ?? 'this site'}: next time V saves straight here, Shift+V asks again.</p>
    </div>
  );
}
