import { useEffect, useState } from 'react';

import { saveKanjiNote, saveWordNote } from '@/services/db/queries';
import { getWordsSharingReading } from '@/services/db/words';
import type { Word } from '@/types/kanji';

import type { CardDetails } from './cardDetails';

const MIXED_UP_SHOWN = 4;

/**
 * On the back of a card that keeps slipping (SLIP_LAPSES), as on the phone: its note, to edit right there (Ctrl+Enter
 * saves; a mnemonic often makes it stick), and what it may be mixed up with: a kanji's lookalikes, or the words read the
 * same.
 */
export function SlippingStrip({ lapses, details }: { lapses: number; details: CardDetails }) {
  const subjectNote = details.kind === 'kanji' ? details.kanji.note : details.word.note;
  const [text, setText] = useState(subjectNote ?? '');
  const [savedText, setSavedText] = useState(subjectNote ?? '');
  const [sameReading, setSameReading] = useState<{ wordId: number; words: Word[] } | null>(null);
  const wordId = details.kind === 'word' ? details.word.id : null;

  useEffect(() => {
    if (wordId === null) return;
    let active = true;
    getWordsSharingReading(wordId, MIXED_UP_SHOWN)
      .then((words) => {
        if (active) setSameReading({ wordId, words });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [wordId]);

  const save = () => {
    const saving = details.kind === 'kanji' ? saveKanjiNote(details.kanji.id, text) : saveWordNote(details.word.id, text);
    void saving.then(() => setSavedText(text));
  };
  const mixedUp =
    details.kind === 'kanji'
      ? details.kanji.lookalikes.slice(0, MIXED_UP_SHOWN).map((k) => ({ key: k.id, text: k.literal, meaning: k.meanings[0] ?? '' }))
      : sameReading?.wordId === wordId
        ? sameReading.words.map((w) => ({ key: w.id, text: w.word, meaning: w.meaning }))
        : [];

  return (
    <section className="slipping-strip">
      <p className="slipping-title">Keeps slipping · forgotten {lapses} times</p>
      <textarea
        className="note-input"
        rows={2}
        value={text}
        aria-label="My note"
        placeholder={details.kind === 'kanji' ? 'A mnemonic or a story for this kanji…' : 'A mnemonic, a nuance, where you met it…'}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.ctrlKey && text !== savedText) save();
        }}
      />
      {text !== savedText && (
        <button className="button outline" onClick={save}>
          Save note <kbd>Ctrl+Enter</kbd>
        </button>
      )}
      {mixedUp.length > 0 && (
        <div className="slipping-mixed">
          <span className="muted">{details.kind === 'kanji' ? 'Looks like' : 'Also read the same'}</span>
          {mixedUp.map((item) => (
            <span key={item.key} className="slipping-item">
              <span lang="ja">{item.text}</span> <span className="muted">{item.meaning}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
