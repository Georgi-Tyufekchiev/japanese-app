import { useCallback, useEffect, useState } from 'react';

import { getCompoundDrill, getDrillSettings } from '@/services/db/drills';
import { setLeitnerStatus } from '@/services/db/writing';
import { leitnerName } from '@/types/kanji';
import type { CompoundItem, DrillDifficulty } from '@/types/review';
import { compoundSteps, kanjiReadingInWord } from '@/utils/drills';
import { feedbackPhrase, sessionStamp, type Phrase } from '@/utils/encouragement';

import { useBoardSize } from '../../ink/useBoardSize';
import { WritingBoard } from '../../ink/WritingBoard';
import { holdLinkSync } from '../../link/hold';
import { speakJapanese } from '../../speech';
import { SpeakButton } from '../../ui/SpeakButton';
import { WordRuby } from '../../ui/WordRuby';
import { useDataStore } from '../dataStore';
import { useInSession } from '../shop/shopUi';

/** Words per round, as on the phone. */
const WORDS = 8;
/** Room around the canvas: the header, the board's tools and the margins. */
const CHROME_HEIGHT = 200;

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * Compounds (KanjiApp's drill, app/drills/compounds.tsx), with the pen: write a word of kanji you have started,
 * one kanji at a time, from its reading and meaning. A miss puts that kanji back to Starting (a memory typical of
 * the box, not logged); a pass changes nothing, so the drill never skips a scheduled review. The clue (the hidden
 * kanji's reading and meaning) shows on Easy, behind H on Normal, never on Hard. Space reveals, 1 / 3 grade.
 */
export function CompoundDrill({ onExit }: { onExit: () => void }) {
  // A link sync from KanjiApp waits until this session ends: a miss sets the box mid-round (the phone's holdSync).
  useEffect(() => holdLinkSync(), []);
  // A session holds the coin badge still and ends any preview (docs/pc-shop.md 1, 3).
  useInSession();
  const changed = useDataStore((s) => s.changed);
  const [items, setItems] = useState<CompoundItem[] | null>(null);
  const [difficulty, setDifficulty] = useState<DrillDifficulty>('easy');
  const [error, setError] = useState<string | null>(null);
  const [wordIndex, setWordIndex] = useState(0);
  // Each written kanji's result, by its position in the word.
  const [results, setResults] = useState<Map<number, boolean>>(new Map());
  const [revealed, setRevealed] = useState(false);
  const [hint, setHint] = useState(false);
  const [score, setScore] = useState({ right: 0, total: 0 });
  const [missed, setMissed] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [burst, setBurst] = useState<{ phrase: Phrase; passed: boolean; n: number } | null>(null);
  const [combo, setCombo] = useState(0);

  const start = useCallback(() => {
    setItems(null);
    setWordIndex(0);
    setResults(new Map());
    setRevealed(false);
    setHint(false);
    setScore({ right: 0, total: 0 });
    setMissed([]);
    setDone(false);
    setCombo(0);
    setBurst(null);
    getDrillSettings()
      .then(async (settings) => {
        setDifficulty(settings.difficulty);
        setItems(await getCompoundDrill(WORDS, settings.difficulty));
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  useEffect(start, [start]);

  const item = items && !done ? items[wordIndex] : undefined;
  const steps = item ? (compoundSteps(item.word.word, new Set(item.kanji.map((k) => k.literal))) ?? []) : [];
  // The next kanji to write; -1 once the whole word is written.
  const current = steps.findIndex((step, i) => step.write && !results.has(i));
  const kanji = current >= 0 ? item?.kanji.find((k) => k.literal === steps[current].char) : undefined;
  const wordDone = item !== undefined && current === -1;
  const { area, size } = useBoardSize(CHROME_HEIGHT, [item?.word.id, done]);

  // The word is said as it comes up, and again once written.
  useEffect(() => {
    if (item) void speakJapanese(item.word.reading);
  }, [item]);

  const grade = useCallback(
    async (passed: boolean) => {
      if (!kanji || !revealed) return;
      if (!passed) {
        setMissed((m) => (m.includes(kanji.literal) ? m : [...m, kanji.literal]));
        if (kanji.leitnerBox !== 1) {
          try {
            await setLeitnerStatus(kanji.id, 1);
            changed();
          } catch (e) {
            setError(`Progress couldn't be saved: ${e instanceof Error ? e.message : String(e)}`);
          }
        }
      }
      setResults((r) => new Map(r).set(current, passed));
      setRevealed(false);
      setHint(false);
      setBurst((b) => ({ phrase: feedbackPhrase(passed, (b?.n ?? 0) + 1), passed, n: (b?.n ?? 0) + 1 }));
      setCombo((c) => (passed ? c + 1 : 0));
      setScore((s) => ({ right: s.right + (passed ? 1 : 0), total: s.total + 1 }));
    },
    [kanji, revealed, current, changed],
  );

  const nextWord = useCallback(() => {
    if (!items) return;
    setResults(new Map());
    if (wordIndex + 1 >= items.length) setDone(true);
    else setWordIndex(wordIndex + 1);
  }, [items, wordIndex]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || isTyping(event.target)) return;
      const k = event.key.toLowerCase();
      if (k === 'escape') return void (done ? onExit() : setDone(true));
      if (!item) return;
      if (k === ' ' || k === 'enter') {
        event.preventDefault();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        if (wordDone) return nextWord();
        if (!revealed) setRevealed(true);
        return;
      }
      if (k === 'h' && difficulty === 'normal') return setHint(true);
      if (k === 'p') return void speakJapanese(item.word.reading);
      if (revealed && (k === '1' || k === '3')) void grade(k === '3');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, wordDone, revealed, difficulty, grade, nextWord, done, onExit]);

  if (error) {
    return (
      <div className="view">
        <p className="error">{error}</p>
        <div>
          <button className="button" onClick={onExit}>
            Back
          </button>
        </div>
      </div>
    );
  }
  if (!items) return <p className="muted">Picking words…</p>;

  if (done || !item) {
    const stamp = sessionStamp(score.right, score.total);
    return (
      <div className="view summary drill-summary">
        <header className="view-header">
          <p className="section-title">Compounds</p>
          <h1>
            {items.length === 0 ? 'Nothing to practise yet' : score.total === 0 ? 'Stopped before the first kanji' : `${score.right} / ${score.total} kanji right`}
          </h1>
        </header>
        {stamp && (
          <p className="stamp" lang="ja" title={stamp.en}>
            {stamp.ja}
          </p>
        )}
        {items.length === 0 ? (
          <p className="muted">Compounds use words of two or more kanji you have started. Review some kanji first, then come back.</p>
        ) : missed.length > 0 ? (
          <>
            <p className="muted">Back to {leitnerName(1)}, to come up again soon:</p>
            <p className="drill-missed" lang="ja">
              {missed.join('　')}
            </p>
          </>
        ) : score.total > 0 ? (
          <p className="muted">Every kanji right.</p>
        ) : null}
        <div className="keep-going">
          {items.length > 0 && (
            <button className="button indigo" onClick={start}>
              Another round
            </button>
          )}
          <button className="button outline" onClick={onExit}>
            Done <kbd>Esc</kbd>
          </button>
        </div>
      </div>
    );
  }

  const clue = kanji ? kanjiReadingInWord(item.word.furigana, kanji.literal) : null;
  const showClue = kanji && (difficulty === 'easy' || (difficulty === 'normal' && hint));

  return (
    <div className="session writing drill-indigo">
      <header className="session-header">
        <span className="muted">
          Compounds · word {wordIndex + 1} / {items.length}
        </span>
        {combo >= 3 && <span className="combo">{combo} in a row</span>}
        {burst && (
          <span key={burst.n} className={`burst ${burst.passed ? 'pass' : 'miss'}`} lang="ja" title={burst.phrase.en}>
            {burst.phrase.ja}
          </span>
        )}
        <button className="link" onClick={() => setDone(true)}>
          End (Esc)
        </button>
      </header>

      <div className="writing-layout">
        <aside className="card writing-prompt">
          <p className="writing-status">Write the word, one kanji at a time</p>
          <p className="compound-reading" lang="ja">
            {item.word.reading} <SpeakButton text={item.word.reading} label="Hear it again (P)" />
          </p>
          <p className="writing-meaning">{item.word.meaning}</p>
          <div className="compound-slots" lang="ja">
            {steps.map((step, i) =>
              step.write ? (
                <span
                  key={i}
                  className={`compound-slot${i === current ? ' current' : ''}${results.get(i) === true ? ' right' : results.get(i) === false ? ' wrong' : ''}`}
                >
                  {results.has(i) || (i === current && revealed) ? step.char : i === current ? '?' : ''}
                </span>
              ) : (
                <span key={i} className="compound-kana">
                  {step.char}
                </span>
              ),
            )}
          </div>
          {kanji &&
            (showClue ? (
              <p className="compound-clue">
                {clue && (
                  <span lang="ja" className="reading-on">
                    {clue}
                  </span>
                )}{' '}
                {kanji.meanings.slice(0, 3).join(', ')}
              </p>
            ) : difficulty === 'normal' ? (
              <button className="link" onClick={() => setHint(true)}>
                Hint <kbd>H</kbd>
              </button>
            ) : null)}
          {wordDone && (
            <div className="compound-done">
              <WordRuby segments={item.word.furigana} conjugation={item.word.conjugation} className="compound-word" />
            </div>
          )}
          <div className="writing-actions">
            {wordDone ? (
              <button className="button" onClick={nextWord}>
                {wordIndex + 1 >= items.length ? 'Finish' : 'Next word'} <kbd>Space</kbd>
              </button>
            ) : revealed ? (
              <div className="rate-bar boxed">
                <button className="rate-cell rate-again" onClick={() => void grade(false)}>
                  <span className="rate-cell-label">
                    <kbd>1</kbd> Missed
                  </span>
                  <span className="rate-cell-detail">back to {leitnerName(1)}</span>
                </button>
                <button className="rate-cell rate-good" onClick={() => void grade(true)}>
                  <span className="rate-cell-label">
                    <kbd>3</kbd> Right
                  </span>
                  <span className="rate-cell-detail">nothing changes</span>
                </button>
              </div>
            ) : (
              <button className="button" onClick={() => setRevealed(true)}>
                Reveal <kbd>Space</kbd>
              </button>
            )}
          </div>
        </aside>
        <div className="writing-canvas" ref={area}>
          {kanji && <WritingBoard key={`${item.word.id}:${current}`} strokePaths={kanji.strokePaths} size={size} revealed={revealed} />}
          {wordDone && (
            <p className="compound-written" lang="ja">
              {item.word.word}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
