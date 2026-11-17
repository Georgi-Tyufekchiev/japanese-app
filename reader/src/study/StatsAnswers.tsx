import { MEASURED_RETENTION_MIN } from '@/services/db/fsrsParameters';

import {
  KEEPING_UP_DAYS,
  minutesPhrase,
  NEXT_WORDS,
  percentOf,
  type KeepingUpAnswer,
  type KnowAnswer,
  type StickingAnswer,
  type StickingKind,
} from '../stats/answers';
import { KIND_NAMES, KINDS, type Insights } from '../stats/insights';
import { navigate } from './nav';

export interface Answers {
  know: KnowAnswer | null;
  sticking: StickingAnswer | null;
  keeping: KeepingUpAnswer;
}

const PLAIN: Record<StickingKind, string> = {
  word: 'word cards',
  kanji: 'kanji cards',
  writing: 'writing',
  production: 'English → Japanese cards',
};

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/**
 * The top of Stats (docs/pc-redesign.md 3, P7): three plain answers, the first one larger. How much of what I watch do
 * I know (with the ten words to learn next, each opening in Words), is it sticking, am I keeping up. The graphs are
 * below; nothing here is a box, a hairline closes the block.
 */
export function StatsAnswers({ answers, insights }: { answers: Answers; insights: Insights }) {
  return (
    <section className="st-answers" aria-label="Is this working?">
      <KnowBlock know={answers.know} />
      <StickingBlock sticking={answers.sticking} insights={insights} />
      <KeepingBlock keeping={answers.keeping} />
    </section>
  );
}

function KnowBlock({ know }: { know: KnowAnswer | null }) {
  if (!know) {
    return (
      <div className="st-answer st-answer-lead">
        <h2 className="st-q">How much of what I watch do I know?</h2>
        <p className="st-a st-a-quiet">Nothing watched yet</p>
        <p className="st-d">
          Watch something with the overlay on, or open a song's lyrics, and this shows how much of it you know and which
          words would help most.
        </p>
      </div>
    );
  }
  const count = know.next.length;
  return (
    <div className="st-answer st-answer-lead">
      <h2 className="st-q">How much of what I watch do I know?</h2>
      <p className="st-a">
        <span className="st-num">{percentOf(know.now)}</span> now
        {count > 0 && (
          <>
            {' '}
            · <span className="st-num">{percentOf(know.withNext)}</span> with the next {count} {count === 1 ? 'word' : 'words'}
          </>
        )}
      </p>
      <p className="st-d">
        Of the {know.total.toLocaleString('en-GB')} words that came up in your videos and songs, each counted every time it
        came up.{' '}
        {count > 0 ? `The ${count === NEXT_WORDS ? 'ten' : count} met most often that you do not know yet:` : 'You know all of them.'}
      </p>
      {count > 0 && (
        <ul className="st-next" aria-label="Words to learn next">
          {know.next.map(({ word, lines }) => (
            <li key={word.id}>
              <button
                type="button"
                className="st-next-word"
                lang="ja"
                title={`Open ${word.word} in Words`}
                onClick={() => navigate({ section: 'words', wordId: word.id })}
              >
                {word.word}
              </button>
              <span className="st-next-count">{lines}×</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StickingBlock({ sticking, insights }: { sticking: StickingAnswer | null; insights: Insights }) {
  if (!sticking) {
    return (
      <div className="st-answer">
        <h2 className="st-q">Is it sticking?</h2>
        <p className="st-a st-a-quiet">Too early to say</p>
        <p className="st-d">
          Once a kind of review has {MEASURED_RETENTION_MIN} reviews in the last 90 days, this compares how much you
          remembered with what the schedule expected. Counted so far:{' '}
          {KINDS.map((kind) => `${KIND_NAMES[kind]} ${insights.calibration[kind].counted}`).join(' · ')}.
        </p>
      </div>
    );
  }
  const yes = sticking.verdict !== 'optimistic';
  const note =
    sticking.verdict === 'close'
      ? `The schedule expected ${percentOf(sticking.expected)}, which matches what you remember.`
      : sticking.verdict === 'cautious'
        ? `The schedule expected ${percentOf(sticking.expected)}, so a lower target retention would save reviews.`
        : `The schedule expected ${percentOf(sticking.expected)}. A higher target retention or optimized parameters would bring reviews back sooner.`;
  return (
    <div className="st-answer">
      <h2 className="st-q">Is it sticking?</h2>
      <p className="st-a">
        <span className={yes ? 'st-yes' : 'st-not'}>{yes ? 'Yes.' : 'Not quite.'}</span>{' '}
        <span className="st-num">{percentOf(sticking.remembered)}</span> of {PLAIN[sticking.kind]} remembered
      </p>
      <p className="st-d">
        {note}{' '}
        {sticking.others.map((o) => (
          <span key={o.kind}>
            {KIND_NAMES[o.kind]}: <strong>{percentOf(o.remembered)}</strong> remembered ({percentOf(o.expected)} expected).{' '}
          </span>
        ))}
        The last 90 days, {plural(sticking.counted, 'review', 'reviews')}.
      </p>
    </div>
  );
}

function KeepingBlock({ keeping }: { keeping: KeepingUpAnswer }) {
  const headline = {
    yes: 'Yes.',
    partly: 'Partly.',
    no: 'Not lately.',
    none: 'No reviews yet',
  }[keeping.verdict];
  const today =
    keeping.leftToday > 0
      ? `${keeping.leftToday} left to review today, ${minutesPhrase(keeping.minutesToday)}.`
      : 'Nothing left to review today.';
  const { ahead } = keeping;
  const next = ahead
    ? `The next two weeks hold ${ahead.minutesPerDay !== null ? `${minutesPhrase(ahead.minutesPerDay)} a day (` : ''}${
        ahead.min === ahead.max ? `${ahead.min} reviews` : `${ahead.min} to ${ahead.max} reviews`
      }${ahead.minutesPerDay !== null ? ')' : ' a day'}.`
    : 'Nothing is scheduled for the next two weeks.';
  return (
    <div className="st-answer">
      <h2 className="st-q">Am I keeping up?</h2>
      <p className="st-a">
        <span className={keeping.verdict === 'yes' ? 'st-yes' : keeping.verdict === 'none' ? 'st-quiet' : 'st-not'}>{headline}</span>
        {keeping.verdict !== 'none' && (
          <>
            {' '}
            Reviews on <span className="st-num">{keeping.days}</span> of the last {KEEPING_UP_DAYS} days
          </>
        )}
      </p>
      <p className="st-d">
        {keeping.verdict === 'none' && 'Review on the tablet and sync, or start a round on Today, and this fills in. '}
        {today} {next}
        {keeping.streak > 0 && ` Streak ${plural(keeping.streak, 'day', 'days')}.`}
      </p>
    </div>
  );
}
