import { useCallback, useEffect, useState, type ReactNode } from 'react';

import type { PracticeItem } from '@/types/practice';
import { feedbackPhrase, sessionStamp, type Phrase } from '@/utils/encouragement';

import { speakJapanese } from '../../speech';
import { usePracticeWrites } from './practiceWrites';

/** One question of a choice drill: what is asked, four answers, and what to say or explain. */
export interface ChoiceQuestion {
  id: string;
  /** The question's text over the choices: "How is this word read?". */
  ask: string;
  /** The prompt, before and after answering (the answer side may add furigana, the meaning, the full sentence). */
  prompt: (answered: boolean) => ReactNode;
  choices: { key: string; label: ReactNode; detail?: (answered: boolean) => ReactNode }[];
  /** The right choice's key; `accepted` adds others that also count (a number's second reading). */
  answer: string;
  accepted?: string[];
  /** How a miss is listed in the summary. */
  missLabel: string;
  /** Said as the question shows (listening), and again on P. */
  speakOnShow?: string;
  /** Said once answered. */
  speakOnAnswer?: string;
  /** Shown once answered: the rule behind it. */
  explain?: ReactNode;
  /** The practice item asked: its answer is saved as Practice saves it (`practice_log`). */
  practice?: PracticeItem;
}

export type ChoiceStyle = 'kana' | 'kanji' | 'word';

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * A practice drill of four-choice questions for the keyboard (docs/pc-reader.md 4.9): 1-4 choose, Space or Enter
 * goes on, P hears it again, Esc ends. Practice, as on the phone: nothing is scheduled, each answer is kept in
 * `practice_log` (a study day; missed words come first next time). A short phrase after each answer, "N in a row",
 * and a hanko stamp at the end (KanjiApp's encouragement).
 */
export function ChoiceDrill({
  title,
  accent,
  load,
  emptyText,
  choiceStyle,
  onExit,
}: {
  title: string;
  accent: 'indigo' | 'sage' | 'amber';
  /** Loads a round; called again for "Another round". */
  load: () => Promise<ChoiceQuestion[]>;
  emptyText: string;
  choiceStyle: ChoiceStyle;
  onExit: () => void;
}) {
  const [questions, setQuestions] = useState<ChoiceQuestion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [right, setRight] = useState(0);
  const [missed, setMissed] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [burst, setBurst] = useState<{ phrase: Phrase; passed: boolean; n: number } | null>(null);
  const [combo, setCombo] = useState(0);
  const record = usePracticeWrites(setError);

  const start = useCallback(() => {
    setQuestions(null);
    setIndex(0);
    setChosen(null);
    setRight(0);
    setMissed([]);
    setDone(false);
    setCombo(0);
    setBurst(null);
    load().then(setQuestions, (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [load]);

  useEffect(start, [start]);

  const question = questions && !done ? questions[index] : undefined;
  const answered = chosen !== null;

  // A listening question speaks as it shows.
  useEffect(() => {
    if (question?.speakOnShow) void speakJapanese(question.speakOnShow);
  }, [question]);

  const choose = useCallback(
    (key: string) => {
      if (!question || chosen !== null) return;
      const correct = key === question.answer || (question.accepted?.includes(key) ?? false);
      setChosen(key);
      setBurst((b) => ({ phrase: feedbackPhrase(correct, (b?.n ?? 0) + 1), passed: correct, n: (b?.n ?? 0) + 1 }));
      setCombo((c) => (correct ? c + 1 : 0));
      if (correct) setRight((n) => n + 1);
      else setMissed((m) => [...m, question.missLabel]);
      if (question.speakOnAnswer) void speakJapanese(question.speakOnAnswer);
      if (question.practice) record(question.practice, { correct });
    },
    [question, chosen, record],
  );

  const next = useCallback(() => {
    if (!questions) return;
    setChosen(null);
    if (index + 1 >= questions.length) setDone(true);
    else setIndex(index + 1);
  }, [questions, index]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing || isTyping(event.target)) return;
      const k = event.key.toLowerCase();
      if (k === 'escape') return void (done ? onExit() : setDone(true));
      if (!question) return;
      if (k === 'p') return void speakJapanese(question.speakOnShow ?? question.speakOnAnswer ?? '');
      if (k === ' ' && answered) {
        event.preventDefault();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        return next();
      }
      const choice = question.choices[Number(k) - 1];
      if (choice && !answered) choose(choice.key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [question, answered, choose, next, done, onExit]);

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
  if (!questions) return <p className="muted">Picking questions…</p>;

  if (done || !question) {
    // Out of the questions answered: Esc can end a round early.
    const answeredCount = right + missed.length;
    const stamp = sessionStamp(right, answeredCount);
    return (
      <div className="view summary drill-summary">
        <header className="view-header">
          <p className="section-title">{title}</p>
          <h1>
            {questions.length === 0 ? 'Nothing to practise yet' : answeredCount === 0 ? 'Stopped before the first question' : `${right} / ${answeredCount} right`}
          </h1>
        </header>
        {stamp && (
          <p className="stamp" lang="ja" title={stamp.en}>
            {stamp.ja}
          </p>
        )}
        {questions.length === 0 ? (
          <p className="muted">{emptyText}</p>
        ) : answeredCount === 0 ? null : missed.length > 0 ? (
          <>
            <p className="muted">Worth another look:</p>
            <p className="drill-missed" lang="ja">
              {missed.join('　')}
            </p>
          </>
        ) : (
          <p className="muted">Every answer right.</p>
        )}
        <div className="keep-going">
          {questions.length > 0 && (
            <button className={`button ${accent}`} onClick={start}>
              Another round
            </button>
          )}
          <button className={`button${questions.length > 0 ? ' outline' : ''}`} onClick={onExit}>
            Done <kbd>Esc</kbd>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`session drill drill-${accent}`}>
      <div className="session-header">
        <span className="muted">
          {title} · {index + 1} / {questions.length}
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
      </div>
      <div className="drill-progress" aria-hidden="true">
        <span style={{ width: `${((index + (answered ? 1 : 0)) / questions.length) * 100}%` }} />
      </div>
      <div className="drill-body">
        <section className="card drill-prompt" lang="ja">
          {question.prompt(answered)}
          {answered && question.explain && <div className="drill-explain">{question.explain}</div>}
        </section>
        <section className="drill-side">
          <p className="drill-ask">{question.ask}</p>
          <div className={`drill-choices choices-${choiceStyle}`}>
            {question.choices.map((choice, i) => {
              const isAnswer = choice.key === question.answer || (question.accepted?.includes(choice.key) ?? false);
              const state = !answered ? '' : isAnswer ? ' right' : choice.key === chosen ? ' wrong' : ' faded';
              return (
                <button key={choice.key} className={`drill-choice${state}`} disabled={answered} onClick={() => choose(choice.key)}>
                  <kbd>{i + 1}</kbd>
                  <span className="choice-label" lang="ja">
                    {choice.label}
                  </span>
                  {choice.detail && <span className="choice-detail muted">{choice.detail(answered)}</span>}
                </button>
              );
            })}
          </div>
          <div className="drill-next">
            {answered ? (
              <button className={`button ${accent}`} onClick={next}>
                {index + 1 >= questions.length ? 'Finish' : 'Next'} <kbd>Space</kbd>
              </button>
            ) : (
              <span className="muted">
                Keys <kbd>1</kbd>–<kbd>{question.choices.length}</kbd>
                {question.speakOnShow ? (
                  <>
                    {' '}
                    · <kbd>P</kbd> hear it again
                  </>
                ) : null}
              </span>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
