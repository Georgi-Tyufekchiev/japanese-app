import { useEffect, useMemo, useRef, useState } from 'react';

import { deleteSavedLine, getSavedLines, getSavedLineWords } from '@/services/db/savedLines';
import type { Word } from '@/types/kanji';
import { isAiTranslation, lineTime, type SavedLine } from '@/utils/savedLines';

import { deleteClipFor, forgetClipIndex, pruneClipsFor } from '../clips/clipIndex';
import { ClipButton } from '../ui/ClipButton';
import { SpeakButton } from '../ui/SpeakButton';
import { useDataStore } from './dataStore';
import './mined.css';
import { ALL_LINES, countOf, groupLines, linesOf, sourceTitle, type MinedIndex } from './mined/sources';
import { neighbourKey } from './mined/neighbour';
import { navigate, useNavTarget } from './nav';
import { sessionMemory, useKeptScroll } from './sessionMemory';
import { SavedLineStudy } from './words/SavedLineStudy';
import { confirmSavedLineDeletion } from './confirmSavedLineDeletion';

/**
 * Mined (docs/pc-redesign.md P4, brief 4.1): what have I collected, and from where? The sources on the left (a show, a
 * channel's video, a song, a page; "All lines" first), the chosen source's lines beside them, and the chosen line in a
 * pane: its words, how it is built and its grammar. Counts and the word a line was saved with are quiet detail.
 */
export function MinedView() {
  const revision = useDataStore((s) => s.revision);
  const changed = useDataStore((s) => s.changed);
  const [saved, setSaved] = useState<{ lines: SavedLine[]; words: Map<number, Word> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The source whose lines are shown (ALL_LINES, or a source id) and the line studied in the pane.
  const [sourceChoice, setSourceChoice] = useState<string>(sessionMemory.mined.source);
  const [lineKey, setLineKey] = useState<string | null>(sessionMemory.mined.line);
  useEffect(() => {
    sessionMemory.mined.source = sourceChoice;
    sessionMemory.mined.line = lineKey;
  }, [sourceChoice, lineKey]);
  useKeptScroll('mined', saved !== null);
  const [requested, setRequested] = useState<string | null>(null);
  useNavTarget('mined', (target) => {
    setSourceChoice(ALL_LINES);
    setLineKey(target.lineKey);
    setRequested(target.lineKey);
  });
  // The row to focus once a deleted line's neighbour is on screen.
  const focusChosen = useRef(false);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!focusChosen.current) return;
    focusChosen.current = false;
    list.current?.querySelector<HTMLElement>('.mined-line.chosen .mined-line-main')?.focus();
  }, [saved]);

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
  // The newest line of what is shown when none is chosen (or the chosen one was deleted or is in another source).
  const match = shown.lines.find((l) => l.key === lineKey);
  const chosen = match ?? (requested ? null : shown.lines[0] ?? null);
  useEffect(() => {
    if (!requested || !match) return;
    const row = list.current?.querySelector<HTMLElement>('.mined-line.chosen .mined-line-main');
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
    setRequested(null);
  }, [requested, match]);
  const chooseSource = (id: string) => {
    setRequested(null);
    setSourceChoice(id);
  };
  const openWord = (wordId: number) => navigate({ section: 'words', wordId });
  const empty = saved !== null && saved.lines.length === 0;
  // Deleting the chosen line chooses the one beside it; another line's delete leaves the choice alone.
  const remove = async (key: string) => {
    try {
      if (!(await confirmSavedLineDeletion(key))) return;
      const next = key === chosen?.key ? neighbourKey(shown.lines, key) : (chosen?.key ?? null);
      await deleteSavedLine(key);
      await deleteClipFor(key);
      focusChosen.current = true;
      setLineKey(next);
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className={`view mined${empty ? ' reading' : ''}`}>
      <header className="view-header">
        <h1>Mined lines</h1>
        {saved !== null && index.all.length > 0 && <p className="muted">{lead(index)}</p>}
      </header>
      {error && <p className="error">{error}</p>}
      {saved && requested && !match && <p role="status">That saved line is no longer available.</p>}
      {saved === null ? (
        !error && <p className="muted">Loading lines…</p>
      ) : empty ? (
        <section className="mined-empty">
          <h2>Nothing mined yet</h2>
          <AddingLines heading="Adding lines" />
        </section>
      ) : (
        <div className="mined-body">
          <nav className="mined-sources" aria-label="Sources">
            <button
              className="mined-source"
              aria-current={shown.choice === ALL_LINES || undefined}
              onClick={() => chooseSource(ALL_LINES)}
            >
              <span className="mined-source-title">All lines</span>
              <span className="mined-count">{index.all.length}</span>
            </button>
            {index.groups.map((group) => (
              <section key={group.kind} aria-label={group.label}>
                <h2 className="mined-group-title">{group.label}</h2>
                {group.sources.map((source) => (
                  <button
                    key={source.id}
                    className="mined-source"
                    aria-current={shown.choice === source.id || undefined}
                    title={source.title}
                    onClick={() => chooseSource(source.id)}
                  >
                    <span className="mined-source-title">{source.title}</span>
                    <span className="mined-count">{source.lines.length}</span>
                  </button>
                ))}
              </section>
            ))}
            <AddingLines heading="Adding lines" />
          </nav>

          <section className="mined-lines" aria-label="Lines">
            <header className="mined-lines-head">
              <h2>{shown.source ? shown.source.title : 'All lines'}</h2>
              <p className="muted">
                {shown.source
                  ? [
                      index.groups.find((g) => g.sources.includes(shown.source!))?.label,
                      countOf(shown.lines.length, 'line'),
                      shown.source.withWord > 0 && `${shown.source.withWord} saved with a word`,
                    ]
                      .filter(Boolean)
                      .join(' · ')
                  : 'Newest first'}
              </p>
            </header>
            <ul className="mined-line-list" ref={list}>
              {shown.lines.map((line) => (
                <MinedLine
                  key={line.key}
                  line={line}
                  word={line.wordId === null ? null : (saved.words.get(line.wordId) ?? null)}
                  showSource={shown.source === null}
                  selected={line.key === chosen?.key}
                  onSelect={() => {
                    setRequested(null);
                    setLineKey(line.key);
                  }}
                  onOpenWord={openWord}
                  onDelete={() => remove(line.key)}
                />
              ))}
            </ul>
          </section>

          {chosen && <SavedLineStudy line={chosen} onOpenWord={openWord} />}
        </div>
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

/** Where a line comes from and how, as a table of two columns: a place and what to press. */
function AddingLines({ heading }: { heading: string }) {
  return (
    <section className="mined-adding" aria-label={heading}>
      <h2 className="mined-group-title">{heading}</h2>
      <dl>
        <dt>YouTube, Netflix</dt>
        <dd>＋ at the end of the line, or X while it plays</dd>
        <dt>Songs</dt>
        <dd>＋ beside a line in the lyrics panel</dd>
        <dt>Text reader, any page</dt>
        <dd>the same ＋ on a line</dd>
        <dt>A word&apos;s popup</dt>
        <dd>saving the word keeps its line</dd>
      </dl>
    </section>
  );
}

function MinedLine({
  line,
  word,
  showSource,
  selected,
  onSelect,
  onOpenWord,
  onDelete,
}: {
  line: SavedLine;
  word: Word | null;
  showSource: boolean;
  selected: boolean;
  onSelect: () => void;
  onOpenWord: (id: number) => void;
  onDelete: () => void;
}) {
  const ai = isAiTranslation(line.translationBy);
  const meta = [showSource && sourceTitle(line), lineTime(line.startMs)].filter(Boolean).join(' · ');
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
        {meta && <span className="mined-line-meta muted">{meta}</span>}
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
