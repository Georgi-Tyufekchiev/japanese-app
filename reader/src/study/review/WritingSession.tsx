import { useCallback, useEffect, useRef, useState } from 'react';

import { getKanjiDetails, getTroubleKanji } from '@/services/db/queries';
import { getUiSettings, updateUiSettings } from '@/services/db/settings';
import { RATING_LABELS } from '@/services/srs/fsrs';
import {
  getNewKanji,
  getUsableWritingSource,
  getWritingPracticeQueue,
  getWritingQueue,
  getWritingSettings,
  recordWritingReview,
  undoWritingReview,
} from '@/services/db/writing';
import { leitnerName, READING_TYPE_LABELS, type KanjiDetails, type KanjiSummary, type LeitnerBox, type LeitnerStatus } from '@/types/kanji';
import { EXTRA_NEW_KANJI, PRACTICE_ROUND_MAX, type WritingSettings, type WritingSource, type WritingUndo } from '@/types/review';
import { feedbackPhrase, sessionStamp, type Phrase } from '@/utils/encouragement';
import { withIntroductions, type Step } from '@/utils/introductions';
import { maskKanji, pickExampleWord, PROMPT_READINGS, spokenReadings } from '@/utils/reviewPrompt';

import { SESSION_CANVAS, useBoardSize } from '../../ink/useBoardSize';
import { WritingBoard } from '../../ink/WritingBoard';
import { speakAutomatically, speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { useDataStore } from '../dataStore';
import { holdLinkSync } from '../../link/hold';
import { PageHeader } from '../../ui/PageHeader';

/**
 * Today's kanji from the writing source, a practice round, new kanji past the daily limit, the kanji due outside
 * the source (graded as usual, the phone's `dueOnly`), or a practice round of the tricky kanji.
 */
export type WritingStart =
  | { kind: 'today' }
  | { kind: 'practice'; count: number }
  | { kind: 'new' }
  | { kind: 'dueElsewhere' }
  | { kind: 'tricky' };

/** Rounds logged as practice: they don't count as today's reviews and take no new-kanji allowance. */
export const isPracticeStart = (start: WritingStart) => start.kind === 'practice' || start.kind === 'tricky';

interface Graded {
  literal: string;
  passed: boolean;
  from: LeitnerStatus;
  to: LeitnerBox;
  interval?: number;
}

/** Room around the canvas: the header, the tools above it and the notes below. */
const CHROME_HEIGHT = 210;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

async function loadKanji(start: WritingStart, settings: WritingSettings, source: WritingSource, seen: number[]): Promise<KanjiSummary[]> {
  if (start.kind === 'practice') return getWritingPracticeQueue(source, seen, start.count);
  if (start.kind === 'new') return getNewKanji(source, EXTRA_NEW_KANJI);
  if (start.kind === 'tricky') return getTroubleKanji();
  if (start.kind === 'dueElsewhere') {
    const [all, inSource] = await Promise.all([getWritingQueue({ kind: 'all' }, 0), getWritingQueue(source, 0)]);
    const reached = new Set(inSource.due.map((k) => k.id));
    return all.due.filter((k) => !reached.has(k.id));
  }
  const queue = await getWritingQueue(source, settings.dailyNewLimit);
  return [...queue.due, ...queue.fresh];
}

function intervalText(days: number): string {
  if (days === 1) return 'tomorrow';
  if (days === 7) return 'in a week';
  return `in ${days} days`;
}

/** What happened to the kanji's box, and when it comes back; boxes by their names (docs/rules.md 5). */
function describeGraded(graded: Graded, practice: boolean): [string, string] {
  const where =
    graded.from === graded.to
      ? `Stays ${leitnerName(graded.to)}`
      : `${leitnerName(graded.from)} → ${leitnerName(graded.to)}`;
  return [practice ? `Practice · ${where}` : where, `Next review ${intervalText(graded.interval ?? 1)}`];
}

/**
 * A writing review for the pen (docs/pc-reader.md 4.9, 7.4): the canvas takes most of the screen and the prompt
 * sits beside it. KanjiApp's session (app/session.tsx): the prompt shows meaning, readings and a word with the
 * kanji hidden; Reveal puts the reference over the drawing; Pass or Fail is saved at once. New kanji are introduced
 * first (outline on, stroke order playing) and written from memory a few kanji later.
 */
export function WritingSession({ start, onExit }: { start: WritingStart; onExit: () => void }) {
  // A link sync from KanjiApp waits until this session ends (the phone's holdSync).
  useEffect(() => holdLinkSync(), []);
  const changed = useDataStore((s) => s.changed);
  const [running, setRunning] = useState(start);
  const [settings, setSettings] = useState<WritingSettings | null>(null);
  const [source, setSource] = useState<WritingSource>({ kind: 'all' });
  const [steps, setSteps] = useState<Step<KanjiSummary>[] | null>(null);
  const [index, setIndex] = useState(0);
  const [seen, setSeen] = useState<number[]>([]);
  const [details, setDetails] = useState<Map<string, KanjiDetails>>(new Map());
  const [revealed, setRevealed] = useState(false);
  const [hintUsed, setHintUsed] = useState(false);
  const [drawn, setDrawn] = useState(0);
  const [graded, setGraded] = useState<Graded | null>(null);
  const [results, setResults] = useState<Graded[]>([]);
  // One per grade, newest last: U takes the last back and returns to that kanji, revealed, to grade again.
  const [undoable, setUndoable] = useState<{ undo: WritingUndo; index: number; hintUsed: boolean }[]>([]);
  const [burst, setBurst] = useState<{ phrase: Phrase; passed: boolean; n: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ended, setEnded] = useState(false);
  const saving = useRef(false);
  const shownAt = useRef(Date.now());
  const requested = useRef(new Set<string>());

  const begin = useCallback((next: WritingStart, already: number[]) => {
    setRunning(next);
    setSteps(null);
    setEnded(false);
    void (async () => {
      const writing = await getWritingSettings();
      // The saved list by name; one that is gone is all kanji, as Today counts it.
      const usable = await getUsableWritingSource(writing.source);
      const kanji = await loadKanji(next, writing, usable, already);
      setSettings(writing);
      setSource(usable);
      setSeen([...already, ...kanji.map((k) => k.id)]);
      setSteps(withIntroductions(kanji, (k) => k.leitnerBox === null));
      setIndex(0);
      setResults([]);
      setGraded(null);
      setRevealed(false);
      setHintUsed(false);
      setDrawn(0);
    })().catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  useEffect(() => begin(start, []), [start, begin]);

  // The current kanji's details, and the next one's ahead of time.
  useEffect(() => {
    for (const { item } of steps?.slice(index, index + 2) ?? []) {
      if (requested.current.has(item.literal)) continue;
      requested.current.add(item.literal);
      getKanjiDetails(item.literal).then(
        (loaded) => loaded && setDetails((map) => new Map(map).set(item.literal, loaded)),
        () => requested.current.delete(item.literal),
      );
    }
  }, [steps, index]);

  const step = steps && !ended ? steps[index] : undefined;
  const item = step?.item;
  const intro = step?.intro ?? false;
  const kanji = item ? details.get(item.literal) : undefined;
  const practice = isPracticeStart(running);

  // Each step starts its own timer and says the readings.
  useEffect(() => {
    if (!kanji) return;
    shownAt.current = Date.now();
    speakAutomatically(spokenReadings(kanji));
  }, [kanji, index]);

  const advance = useCallback(() => {
    setGraded(null);
    setRevealed(false);
    setHintUsed(false);
    setDrawn(0);
    setIndex((i) => i + 1);
  }, []);

  const grade = useCallback(
    async (passed: boolean) => {
      if (!item || saving.current || graded) return;
      saving.current = true;
      try {
        const result = await recordWritingReview(item.id, passed, {
          durationMs: practice ? null : Date.now() - shownAt.current,
          hintUsed,
          practice,
        });
        const entry = { ...result, literal: item.literal, passed };
        setResults((r) => [...r, entry]);
        setUndoable((u) => [...u, { undo: result.undo, index, hintUsed }]);
        setBurst((b) => ({ phrase: feedbackPhrase(passed, (b?.n ?? 0) + 1), passed, n: (b?.n ?? 0) + 1 }));
        changed();
        if (settings?.autoAdvance) advance();
        else setGraded(entry);
      } catch (e) {
        setError(`This review couldn't be saved: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        saving.current = false;
      }
    },
    [item, graded, practice, hintUsed, changed, settings, advance, index],
  );

  const undo = useCallback(async () => {
    const last = undoable[undoable.length - 1];
    if (!last || saving.current) return;
    saving.current = true;
    try {
      await undoWritingReview(last.undo);
      setUndoable((u) => u.slice(0, -1));
      setResults((r) => r.slice(0, -1));
      setIndex(last.index);
      setEnded(false);
      setGraded(null);
      setRevealed(true);
      setHintUsed(last.hintUsed);
      setBurst(null);
      changed();
    } catch (e) {
      setError(`The review couldn't be taken back: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      saving.current = false;
    }
  }, [undoable, changed]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing || isTyping(event.target)) return;
      const key = event.key.toLowerCase();
      if (key === 'u') return void undo();
      if (!item || !kanji) return;
      if (key === 'escape') return setEnded(true);
      if (key === 'p') return void speakJapanese(spokenReadings(kanji));
      if (key === ' ') {
        event.preventDefault();
        // A button focused by a click would act on the same key too.
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        if (intro || graded) advance();
        else if (!revealed) setRevealed(true);
        return;
      }
      if (revealed && !graded && (key === '1' || key === '3')) void grade(key === '3');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, kanji, intro, graded, revealed, grade, advance, undo]);

  // The canvas fills the space beside the prompt, as large as the window allows.
  const { area, size } = useBoardSize(CHROME_HEIGHT, [steps], SESSION_CANVAS);

  if (error) {
    return (
      <div className="view">
        <p className="error">{error}</p>
        <div>
          <button className="button outline" onClick={onExit}>
            Back to Review
          </button>
        </div>
      </div>
    );
  }
  if (!steps) return <p className="muted">Getting the kanji…</p>;
  if (!item) {
    // Ended with Esc before the last kanji: those not written yet (each once) stay due.
    const done = new Set(results.map((r) => r.literal));
    const left = new Set((steps ?? []).slice(index).map((s) => s.item.literal).filter((literal) => !done.has(literal))).size;
    return (
      <WritingSummary
        running={running}
        results={results}
        left={left}
        seen={seen}
        settings={settings}
        source={source}
        onNext={(next) => begin(next, next === running ? seen.filter((id) => !(steps ?? []).slice(index).some((s) => s.item.id === id)) : seen)}
        onExit={onExit}
        onUndo={undoable.length > 0 ? () => void undo() : null}
      />
    );
  }

  const example = kanji ? pickExampleWord(kanji.words, kanji.literal) : null;
  const shown = revealed || intro;

  return (
    <div className="session writing">
      <header className="session-header">
        <span className="muted">
          {practice ? 'Practice · ' : 'Writing · '}
          {index + 1} / {steps.length}
        </span>
        {burst && (
          <span key={burst.n} className={`burst ${burst.passed ? 'pass' : 'miss'}`} lang="ja" title={burst.phrase.en}>
            {burst.phrase.ja}
          </span>
        )}
        <button className="link" onClick={() => setEnded(true)}>
          End (Esc)
        </button>
      </header>

      <div className="writing-layout">
        <aside className="card writing-prompt">
          {kanji ? (
            <>
              <div className="writing-details">
              <p className={`writing-status${item.leitnerBox === null ? ' new' : ''}`}>
                {intro
                  ? 'New kanji · meet it, then trace it'
                  : item.leitnerBox === null
                    ? 'New kanji · now from memory'
                    : leitnerName(item.leitnerBox)}
              </p>
              {/* Its place is held while hidden, so nothing under it moves on Reveal. */}
              <p className="writing-answer" lang="ja">
                {shown ? kanji.literal : null}
              </p>
              <p className="writing-meaning">{kanji.meanings.slice(0, 3).join(', ')}</p>
              {kanji.onyomi.length > 0 && (
                <p className="writing-reading">
                  <span className="muted">{READING_TYPE_LABELS.on}</span>{' '}
                  <span lang="ja" className="reading-on">
                    {kanji.onyomi.slice(0, PROMPT_READINGS).join('、')}
                  </span>
                </p>
              )}
              {kanji.kunyomi.length > 0 && (
                <p className="writing-reading">
                  <span className="muted">{READING_TYPE_LABELS.kun}</span>{' '}
                  <span lang="ja" className="reading-kun">
                    {kanji.kunyomi.slice(0, PROMPT_READINGS).join('、')}
                  </span>
                </p>
              )}
              <p>
                <SpeakButton text={spokenReadings(kanji)} label="Say the readings again (P)" />
              </p>
              {example && (
                <div className="writing-example">
                  <RubyText segments={shown ? example.furigana : maskKanji(example.furigana, kanji.literal)} />
                  <p className="muted">{example.meaning}</p>
                </div>
              )}
              {shown && kanji.note && <p className="card-note">{kanji.note}</p>}
              </div>

              <div className="writing-actions">
                {intro ? (
                  <>
                    <p className="muted">Trace it over the outline. It comes back in a few kanji, to write from memory.</p>
                    <button className="button" onClick={advance}>
                      Got it <kbd>Space</kbd>
                    </button>
                  </>
                ) : graded ? (
                  <>
                    <p className={graded.passed ? 'sage-text' : 'error'}>
                      {describeGraded(graded, practice)[0]}
                      <br />
                      <span className="muted">{describeGraded(graded, practice)[1]}</span>
                    </p>
                    <button className="button" onClick={advance}>
                      {index + 1 >= steps.length ? 'Finish' : 'Next'} <kbd>Space</kbd>
                    </button>
                    <button className="link" onClick={() => void undo()}>
                      Undo this grade <kbd>U</kbd>
                    </button>
                  </>
                ) : revealed ? (
                  <>
                    <p className="muted">
                      {[
                        'Did you write it correctly, in the right order?',
                        drawn !== kanji.strokeCount ? `You drew ${drawn} of ${kanji.strokeCount} strokes.` : null,
                        hintUsed ? 'You used a hint.' : null,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                    </p>
                    <div className="rate-bar boxed">
                      <button className="rate-cell rate-again" onClick={() => void grade(false)}>
                        <span className="rate-cell-label">
                          <kbd>1</kbd> Fail
                        </span>
                        <span className="rate-cell-detail">due again tomorrow</span>
                      </button>
                      <button className="rate-cell rate-good" onClick={() => void grade(true)}>
                        <span className="rate-cell-label">
                          <kbd>3</kbd> Pass
                        </span>
                        <span className="rate-cell-detail">{hintUsed ? `with a hint: counts as ${RATING_LABELS.hard}` : 'from memory'}</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <button className="button" onClick={() => setRevealed(true)}>
                    Reveal <kbd>Space</kbd>
                  </button>
                )}
              </div>
            </>
          ) : (
            <p className="muted">Loading…</p>
          )}
        </aside>
        <div className="writing-canvas" ref={area}>
          {kanji && (
            <WritingBoard
              key={`${kanji.literal}:${index}`}
              strokePaths={kanji.strokePaths}
              size={size}
              revealed={revealed}
              introduce={intro}
              strokeFeedback={settings?.strokeFeedback ?? true}
              onHint={() => !revealed && setHintUsed(true)}
              onDrawnCountChange={setDrawn}
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** The end of a round: each kanji passed or missed, and ways to keep going, as on the phone. */
function WritingSummary({
  running,
  results,
  left,
  seen,
  settings,
  source,
  onNext,
  onExit,
  onUndo,
}: {
  running: WritingStart;
  results: Graded[];
  left: number;
  seen: number[];
  settings: WritingSettings | null;
  /** The writing source the session used (`getUsableWritingSource`). */
  source: WritingSource;
  onNext: (next: WritingStart) => void;
  onExit: () => void;
  /** Takes the last grade back (U), when there is one. */
  onUndo: (() => void) | null;
}) {
  const passed = results.filter((r) => r.passed).length;
  const stamp = sessionStamp(passed, results.length);
  const [extras, setExtras] = useState<{ practice: boolean; fresh: boolean } | null>(null);
  const [count, setCount] = useState<number | null>(null);
  const practiceRound = isPracticeStart(running);

  useEffect(() => {
    if (!settings) return;
    let active = true;
    void Promise.all([getWritingPracticeQueue(source, seen, 1), getNewKanji(source, 1), getUiSettings()]).then(
      ([practice, fresh, ui]) => {
        if (!active) return;
        setExtras({ practice: practice.length > 0, fresh: fresh.length > 0 });
        setCount(ui.practiceCount);
      },
    );
    return () => {
      active = false;
    };
  }, [settings, source, seen]);

  return (
    <div className="view summary">
      <PageHeader
        title={
          left > 0
            ? 'Stopped for now'
            : results.length === 0
            ? practiceRound
              ? 'Nothing to practise'
              : 'No kanji to write'
            : practiceRound
              ? 'Practice complete'
              : 'Writing complete'
        }
      />
      {stamp && (
        <p className="stamp" lang="ja" title={stamp.en}>
          {stamp.ja}
        </p>
      )}
      {left > 0 && (
        <p className="muted">
          {left} kanji of this round {left === 1 ? 'is' : 'are'} still waiting; {practiceRound ? 'practise them any time.' : 'they stay due today.'}
        </p>
      )}
      {results.length > 0 ? (
        <div className="writing-results">
          {results.map((r, i) => (
            <span key={i} className={`writing-result ${r.passed ? 'pass' : 'miss'}`} lang="ja" title={leitnerName(r.to)}>
              {r.literal}
            </span>
          ))}
        </div>
      ) : left > 0 ? null : (
        <p className="muted">
          {practiceRound ? 'You have practised every kanji that isn’t due.' : 'Nothing is due and today’s new kanji are done.'}
        </p>
      )}
      {onUndo && (
        <div>
          <button className="link" onClick={onUndo}>
            Undo the last grade <kbd>U</kbd>
          </button>
        </div>
      )}
      <div className="keep-going">
        {left > 0 && (
          <button className="button indigo" onClick={() => onNext(running)}>
            Carry on · {left} left
          </button>
        )}
        {extras?.practice && count !== null && (
          <span className="practice-more">
            <button
              className="button outline"
              onClick={() => {
                void updateUiSettings({ practiceCount: count });
                onNext({ kind: 'practice', count });
              }}
            >
              Practice more
            </button>
            <input
              type="number"
              min={1}
              max={PRACTICE_ROUND_MAX}
              value={count}
              aria-label="Kanji in a practice round"
              onChange={(e) => setCount(Math.min(PRACTICE_ROUND_MAX, Math.max(1, Number(e.target.value) || 1)))}
            />
            <span className="muted">weakest first; a pass adds a little, a miss brings it back sooner</span>
          </span>
        )}
        {extras?.fresh && (
          <button className="button outline" onClick={() => onNext({ kind: 'new' })}>
            Learn {EXTRA_NEW_KANJI} more new kanji
          </button>
        )}
      </div>
      <div className="keep-going">
        <button className={`button${left > 0 ? ' outline' : ''}`} onClick={onExit}>
          Done
        </button>
      </div>
    </div>
  );
}
