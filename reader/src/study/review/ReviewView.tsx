import { useState } from 'react';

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

function Decks({ onStart, onWrite }: { onStart: (start: SessionStart) => void; onWrite: (start: WritingStart) => void }) {
  const decks = useLoad(loadDecks);
  if (decks.state === 'loading') return <p className="muted">Counting today’s reviews…</p>;
  if (decks.state === 'failed') return <p className="error">{decks.message}</p>;
  const { main, mine, writing, practice, practiceCount, forecast } = decks.value;

  return (
    <div className="view">
      <header className="view-header">
        <h1>Review</h1>
        <p className="muted">Today's writing and flashcards, from the same queues as KanjiApp.</p>
      </header>
      <div className="decks">
        <DeckTile
          title="Writing"
          detail="With the pen, from memory."
          counts={writing}
          accent="indigo"
          canPractise={practice.writing}
          onStart={() => onWrite({ kind: 'today' })}
          onPractise={() => onWrite({ kind: 'practice', count: practiceCount })}
        />
        <DeckTile
          title="Flashcards"
          detail="Started kanji and the words made of them."
          counts={main}
          canPractise={practice.main}
          onStart={() => onStart({ deck: 'main', kind: 'today' })}
          onPractise={() => onStart({ deck: 'main', kind: 'practice', count: practiceCount })}
        />
        <DeckTile
          title="My words"
          detail="Words you picked, with their own daily limit."
          counts={mine}
          canPractise={practice.mine}
          onStart={() => onStart({ deck: 'mine', kind: 'today' })}
          onPractise={() => onStart({ deck: 'mine', kind: 'practice', count: practiceCount })}
        />
      </div>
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

function DeckTile({
  title,
  detail,
  counts,
  accent = 'sage',
  canPractise,
  onStart,
  onPractise,
}: {
  title: string;
  detail: string;
  counts: { due: number; fresh: number };
  /** Indigo for writing, sage for flashcards, as in KanjiApp. */
  accent?: 'indigo' | 'sage';
  canPractise: boolean;
  onStart: () => void;
  onPractise: () => void;
}) {
  const left = counts.due + counts.fresh;
  return (
    <section className={`card deck deck-${accent}`}>
      <h2 className="section-title">{title}</h2>
      <p className="deck-count">{left}</p>
      <p className="muted">
        {counts.due} due · {counts.fresh} new. {detail}
      </p>
      <div>
        {left > 0 ? (
          <button className={`button ${accent}`} onClick={onStart}>
            Review · {left}
          </button>
        ) : canPractise ? (
          <button className="button outline" onClick={onPractise}>
            Practice
          </button>
        ) : (
          <span className="muted">All done for today.</span>
        )}
      </div>
    </section>
  );
}
