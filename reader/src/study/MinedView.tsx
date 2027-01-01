import { useEffect, useMemo, useRef, useState } from 'react';

import { deleteSavedLine, getSavedLines, getSavedLineWords } from '@/services/db/savedLines';
import type { Word } from '@/types/kanji';
import { isAiTranslation, lineTime, type SavedLine } from '@/utils/savedLines';

import { deleteClipFor, forgetClipIndex, pruneClipsFor } from '../clips/clipIndex';
import { ClipButton } from '../ui/ClipButton';
import { InfoButton } from '../ui/InfoButton';
import { SpeakButton } from '../ui/SpeakButton';
import { useDataStore } from './dataStore';
import './mined.css';
import { neighbourAfterDelete, recentSources, sourcesByNewest } from './mined/selection';
import { SourcePicker } from './mined/SourcePicker';
import { ALL_LINES, countOf, groupLines, linesOf, type MinedIndex, type MinedSource } from './mined/sources';
import { navigate } from './nav';
import { chooseLine, setMined, useKeptScroll, useReading } from './readingState';
import { SavedLineStudy } from './words/SavedLineStudy';

/** How many sources the filter row shows before "More sources". */
const PILLS = 4;

/** Where a line comes from and how: a place, and what to press there. */
const ADDING: readonly [string, string][] = [
  ['YouTube, Netflix', '＋ at the end of the line, or X while it plays'],
  ['Songs', '＋ beside a line in the lyrics panel'],
  ['Text reader, any page', 'the same ＋ on a line'],
  ['A word’s popup', 'saving the word keeps its line'],
];

/**
 * Mined (docs/pc-redesign.md P4, brief 4.1): what have I collected, and from where? A row of sources to narrow by, the
 * lines under the source they came from, and the chosen line beside them: its words, its grammar and how it is built.
 */
export function MinedView() {
  const revision = useDataStore((s) => s.revision);
  const changed = useDataStore((s) => s.changed);
  const [saved, setSaved] = useState<{ lines: SavedLine[]; words: Map<number, Word> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sourceChoice = useReading((s) => s.mined.source);
  const lineKey = useReading((s) => s.mined.lineKey);
  const list = useRef<HTMLElement>(null);
  // The row to focus once it is the chosen one: after a delete took the focused button away.
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([getSavedLines(), getSavedLineWords()]).then(
      ([lines, words]) => {
        if (!active) return;
        // Clips of lines a sync deleted go (every line is here); the rows ask for theirs again.
        forgetClipIndex();
        void pruneClipsFor(lines.map((l) => l.key));
        setSaved({ lines, words });
        setError(null);
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      active = false;
    };
  }, [revision]);

  const index = useMemo(() => groupLines(saved?.lines ?? []), [saved]);
  const shown = linesOf(index, sourceChoice);
  const sections = shown.source ? [shown.source] : sourcesByNewest(index);
  const keys = sections.flatMap((s) => s.lines.map((l) => l.key));
  // The top of the list when none is chosen (or the chosen one is gone or in another source).
  const chosen = shown.lines.find((l) => l.key === lineKey) ?? shown.lines.find((l) => l.key === keys[0]) ?? null;
  const chosenKey = chosen?.key ?? null;
  const loaded = saved !== null;

  useEffect(() => {
    if (!loaded) return;
    chooseLine(chosenKey);
    if (shown.choice !== sourceChoice) setMined({ source: shown.choice });
  }, [loaded, chosenKey, shown.choice, sourceChoice]);

  useEffect(() => {
    if (!focusNext.current || focusNext.current !== chosenKey) return;
    focusNext.current = null;
    list.current?.querySelector<HTMLButtonElement>('.mined-line.chosen .mined-line-main')?.focus();
  }, [chosenKey]);

  useKeptScroll(
    list,
    loaded && keys.length > 0,
    () => useReading.getState().mined.indexScroll,
    (indexScroll) => setMined({ indexScroll }),
  );

  const chooseSource = (source: string) => {
    if (source === shown.choice) return;
    setMined({ source, indexScroll: 0 });
    if (list.current) list.current.scrollTop = 0;
  };
  const remove = async (key: string) => {
    if (key === chosenKey) {
      focusNext.current = neighbourAfterDelete(keys, key);
      chooseLine(focusNext.current);
    }
    await deleteSavedLine(key);
    await deleteClipFor(key);
    changed();
  };
  const openWord = (wordId: number) => navigate({ section: 'words', wordId });
  const empty = loaded && saved.lines.length === 0;

  return (
    <div className={`view mined${empty ? ' reading' : loaded ? ' mined-full' : ''}`}>
      <header className="view-header">
        <div className="mined-title">
          <h1>Mined lines</h1>
          {loaded && !empty && (
            <InfoButton label="adding lines">
              {ADDING.map(([place, press]) => (
                <span key={place} className="mined-adding-item">
                  <b>{place}</b> {press}
                </span>
              ))}
            </InfoButton>
          )}
        </div>
        {loaded && !empty && <p className="muted mined-lead">{lead(index)}</p>}
      </header>
      {error && <p className="error">{error}</p>}
      {!loaded ? (
        !error && <p className="muted">Loading lines…</p>
      ) : empty ? (
        <section className="mined-empty">
          <h2>Nothing mined yet</h2>
          <section className="mined-adding" aria-label="Adding lines">
            <h3 className="section-title">Adding lines</h3>
            <dl>
              {ADDING.map(([place, press]) => (
                <div key={place}>
                  <dt>{place}</dt>
                  <dd>{press}</dd>
                </div>
              ))}
            </dl>
          </section>
        </section>
      ) : (
        <>
          <div className="mined-filters" role="group" aria-label="Sources">
            <button type="button" className="pill mined-all" aria-pressed={shown.choice === ALL_LINES} onClick={() => chooseSource(ALL_LINES)}>
              All lines <span className="mined-count">{index.all.length}</span>
            </button>
            {recentSources(index, shown.choice, PILLS).map((source) => (
              <button
                key={source.id}
                type="button"
                className="pill mined-source"
                aria-pressed={shown.choice === source.id}
                title={source.title}
                onClick={() => chooseSource(source.id)}
              >
                <span className="mined-source-title">{source.title}</span> <span className="mined-count">{source.lines.length}</span>
              </button>
            ))}
            {index.sourceCount > PILLS && <SourcePicker index={index} choice={shown.choice} onChoose={chooseSource} />}
          </div>

          <div className="index-detail mined-body">
            <section className="mined-lines" aria-label="Lines" ref={list}>
              {sections.map((source) => (
                <section key={source.id} aria-label={source.title}>
                  <SourceHead source={source} kind={index.groups.find((g) => g.kind === source.kind)!.label} />
                  <ul className="mined-line-list">
                    {source.lines.map((line) => (
                      <MinedLine
                        key={line.key}
                        line={line}
                        word={line.wordId === null ? null : (saved.words.get(line.wordId) ?? null)}
                        selected={line.key === chosenKey}
                        onSelect={() => chooseLine(line.key)}
                        onOpenWord={openWord}
                        onDelete={() => void remove(line.key)}
                      />
                    ))}
                  </ul>
                </section>
              ))}
            </section>

            {chosen && <SavedLineStudy key={chosen.key} line={chosen} onOpenWord={openWord} />}
          </div>
        </>
      )}
    </div>
  );
}

/** "12 lines from 4 sources · 3 saved with a word". */
function lead(index: MinedIndex): string {
  return [`${countOf(index.all.length, 'line')} from ${countOf(index.sourceCount, 'source')}`, index.withWord > 0 && `${index.withWord} saved with a word`]
    .filter(Boolean)
    .join(' · ');
}

function SourceHead({ source, kind }: { source: MinedSource; kind: string }) {
  return (
    <header className="mined-source-head">
      <h2 title={source.title}>{source.title}</h2>
      <p className="muted">
        {[kind, countOf(source.lines.length, 'line'), source.withWord > 0 && `${source.withWord} saved with a word`].filter(Boolean).join(' · ')}
      </p>
    </header>
  );
}

function MinedLine({
  line,
  word,
  selected,
  onSelect,
  onOpenWord,
  onDelete,
}: {
  line: SavedLine;
  word: Word | null;
  selected: boolean;
  onSelect: () => void;
  onOpenWord: (id: number) => void;
  onDelete: () => void;
}) {
  const ai = isAiTranslation(line.translationBy);
  return (
    <li className={`mined-line${selected ? ' chosen' : ''}`}>
      <button className="mined-line-main" aria-current={selected || undefined} onClick={onSelect}>
        <span className="mined-line-ja" lang="ja">
          {line.text}
        </span>
        {line.translation && (
          <span className="mined-line-en muted" title={ai ? '✦ AI translation; may be wrong' : undefined}>
            {ai && <span className="ai-mark">✦ </span>}
            {line.translation}
          </span>
        )}
        <span className="mined-line-meta muted">{lineTime(line.startMs)}</span>
      </button>
      <span className="mined-line-aside">
        {word && (
          <button className="mined-line-word" lang="ja" title="Open its word" onClick={() => onOpenWord(word.id)}>
            {word.word}
          </button>
        )}
        <ClipButton lineKey={line.key} />
        <SpeakButton text={line.text} label="Read the line aloud" />
        <button className="mined-line-delete" title="Delete line" aria-label="Delete line" onClick={onDelete}>
          ×
        </button>
      </span>
    </li>
  );
}
