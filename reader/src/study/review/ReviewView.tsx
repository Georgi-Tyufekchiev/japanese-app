import { useState } from 'react';

import { getFlashcardPracticeQueue } from '@/services/db/flashcards';
import { getUiSettings } from '@/services/db/settings';
import { getTodayPlan } from '@/services/db/today';
import type { FlashcardDeck } from '@/types/review';

import { useLoad } from '../useLoad';
import { FlashcardSession, type SessionStart } from './FlashcardSession';

interface Decks {
  main: { due: number; fresh: number };
  mine: { due: number; fresh: number };
  writing: { due: number; fresh: number };
  practice: Record<FlashcardDeck, boolean>;
  practiceCount: number;
}

async function loadDecks(): Promise<Decks> {
  const now = new Date();
  const [plan, ui, mainPractice, minePractice] = await Promise.all([
    getTodayPlan(now),
    getUiSettings(),
    getFlashcardPracticeQueue([], 1, now, 'main'),
    getFlashcardPracticeQueue([], 1, now, 'mine'),
  ]);
  return {
    main: plan.flashcards,
    mine: plan.myWords,
    writing: plan.writing,
    practice: { main: mainPractice.length > 0, mine: minePractice.length > 0 },
    practiceCount: ui.practiceCount,
  };
}

/**
 * Review: today's flashcards, in both decks, on the keyboard (docs/pc-reader.md 4.9). Writing with the pen comes
 * next; until then the tile says where it is done.
 */
export function ReviewView() {
  const [session, setSession] = useState<SessionStart | null>(null);
  if (session) return <FlashcardSession start={session} onExit={() => setSession(null)} />;
  return <Decks onStart={setSession} />;
}

function Decks({ onStart }: { onStart: (start: SessionStart) => void }) {
  const decks = useLoad(loadDecks);
  if (decks.state === 'loading') return <p className="muted">Counting today’s reviews…</p>;
  if (decks.state === 'failed') return <p className="error">{decks.message}</p>;
  const { main, mine, writing, practice, practiceCount } = decks.value;

  return (
    <div className="view">
      <header className="view-header">
        <h1>Review</h1>
        <p className="muted">Space shows the answer, 1–4 rate, U undoes, P plays the sound, Esc ends.</p>
      </header>
      <div className="decks">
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
        <section className="card deck deck-writing">
          <h2 className="section-title">Writing</h2>
          <p className="deck-count">{writing.due + writing.fresh}</p>
          <p className="muted">
            {writing.due} due · {writing.fresh} new. Writing with the pen comes to Onigi Reader next; until then, write
            on the phone.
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
  canPractise,
  onStart,
  onPractise,
}: {
  title: string;
  detail: string;
  counts: { due: number; fresh: number };
  canPractise: boolean;
  onStart: () => void;
  onPractise: () => void;
}) {
  const left = counts.due + counts.fresh;
  return (
    <section className="card deck">
      <h2 className="section-title">{title}</h2>
      <p className="deck-count">{left}</p>
      <p className="muted">
        {counts.due} due · {counts.fresh} new. {detail}
      </p>
      <div>
        {left > 0 ? (
          <button className="button sage" onClick={onStart}>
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
