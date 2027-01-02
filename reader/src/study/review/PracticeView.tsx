import type { ReactNode } from 'react';

import { updateDrillSettings } from '@/services/db/drills';
import { updateMixSettings } from '@/services/db/flashcards';
import { updateUiSettings } from '@/services/db/settings';
import { leitnerName, TROUBLE_MAX_BOX, TROUBLE_MIN_MISSES, type CustomList } from '@/types/kanji';
import { MIX_EXTRA_LISTS_MAX, MIX_KIND_MAX, PRACTICE_ROUND_MAX, type MixSettings, type PracticeSource } from '@/types/review';

import { InfoButton } from '../../ui/InfoButton';
import { useDataStore } from '../dataStore';
import { navigate } from '../nav';
import { useLoad } from '../useLoad';
import { DRILLS, loadHub, RoundHost, useRounds, type Hub, type Rounds, type StartRound } from './rounds';
import { PageHeader } from '../../ui/PageHeader';
import { Failed } from '../../ui/States';

/**
 * Practice (docs/pc-redesign.md 4): what can I practise? One plain table of the practice kinds, each row with its
 * options and its start. The queues are on Today; Writing progress and Cards due are in Stats.
 */
export function PracticeView() {
  return <RoundHost>{(start) => <PracticePage start={start} />}</RoundHost>;
}

function PracticePage({ start }: { start: StartRound }) {
  const rounds = useRounds(start, useLoad(() => loadHub()));
  const { hub } = rounds;
  if (hub.state === 'loading') return <p className="muted">Counting…</p>;
  if (hub.state === 'failed') return <Failed message={hub.message} onRetry={hub.retry} />;
  return <PracticeBoard hub={hub.value} rounds={rounds} />;
}

/** The activities once counted: cards and words in the main column, drills and writing beside it. */
export function PracticeBoard({ hub, rounds }: { hub: Hub; rounds: Rounds }) {
  const changed = useDataStore((s) => s.changed);
  const { mix, mixCounts, tricky, slipping, canPractiseProduction, drillSource } = hub;
  const { count, wordLists, reviewList, listChoice, setListChoice } = rounds;
  const save = (update: Promise<unknown>) => void update.then(changed);
  const setMix = (changes: Partial<MixSettings>) => save(updateMixSettings(changes));

  return (
    <div className="view practice">
      <PageHeader
        title="Practice"
        note={
          <>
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
            items a round · outside today’s limits
          </>
        }
      />

      <div className="columns">
        <div className="pr-column">
          <section className="pr-group" aria-label="Cards and words">
            <h2 className="section-title">Cards and words</h2>
            <PracticeRow
              title="Mixed review"
              why={rounds.mixTotal === 0 ? 'Nothing ready' : undefined}
              info="Due cards come first, then new ones (they count toward today’s new cards), then practice."
              action={
                <button className="button outline" disabled={rounds.mixTotal === 0} onClick={rounds.startMix}>
                  Start
                </button>
              }
            >
              <p className="muted">Kanji and list words together.</p>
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
              info="The weakest first. These are extra reviews, so they don’t use up today’s limits."
              action={
                <button className="button outline" disabled={!canPractiseProduction} onClick={rounds.startProduction}>
                  Start
                </button>
              }
            >
              <p className="muted">Say the word from its meaning. Words you have read for a week or more.</p>
              {!canPractiseProduction && <p className="pr-why">None ready yet</p>}
            </PracticeRow>

            <PracticeRow
              title="A list’s words"
              action={
                <button className="button outline" disabled={reviewList === null} onClick={rounds.startList}>
                  Start
                </button>
              }
            >
              <p className="muted">Graded by you.</p>
              {wordLists.length === 0 ? (
                <p className="muted">No lists with words yet: add one in Lists.</p>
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
                        {l.name} · {l.wordCount} {l.wordCount === 1 ? 'word' : 'words'}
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
                  <span className="muted">{count} random words a round</span>
                </div>
              )}
            </PracticeRow>

            {slipping > 0 && (
              <PracticeRow
                title="Keeps slipping"
                info="Their backs show your note and what they get mixed up with. Due cards are rated as usual, the rest as practice."
                action={
                  <button className="button outline" onClick={rounds.startSlipping}>
                    Review
                  </button>
                }
              >
                <p className="muted">
                  {slipping} card{slipping === 1 ? '' : 's'} forgotten again and again
                </p>
              </PracticeRow>
            )}
          </section>
        </div>
        <div className="pr-column">
          <section className="pr-group" aria-label="Drills">
            <div className="pr-group-head">
              <h2 className="section-title">Drills</h2>
              <DrillSourcePicker
                source={drillSource}
                lists={wordLists}
                onChange={(next) => save(updateDrillSettings({ source: next }))}
              />
            </div>
            {DRILLS.map((drill) => (
              <PracticeRow
                key={drill.id}
                title={drill.title}
                action={
                  <button className="button outline" disabled={!rounds.canDrill(drill)} onClick={() => rounds.startDrill(drill.id)}>
                    Start
                  </button>
                }
              >
                <p className="muted">{rounds.canDrill(drill) ? drill.text : 'Write a few kanji first.'}</p>
              </PracticeRow>
            ))}
          </section>

          <section className="pr-group" aria-label="Tricky kanji">
            <h2 className="section-title">Writing</h2>
            <PracticeRow
              title="Tricky kanji"
              info="A writing round of them, logged as practice."
              action={
                <button className="button outline" disabled={tricky.length === 0} onClick={rounds.startTricky}>
                  Practise
                </button>
              }
            >
              {tricky.length === 0 ? (
                <p className="muted">No tricky kanji right now</p>
              ) : (
                <>
                  <p className="muted">{tricky.length} kanji missed {TROUBLE_MIN_MISSES} or more times in {leitnerName(1)} or {leitnerName(TROUBLE_MAX_BOX)}</p>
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
        </div>
      </div>
    </div>
  );
}

const sourceValue = (source: PracticeSource): string =>
  source.kind === 'lists' ? `lists:${source.listIds.join(',')}` : source.kind;

function sourceFromValue(value: string): PracticeSource {
  if (value === 'started' || value === 'mine') return { kind: value };
  return { kind: 'lists', listIds: value.slice('lists:'.length).split(',').map(Number) };
}

/**
 * Where the drills take their words: the Practice sheet's source on the phone (the same setting). Several lists picked
 * on the phone show as one choice.
 */
function DrillSourcePicker({ source, lists, onChange }: { source: PracticeSource; lists: CustomList[]; onChange: (source: PracticeSource) => void }) {
  const several = source.kind === 'lists' && source.listIds.length > 1;
  return (
    <select className="source-picker" aria-label="Drill words from" value={sourceValue(source)} onChange={(e) => onChange(sourceFromValue(e.target.value))}>
      <option value="started">From started kanji</option>
      <option value="mine">From My words</option>
      {several && <option value={sourceValue(source)}>From {source.listIds.length} lists</option>}
      {lists.map((l) => (
        <option key={l.id} value={sourceValue({ kind: 'lists', listIds: [l.id] })}>
          From {l.name}
        </option>
      ))}
    </select>
  );
}

/** One practice kind: its name, what it is and its options, and the one button that starts it, aligned in a column. */
function PracticeRow({ title, info, why, children, action }: { title: string; info?: string; why?: string; children: ReactNode; action: ReactNode }) {
  return (
    <div className="practice-row">
      <h3 className="pr-title">
        {title}
        {info && <InfoButton label={title}>{info}</InfoButton>}
      </h3>
      <div className="pr-action">{action}</div>
      <div className="pr-body">
        {why && <p className="pr-why">{why}</p>}
        {children}
      </div>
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
