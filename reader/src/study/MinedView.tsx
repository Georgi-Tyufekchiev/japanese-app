import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { deleteSavedLine, getSavedLines, getSavedLineWords } from '@/services/db/savedLines';
import type { Word } from '@/types/kanji';
import { isAiTranslation, lineTime, type SavedLine } from '@/utils/savedLines';

import { deleteClipFor, forgetClipIndex, pruneClipsFor } from '../clips/clipIndex';
import { ClipButton } from '../ui/ClipButton';
import { InfoButton } from '../ui/InfoButton';
import { SpeakButton } from '../ui/SpeakButton';
import { useDataStore } from './dataStore';
import './mined.css';
import {
  ALL_LINES,
  countOf,
  filterSources,
  groupLines,
  LINES_PART,
  linesOf,
  MANY_SOURCES,
  partsShown,
  sourceTitle,
  type MinedIndex,
} from './mined/sources';
import { neighbourKey } from './mined/neighbour';
import { navigate, useNavTarget } from './nav';
import { keptLineRound } from './grammar/PatternPractice';
import { SavedLineStudy } from './words/SavedLineStudy';
import { confirmSavedLineDeletion } from './confirmSavedLineDeletion';
import { keepPlace, placeOf, type Origin } from './trail';
import { PageHeader } from '../ui/PageHeader';
import { Loading } from '../ui/States';

/**
 * Mined (docs/pc-redesign.md P4, brief 4.1): what have I collected, and from where? The sources across the top (a show,
 * a channel's video, a song, a page; "All lines" first), under them the chosen source's lines and beside those the
 * chosen line: its words, how it is built and its grammar. A narrow window shows the list or the line, not both.
 */
export function MinedView() {
  const revision = useDataStore((s) => s.revision);
  const changed = useDataStore((s) => s.changed);
  const [saved, setSaved] = useState<{ lines: SavedLine[]; words: Map<number, Word> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The source whose lines are shown (ALL_LINES, or a source id) and the line studied in the pane.
  const [sourceChoice, setSourceChoice] = useState<string>(() => placeOf('mined').source ?? ALL_LINES);
  const [lineKey, setLineKey] = useState<string | null>(() => placeOf('mined').line ?? null);
  // A narrow window shows the chosen line in place of the list (mined.css); a wide one shows both whatever this says.
  const [opened, setOpened] = useState(() => placeOf('mined').open ?? false);
  useEffect(() => {
    keepPlace('mined', { source: sourceChoice, line: lineKey, open: opened });
  }, [sourceChoice, lineKey, opened]);
  const [query, setQuery] = useState('');
  // The parts of the list drawn (LINES_PART).
  const [asked, setAsked] = useState(() => placeOf('mined').parts ?? 1);
  const back = useRef<HTMLButtonElement>(null);
  // Set by a click that opens or leaves a line, never by coming back through history (the trail restores that).
  const moved = useRef(false);
  const listTop = useRef(0);
  // The practice round open under a line of the pane: it takes the pane, and the list puts its English away.
  const [round, setRound] = useState(keptLineRound);
  const [requested, setRequested] = useState<string | null>(null);
  useNavTarget('mined', (target) => {
    setSourceChoice(target.source ?? ALL_LINES);
    setLineKey(target.lineKey);
    setRequested(target.lineKey);
    setOpened(true);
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
  // The newest line of what is shown when none is chosen (or the chosen one is in another source). A line that is gone
  // is said to be gone: no other is chosen for the learner.
  const gone = saved !== null && isGone(index, lineKey);
  const match = shown.lines.find((l) => l.key === lineKey);
  const chosen = match ?? (requested || gone ? null : (shown.lines[0] ?? null));
  // The line in the pane is the choice, so a newer line saved meanwhile never takes its place.
  const chosenKey = chosen?.key;
  // Enough of the list to hold the chosen line, however it was chosen; drawn parts stay drawn.
  const parts = partsShown(asked, chosen ? shown.lines.indexOf(chosen) : -1);
  useEffect(() => {
    if (saved === null) return;
    setAsked(parts);
    keepPlace('mined', { parts });
  }, [saved, parts]);
  const rest = shown.lines.length - parts * LINES_PART;
  useEffect(() => {
    if (chosenKey === undefined) return;
    setLineKey(chosenKey);
    // Another line ends the round.
    setRound((r) => (r && r.line !== chosenKey ? null : r));
  }, [chosenKey]);
  const practising = round !== null && round.line === chosenKey ? round.pattern : null;
  useEffect(() => {
    if (!requested || !match) return;
    const row = list.current?.querySelector<HTMLElement>('.mined-line.chosen .mined-line-main');
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: 'nearest' });
    setRequested(null);
  }, [requested, match]);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const main = document.querySelector('.main');
    if (opened) {
      // The Back button is drawn only in a narrow window.
      if (!back.current?.offsetParent) return;
      back.current.focus({ preventScroll: true });
      if (main) main.scrollTop = 0;
    } else {
      if (main) main.scrollTop = listTop.current;
      list.current?.querySelector<HTMLElement>('.mined-line.chosen .mined-line-main')?.focus();
    }
  }, [opened]);
  const openLine = (key: string) => {
    setRequested(null);
    setLineKey(key);
    listTop.current = document.querySelector('.main')?.scrollTop ?? 0;
    moved.current = !opened;
    setOpened(true);
  };
  const leaveLine = () => {
    moved.current = true;
    setOpened(false);
  };
  const chooseSource = (id: string) => {
    setRequested(null);
    setOpened(false);
    if (gone) setLineKey(null);
    if (id !== sourceChoice) setAsked(1);
    setSourceChoice(id);
  };
  const openWord = (wordId: number, from?: Origin) => navigate({ section: 'words', wordId, from });
  const empty = saved !== null && saved.lines.length === 0;
  // Deleting the chosen line chooses the one beside it; another line's delete leaves the choice alone.
  const remove = async (key: string) => {
    try {
      if (!(await confirmSavedLineDeletion(key))) return;
      const next = key === chosen?.key ? neighbourKey(shown.lines, key) : (chosen?.key ?? null);
      await deleteSavedLine(key);
      await deleteClipFor(key);
      focusChosen.current = true;
      setSaved((s) => s && { ...s, lines: s.lines.filter((l) => l.key !== key) });
      setLineKey(next);
      changed();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // The rows' callbacks never change, so a click redraws the two rows it changes and no others.
  const latest = useRef({ openLine, openWord, remove, choice: shown.choice });
  useEffect(() => {
    latest.current = { openLine, openWord, remove, choice: shown.choice };
  });
  const onSelect = useCallback((key: string) => latest.current.openLine(key), []);
  const onOpenRowWord = useCallback(
    (wordId: number, lineKey: string) => latest.current.openWord(wordId, { kind: 'line', lineKey, source: latest.current.choice }),
    [],
  );
  const onDelete = useCallback((key: string) => void latest.current.remove(key), []);

  const many = index.sourceCount > MANY_SOURCES;
  const filtered = filterSources(index.groups, many ? query : '', shown.choice);
  return (
    <div className={`view mined${empty ? ' reading' : ''}${opened && chosen ? ' showing-line' : ''}`}>
      <PageHeader
        title="Mined lines"
        note={saved !== null && index.all.length > 0 && lead(index)}
        actions={
          saved !== null &&
          !empty && (
            <InfoButton label="adding lines">
              <AddingLines heading="Adding lines" />
            </InfoButton>
          )
        }
      />
      {error && <p className="error">{error}</p>}
      {gone && <GoneLine index={index} lineKey={lineKey!} onChoose={chooseSource} />}
      {saved === null ? (
        !error && <Loading>Loading lines…</Loading>
      ) : empty ? (
        <section className="mined-empty">
          <h2>Nothing mined yet</h2>
          <AddingLines heading="Adding lines" />
        </section>
      ) : (
        <>
          <nav className="mined-sources" aria-label="Sources">
            {many && (
              <input
                className="search"
                type="search"
                value={query}
                placeholder="Find a source"
                aria-label="Find a source"
                onChange={(e) => setQuery(e.target.value)}
              />
            )}
            <div className="mined-source-list">
              <button className="mined-source" aria-current={shown.choice === ALL_LINES || undefined} onClick={() => chooseSource(ALL_LINES)}>
                <span className="mined-source-title">All lines</span>
                <span className="mined-count">{index.all.length}</span>
              </button>
              {filtered.map((group) => (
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
              {filtered.length === 0 && <span className="muted">No source matches</span>}
            </div>
          </nav>

          <div className="index-detail mined-body">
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
                {shown.lines.slice(0, parts * LINES_PART).map((line) => (
                  <MinedLine
                    key={line.key}
                    line={line}
                    word={line.wordId === null ? null : (saved.words.get(line.wordId) ?? null)}
                    showSource={shown.source === null}
                    selected={line.key === chosen?.key}
                    hideEnglish={practising !== null}
                    onSelect={onSelect}
                    onOpenWord={onOpenRowWord}
                    onDelete={onDelete}
                  />
                ))}
              </ul>
              {rest > 0 && (
                <button className="button outline mined-more" onClick={() => setAsked(parts + 1)}>
                  Show {Math.min(LINES_PART, rest)} more
                </button>
              )}
            </section>

            {chosen && (
              <div className="mined-detail">
                <button ref={back} className="link mined-back" onClick={leaveLine}>
                  ← {shown.source ? shown.source.title : 'All lines'}
                </button>
                <SavedLineStudy
                  line={chosen}
                  word={chosen.wordId === null ? null : (saved.words.get(chosen.wordId) ?? null)}
                  source={shown.choice}
                  onOpenWord={openWord}
                  practising={practising}
                  onPractising={(pattern) => setRound(pattern ? { line: chosen.key, pattern } : null)}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Whether the chosen line is no longer saved at all (deleted, or a sync took it). */
export const isGone = (index: MinedIndex, key: string | null): boolean => key !== null && !index.all.some((line) => line.key === key);

/** What is said of a line that is gone, with the places to go on from. */
export function GoneLine({ index, lineKey, onChoose }: { index: MinedIndex; lineKey: string; onChoose: (id: string) => void }) {
  // A line's key starts with its source's id (savedLineKey); the longest wins where one address begins another.
  const own = index.groups
    .flatMap((g) => g.sources)
    .filter((s) => lineKey.startsWith(`${s.id}:`))
    .sort((a, b) => b.id.length - a.id.length)[0];
  return (
    <div role="status">
      <p>That line is no longer saved.</p>
      <p>
        {own && (
          <button className="button quiet small" onClick={() => onChoose(own.id)}>
            {own.title}
          </button>
        )}{' '}
        {index.all.length > 0 && (
          <button className="button quiet small" onClick={() => onChoose(ALL_LINES)}>
            All lines
          </button>
        )}
      </p>
    </div>
  );
}

/** "12 lines from 4 sources · 3 saved with a word". */
function lead(index: MinedIndex): string {
  return [`${countOf(index.all.length, 'line')} from ${countOf(index.sourceCount, 'source')}`, index.withWord > 0 && `${index.withWord} saved with a word`]
    .filter(Boolean)
    .join(' · ');
}

/** Where a line comes from and how: a place and what to press. The empty page shows it; later it is behind the `?`. */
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

export const MinedLine = memo(function MinedLine({
  line,
  word,
  showSource,
  selected,
  hideEnglish = false,
  onSelect,
  onOpenWord,
  onDelete,
}: {
  line: SavedLine;
  word: Word | null;
  showSource: boolean;
  selected: boolean;
  hideEnglish?: boolean;
  onSelect: (key: string) => void;
  onOpenWord: (wordId: number, lineKey: string) => void;
  onDelete: (key: string) => void;
}) {
  const ai = isAiTranslation(line.translationBy);
  const meta = [showSource && sourceTitle(line), lineTime(line.startMs)].filter(Boolean).join(' · ');
  return (
    <li className={`mined-line${selected ? ' chosen' : ''}`}>
      <button className="mined-line-main" data-focus={`line:${line.key}`} aria-current={selected || undefined} onClick={() => onSelect(line.key)}>
        <span className="mined-line-ja" lang="ja">
          {line.text}
        </span>
        {line.translation && !hideEnglish && (
          <span className="mined-line-en muted" title={ai ? '✦ AI translation; may be wrong' : undefined}>
            {ai && <span className="ai-mark">✦ </span>}
            {line.translation}
          </span>
        )}
        {meta && <span className="mined-line-meta muted">{meta}</span>}
      </button>
      <span className="mined-line-aside">
        {word && (
          <button className="mined-line-word" lang="ja" title="Open its word" onClick={() => onOpenWord(word.id, line.key)}>
            {word.word}
          </button>
        )}
        <ClipButton lineKey={line.key} />
        <SpeakButton text={line.text} label="Read the line aloud" />
        <button className="mined-line-delete" title="Delete line" aria-label="Delete line" onClick={() => onDelete(line.key)}>
          ×
        </button>
      </span>
    </li>
  );
});
