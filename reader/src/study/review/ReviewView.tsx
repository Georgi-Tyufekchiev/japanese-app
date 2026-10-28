import { useEffect, useState } from 'react';

import { getFlashcardForecast, getFlashcardPracticeQueue } from '@/services/db/flashcards';
import { getWritingPracticeQueue, getWritingSettings } from '@/services/db/writing';
import { getUiSettings } from '@/services/db/settings';
import { getTodayPlan } from '@/services/db/today';
import type { FlashcardDeck, ForecastDay } from '@/types/review';

import { Bars, dayLabel } from '../../ui/Bars';
import { useLoad } from '../useLoad';
import { FlashcardSession, type SessionStart } from './FlashcardSession';
import { WritingSession, type WritingStart } from './WritingSession';

interface Decks {
  main: { due: number; fresh: number };
  mine: { due: number; fresh: number };
  writing: { due: number; fresh: number };
  practice: Record<FlashcardDeck | 'writing', boolean>;
  practiceCount: number;
  forecast: ForecastDay[];
}

async function loadDecks(): Promise<Decks> {
  const now = new Date();
  const [plan, ui, writing, mainPractice, minePractice, forecast] = await Promise.all([
    getTodayPlan(now),
    getUiSettings(),
    getWritingSettings(),
    getFlashcardPracticeQueue([], 1, now, 'main'),
    getFlashcardPracticeQueue([], 1, now, 'mine'),
    getFlashcardForecast(7, now),
  ]);
  const writingPractice = await getWritingPracticeQueue(writing.source, [], 1);
  return {
    main: plan.flashcards,
    mine: plan.myWords,
    writing: plan.writing,
    practice: { main: mainPractice.length > 0, mine: minePractice.length > 0, writing: writingPractice.length > 0 },
    practiceCount: ui.practiceCount,
    forecast,
  };
}

type Running = { kind: 'cards'; start: SessionStart } | { kind: 'writing'; start: WritingStart };

/**
 * Review (docs/pc-reader.md 4.9): today's writing with the pen, and today's flashcards in both decks on the
 * keyboard, from the same queues as KanjiApp.
 */
export function ReviewView() {
  const [running, setRunning] = useState<Running | null>(null);
  const exit = () => setRunning(null);
  if (running?.kind === 'cards') return <FlashcardSession start={running.start} onExit={exit} />;
  if (running?.kind === 'writing') return <WritingSession start={running.start} onExit={exit} />;
  return (
    <Decks
      onStart={(start) => setRunning({ kind: 'cards', start })}
      onWrite={(start) => setRunning({ kind: 'writing', start })}
    />
  );
}

interface Row {
  key: 'w' | 'f' | 'm';
  title: string;
  detail: string;
  counts: { due: number; fresh: number };
  accent: 'indigo' | 'sage';
  canPractise: boolean;
  start: () => void;
  practise: () => void;
}

function Decks({ onStart, onWrite }: { onStart: (start: SessionStart) => void; onWrite: (start: WritingStart) => void }) {
  const decks = useLoad(loadDecks);
  const ready = decks.state === 'ready' ? decks.value : null;
  const rows: Row[] = ready
    ? [
        {
          key: 'w',
          title: 'Writing',
          detail: 'With the pen, from memory',
          counts: ready.writing,
          accent: 'indigo',
          canPractise: ready.practice.writing,
          start: () => onWrite({ kind: 'today' }),
          practise: () => onWrite({ kind: 'practice', count: ready.practiceCount }),
        },
        {
          key: 'f',
          title: 'Flashcards',
          detail: 'Started kanji and the words made of them',
          counts: ready.main,
          accent: 'sage',
          canPractise: ready.practice.main,
          start: () => onStart({ deck: 'main', kind: 'today' }),
          practise: () => onStart({ deck: 'main', kind: 'practice', count: ready.practiceCount }),
        },
        {
          key: 'm',
          title: 'My words',
          detail: 'Words you picked, with their own daily limit',
          counts: ready.mine,
          accent: 'sage',
          canPractise: ready.practice.mine,
          start: () => onStart({ deck: 'mine', kind: 'today' }),
          practise: () => onStart({ deck: 'mine', kind: 'practice', count: ready.practiceCount }),
        },
      ]
    : [];

  // W, F, M start a queue (its practice when nothing is left), as the keys next to each say.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.ctrlKey || event.altKey || event.metaKey || target?.closest('input, textarea, select')) return;
      const row = rows.find((r) => r.key === event.key.toLowerCase());
      if (!row) return;
      if (row.counts.due + row.counts.fresh > 0) row.start();
      else if (row.canPractise) row.practise();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (decks.state === 'loading') return <p className="muted">Counting today’s reviews…</p>;
  if (decks.state === 'failed') return <p className="error">{decks.message}</p>;
  const { forecast } = decks.value;

  return (
    <div className="view">
      <header className="view-header">
        <h1>Review</h1>
        <p className="muted">Today's writing and flashcards, from the same queues as KanjiApp.</p>
      </header>
      <section className="card queue">
        <table className="queue-table">
          <thead>
            <tr>
              <th>Queue</th>
              <th>Due</th>
              <th>New</th>
              <th>Left today</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const left = row.counts.due + row.counts.fresh;
              return (
                <tr key={row.key} className={`deck deck-${row.accent}`}>
                  <td>
                    <span className="queue-title">{row.title}</span>
                    <span className="muted queue-detail">{row.detail}</span>
                  </td>
                  <td className="queue-number">{row.counts.due}</td>
                  <td className="queue-number">{row.counts.fresh}</td>
                  <td className={`queue-number queue-left ${row.accent}-text`}>{left}</td>
                  <td className="queue-action">
                    {left > 0 ? (
                      <button className={`button ${row.accent}`} onClick={row.start}>
                        Review <kbd>{row.key.toUpperCase()}</kbd>
                      </button>
                    ) : row.canPractise ? (
                      <button className="button outline" onClick={row.practise}>
                        Practice <kbd>{row.key.toUpperCase()}</kbd>
                      </button>
                    ) : (
                      <span className="muted">All done for today</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <div className="progress-row">
        <section className="card">
          <h2 className="section-title">Cards due this week</h2>
          <Bars bars={forecast.map((day) => ({ key: day.date, label: dayLabel(day.date), value: day.count }))} />
        </section>
        <section className="card keys-help">
          <h2 className="section-title">Keys</h2>
          <p>
            <kbd>Space</kbd> show the answer / reveal · <kbd>1</kbd>–<kbd>4</kbd> rate · <kbd>U</kbd> undo the last rating
          </p>
          <p>
            Writing: <kbd>1</kbd> fail · <kbd>3</kbd> pass · <kbd>O</kbd> outline · <kbd>R</kbd> stroke order · <kbd>⌫</kbd>{' '}
            undo a stroke
          </p>
          <p>
            <kbd>P</kbd> hear it · <kbd>F</kbd> furigana hint · <kbd>Esc</kbd> end
          </p>
        </section>
      </div>
    </div>
  );
}
