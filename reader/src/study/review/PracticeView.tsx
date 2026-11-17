import type { ReactNode } from 'react';

import { updateMixSettings } from '@/services/db/flashcards';
import { updateDrillSettings } from '@/services/db/drills';
import { updateUiSettings } from '@/services/db/settings';
import type { CustomList } from '@/types/kanji';
import { DRILL_DIFFICULTIES, MIX_EXTRA_LISTS_MAX, MIX_KIND_MAX, PRACTICE_ROUND_MAX, type DrillDifficulty, type MixSettings } from '@/types/review';

import { useDataStore } from '../dataStore';
import { navigate } from '../nav';
import { DRILLS, RoundHost, useRounds, type StartRound } from './rounds';

const DIFFICULTY_TEXT: Record<DrillDifficulty, string> = {
  easy: 'Easy · beginner words, a clue for each',
  normal: 'Normal · clues behind a hint',
  hard: 'Hard · no clues, lookalike choices',
};

/**
 * Practice (docs/pc-redesign.md 4): what can I practise? One plain table of the practice kinds, each row with its
 * options and its start. The queues are on Today; Writing progress and Cards due are in Stats.
 */
export function PracticeView() {
  return <RoundHost>{(start) => <PracticePage start={start} />}</RoundHost>;
}

function PracticePage({ start }: { start: StartRound }) {
  const changed = useDataStore((s) => s.changed);
  const rounds = useRounds(start);
  const { hub } = rounds;
  if (hub.state === 'loading') return <p className="muted">Counting today’s reviews…</p>;
  if (hub.state === 'failed') return <p className="error">{hub.message}</p>;
  const { mix, mixCounts, tricky, difficulty, slipping, canPractiseProduction } = hub.value;
  const { count, wordLists, reviewList, listChoice, setListChoice } = rounds;
  const save = (update: Promise<unknown>) => void update.then(changed);
  const setMix = (changes: Partial<MixSettings>) => save(updateMixSettings(changes));

  return (
    <div className="view practice">
      <header className="view-header">
        <h1>Practice</h1>
        <p className="muted">
          Extra rounds that do not use up today’s limits. A round holds{' '}
          <input
            className="pr-number"
            type="number"
            min={1}
            max={PRACTICE_ROUND_MAX}
            value={count}
            aria-label="Items in a practice round"
            onChange={(e) => {
              const n = Number(e.target.value);
              if (Number.isInteger(n) && n >= 1 && n <= PRACTICE_ROUND_MAX) save(updateUiSettings({ practiceCount: n }));
            }}
          />{' '}
          items.
        </p>
      </header>

      <section className="pr-group" aria-label="Cards and words">
        <h2 className="section-title">Cards and words</h2>
        <PracticeRow
          title="Mixed review"
          action={
            <button className="button outline" disabled={rounds.mixTotal === 0} onClick={rounds.startMix}>
              Start <kbd>X</kbd>
            </button>
          }
        >
          <p className="muted">Kanji and words from your lists as flashcards together: due first, then new (they count toward today’s new cards), then practice.</p>
          <div className="pr-mix">
            <MixKind label="Kanji" detail="started kanji" value={mix.kanji} ready={mixCounts.kanji} onChange={(n) => setMix({ kanji: n })} />
            <MixKind
              label="Verbs"
              value={mix.verbs}
              ready={mixCounts.verbs}
              onChange={(n) => setMix({ verbs: n })}
              list={mix.verbListId}
              lists={wordLists}
              onList={(id) => setMix({ verbListId: id })}
            />
            <MixKind
              label="Adjectives"
              value={mix.adjectives}
              ready={mixCounts.adjectives}
              onChange={(n) => setMix({ adjectives: n })}
              list={mix.adjectiveListId}
              lists={wordLists}
              onList={(id) => setMix({ adjectiveListId: id })}
            />
            {mix.extraLists.map((extra, index) => (
              <MixKind
                key={extra.listId}
                label={wordLists.find((l) => l.id === extra.listId)?.name ?? 'List'}
                detail="all its words"
                value={extra.count}
                ready={mixCounts.extras[index] ?? 0}
                onChange={(n) => setMix({ extraLists: mix.extraLists.map((e, i) => (i === index ? { ...e, count: n } : e)) })}
                onRemove={() => setMix({ extraLists: mix.extraLists.filter((_, i) => i !== index) })}
              />
            ))}
            {mix.extraLists.length < MIX_EXTRA_LISTS_MAX && wordLists.some((l) => !mix.extraLists.some((e) => e.listId === l.id)) ? (
              <select
                className="source-picker"
                value=""
                aria-label="Add a list to the mixed review"
                onChange={(e) => e.target.value && setMix({ extraLists: [...mix.extraLists, { listId: Number(e.target.value), count: 5 }] })}
              >
                <option value="">Add a list…</option>
                {wordLists
                  .filter((l) => !mix.extraLists.some((e) => e.listId === l.id))
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
              </select>
            ) : null}
          </div>
        </PracticeRow>

        <PracticeRow
          title="English → Japanese"
          action={
            <button className="button outline" disabled={!canPractiseProduction} onClick={rounds.startProduction}>
              Start <kbd>E</kbd>
            </button>
          }
        >
          <p className="muted">
            Say the word in Japanese from its meaning. Words you have read for a week or more, the weakest first: an extra review that does not use up today’s limits.
          </p>
        </PracticeRow>

        <PracticeRow
          title="A list’s words"
          action={
            <button className="button outline" disabled={reviewList === null} onClick={rounds.startList}>
              Start <kbd>V</kbd>
            </button>
          }
        >
          <p className="muted">Self-graded practice: what each word means and how it is read, or one of its forms.</p>
          {wordLists.length === 0 ? (
            <p className="muted">Lists with words show here: add course lists or import a word file in Lists.</p>
          ) : (
            <div className="pr-options">
              <select
                className="source-picker"
                aria-label="List to review"
                value={reviewList ?? ''}
                onChange={(e) => setListChoice((c) => ({ ...c, listId: Number(e.target.value) }))}
              >
                {wordLists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} · {l.wordCount} words
                  </option>
                ))}
              </select>
              <div className="segmented" role="radiogroup" aria-label="What to review">
                {(['meaning', 'forms'] as const).map((m) => (
                  <button
                    key={m}
                    role="radio"
                    aria-checked={listChoice.mode === m}
                    className={listChoice.mode === m ? 'on' : undefined}
                    onClick={() => setListChoice((c) => ({ ...c, mode: m }))}
                  >
                    {m === 'meaning' ? 'Meanings' : 'Forms'}
                  </button>
                ))}
              </div>
              <span className="muted">{count} words a round, picked at random</span>
            </div>
          )}
        </PracticeRow>

        {slipping > 0 && (
          <PracticeRow
            title="Keeps slipping"
            action={
              <button className="button outline" onClick={rounds.startSlipping}>
                Review
              </button>
            }
          >
            <p className="muted">
              {slipping} card{slipping === 1 ? '' : 's'} forgotten again and again. Their backs show your note to edit and what they get mixed up
              with. Due ones are rated as usual, the rest as practice.
            </p>
          </PracticeRow>
        )}
      </section>

      <section className="pr-group" aria-label="Drills">
        <div className="pr-group-head">
          <h2 className="section-title">Drills</h2>
          <div className="segmented" role="radiogroup" aria-label="Drill difficulty">
            {DRILL_DIFFICULTIES.map((level) => (
              <button
                key={level}
                role="radio"
                aria-checked={level === difficulty}
                className={level === difficulty ? 'on' : undefined}
                title={DIFFICULTY_TEXT[level]}
                onClick={() => save(updateDrillSettings({ difficulty: level }))}
              >
                {level[0].toUpperCase() + level.slice(1)}
              </button>
            ))}
          </div>
          <span className="muted">{DIFFICULTY_TEXT[difficulty]}</span>
        </div>
        {DRILLS.map((drill) => (
          <PracticeRow
            key={drill.id}
            title={drill.title}
            action={
              <button className="button outline" disabled={!rounds.canDrill(drill)} onClick={() => rounds.startDrill(drill.id)}>
                Start <kbd>{drill.key.toUpperCase()}</kbd>
              </button>
            }
          >
            <p className="muted">{rounds.canDrill(drill) ? drill.text : 'Start writing a few kanji first.'}</p>
          </PracticeRow>
        ))}
      </section>

      <section className="pr-group" aria-label="Tricky kanji">
        <h2 className="section-title">Writing</h2>
        <PracticeRow
          title="Tricky kanji"
          action={
            <button className="button outline" disabled={tricky.length === 0} onClick={rounds.startTricky}>
              Practise <kbd>T</kbd>
            </button>
          }
        >
          {tricky.length === 0 ? (
            <p className="muted">None right now: no kanji keeps slipping away.</p>
          ) : (
            <>
              <p className="muted">{tricky.length} kanji missed a few times while still new. A writing round of them, logged as practice.</p>
              <div className="tricky-grid">
                {tricky.slice(0, 16).map((k) => (
                  <button
                    key={k.id}
                    className="tricky-kanji"
                    lang="ja"
                    title={`${k.meanings[0] ?? ''} · missed ${k.misses}×`}
                    onClick={() => navigate({ section: 'kanji', literal: k.literal })}
                  >
                    {k.literal}
                  </button>
                ))}
              </div>
            </>
          )}
        </PracticeRow>
      </section>

      <p className="pr-keys muted">
        <kbd>Space</kbd> answer / reveal · <kbd>1</kbd>–<kbd>4</kbd> rate · <kbd>U</kbd> undo · <kbd>P</kbd> hear it · <kbd>F</kbd> furigana ·
        writing: <kbd>1</kbd> fail <kbd>3</kbd> pass <kbd>O</kbd> outline <kbd>R</kbd> stroke order <kbd>⌫</kbd> undo a stroke · <kbd>Esc</kbd> end
      </p>
    </div>
  );
}

/** One practice kind: its name, what it is and its options, and the one button that starts it, aligned in a column. */
function PracticeRow({ title, children, action }: { title: string; children: ReactNode; action: ReactNode }) {
  return (
    <div className="practice-row">
      <h3 className="pr-title">{title}</h3>
      <div className="pr-body">{children}</div>
      <div className="pr-action">{action}</div>
    </div>
  );
}

/** One kind of the mixed review: how many, from which list (verbs and adjectives), and how many there are now. */
function MixKind({
  label,
  detail,
  value,
  ready,
  onChange,
  list,
  lists,
  onList,
  onRemove,
}: {
  label: string;
  detail?: string;
  value: number;
  ready: number;
  onChange: (n: number) => void;
  list?: number | null;
  lists?: CustomList[];
  onList?: (id: number | null) => void;
  onRemove?: () => void;
}) {
  return (
    <div className="mix-kind">
      <span className="mix-label">{label}</span>
      <input
        type="number"
        min={0}
        max={MIX_KIND_MAX}
        value={value}
        aria-label={`${label} in a mixed review`}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isInteger(n) && n >= 0 && n <= MIX_KIND_MAX) onChange(n);
        }}
      />
      {lists && onList ? (
        <select className="source-picker" value={list ?? ''} aria-label={`${label} from`} onChange={(e) => onList(e.target.value ? Number(e.target.value) : null)}>
          <option value="">Pick a list…</option>
          {lists.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      ) : (
        <span className="muted">{detail}</span>
      )}
      <span className="muted mix-ready">{ready} ready</span>
      {onRemove ? (
        <button className="button quiet small" onClick={onRemove} aria-label={`Remove ${label} from the mixed review`}>
          ✕
        </button>
      ) : null}
    </div>
  );
}
