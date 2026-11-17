import { useEffect, useState } from 'react';

import { deleteSavedLine, getSavedLines, getSavedLineWords } from '@/services/db/savedLines';
import type { Word } from '@/types/kanji';
import type { SavedLine } from '@/utils/savedLines';

import { SavedLineItem } from '../ui/SavedLineItem';
import { useDataStore } from './dataStore';
import { navigate } from './nav';
import { SavedLineStudy } from './words/SavedLineStudy';

/**
 * Mined (docs/pc-redesign.md P2, brief 4.1): what the learner has collected from videos, songs and pages. For now the
 * saved lines view as it was in Words, moved here unchanged (the list, and the chosen line studied beside it: its words,
 * how it is built, its grammar). P4 gives the page its own layout, grouped by source.
 */
export function MinedView() {
  const revision = useDataStore((s) => s.revision);
  const changed = useDataStore((s) => s.changed);
  const [saved, setSaved] = useState<{ lines: SavedLine[]; words: Map<number, Word> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The saved line studied beside the list; the newest when none is chosen (or the chosen one was deleted).
  const [lineKey, setLineKey] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getSavedLines(), getSavedLineWords()]).then(
      ([lines, words]) => {
        if (!active) return;
        setSaved({ lines, words });
        setError(null);
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      active = false;
    };
  }, [revision]);

  const chosen = saved?.lines.find((l) => l.key === lineKey) ?? saved?.lines[0] ?? null;
  const openWord = (wordId: number) => navigate({ section: 'words', wordId });

  return (
    <div className="view mined">
      <header className="view-header">
        <h1>Mined</h1>
      </header>
      {error && <p className="error">{error}</p>}
      {saved === null ? (
        !error && <p className="muted">Loading lines…</p>
      ) : saved.lines.length === 0 ? (
        <p className="muted">
          Nothing mined yet: save a line from a video, a song or a page with the overlay (＋ at the end of the line, or X), and it comes here.
        </p>
      ) : (
        <div className="saved-lines">
          <div className="saved-lines-list">
            <p className="muted">Newest first. Each word&apos;s flashcard shows its line on the back, here and on the phone.</p>
            {saved.lines.map((line) => {
              const word = line.wordId === null ? undefined : saved.words.get(line.wordId);
              return (
                <SavedLineItem
                  key={line.key}
                  line={line}
                  word={word?.word ?? null}
                  onOpenWord={word ? () => openWord(word.id) : undefined}
                  onDelete={() => void deleteSavedLine(line.key).then(changed)}
                  selected={line.key === chosen?.key}
                  onSelect={() => setLineKey(line.key)}
                />
              );
            })}
          </div>
          {chosen && <SavedLineStudy line={chosen} onOpenWord={openWord} />}
        </div>
      )}
    </div>
  );
}
