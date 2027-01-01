import type { ReactNode } from 'react';

import { MEASURED_RETENTION_MIN } from '@/services/db/fsrsParameters';

import {
  KEEPING_UP_DAYS,
  KEEPING_UP_PARTLY,
  KEEPING_UP_YES,
  minutesPhrase,
  NEXT_WORDS,
  percentOf,
  type KeepingUpAnswer,
  type KnowAnswer,
  type StickingAnswer,
  type StickingKind,
} from '../stats/answers';
import { KIND_NAMES, KINDS, type Insights } from '../stats/insights';
import { InfoButton } from '../ui/InfoButton';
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

/** An answer's question, with its ? beside it when how to read the answer is worth saying. */
function Question({ children, info }: { children: string; info?: ReactNode }) {
  if (!info) return <h2 className="st-q">{children}</h2>;
  return (
    <div className="settings-heading">
      <h2 className="st-q">{children}</h2>
      <InfoButton label={children}>{info}</InfoButton>
    </div>
  );
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

/**
 * The top of Stats (docs/pc-redesign.md 3, P7): three plain answers, the first one larger. How much of what I watch do
 * I know (with the ten words to learn next, each opening in Words), is it sticking, am I keeping up. With nothing
 * watched yet the first is one quiet line under the other two. The graphs are below; nothing here is a box.
 */
export function StatsAnswers({ answers, insights }: { answers: Answers; insights: Insights }) {
  return (
    <section className={`st-answers${answers.know ? ' with-lead' : ''}`} aria-label="Is this working?">
      <KnowBlock know={answers.know} />
      <StickingBlock sticking={answers.sticking} insights={insights} />
      <KeepingBlock keeping={answers.keeping} />
    </section>
  );
}

function KnowBlock({ know }: { know: KnowAnswer | null }) {
  if (!know) {
    return (
      <div className="st-answer st-answer-empty">
        <Question>How much of what I watch do I know?</Question>
        <p className="st-a st-a-quiet">Nothing watched yet</p>
        <p className="st-d">Fills as you watch with the overlay on.</p>
      </div>
    );
  }
  const count = know.next.length;
  return (
    <div className="st-answer st-answer-lead">
      <Question info="Every word that came up in your videos and songs counts each time it came up, so common words weigh more.">
        How much of what I watch do I know?
      </Question>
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
        {know.total.toLocaleString('en-GB')} words came up.{' '}
        {count > 0 ? `Most often, not known yet${count === NEXT_WORDS ? '' : ` (${count})`}:` : 'You know all of them.'}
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
        <Question>Is it sticking?</Question>
        <p className="st-a st-a-quiet">Too early to say</p>
        <p className="st-d">
          Needs {MEASURED_RETENTION_MIN} reviews of a kind in 90 days. So far:{' '}
          {KINDS.map((kind) => `${KIND_NAMES[kind]} ${insights.calibration[kind].counted}`).join(' · ')}
        </p>
      </div>
    );
  }
  const yes = sticking.verdict !== 'optimistic';
  const note =
    sticking.verdict === 'close'
      ? `The schedule expected ${percentOf(sticking.expected)}: a match.`
      : sticking.verdict === 'cautious'
        ? `The schedule expected ${percentOf(sticking.expected)}. You remember more.`
        : `The schedule expected ${percentOf(sticking.expected)}. You remember less.`;
  return (
    <div className="st-answer">
      <Question info="Compares what you remembered with the chance the schedule gave, over the last 90 days. If you remember less, raise the target retention or optimize the parameters. If more, lower it to save reviews.">
        Is it sticking?
      </Question>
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
        Last 90 days · {plural(sticking.counted, 'review', 'reviews')}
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
      ? `${keeping.leftToday} left today, ${minutesPhrase(keeping.minutesToday)}.`
      : 'Nothing left today.';
  const { ahead } = keeping;
  const next = ahead
    ? `Next two weeks: ${ahead.minutesPerDay !== null ? `${minutesPhrase(ahead.minutesPerDay)} a day (` : ''}${
        ahead.min === ahead.max ? `${ahead.min} ${ahead.min === 1 ? 'review' : 'reviews'}` : `${ahead.min} to ${ahead.max} reviews`
      }${ahead.minutesPerDay !== null ? ')' : ' a day'}.`
    : 'Nothing scheduled for two weeks.';
  return (
    <div className="st-answer">
      <Question info={`Yes: reviews on ${KEEPING_UP_YES} or more of the last ${KEEPING_UP_DAYS} days. Partly: ${KEEPING_UP_PARTLY} or more.`}>Am I keeping up?</Question>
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
        {keeping.verdict === 'none' && 'Fills as you review. '}
        {today} {next}
        {keeping.streak > 0 && ` Streak ${plural(keeping.streak, 'day', 'days')}.`}
      </p>
    </div>
  );
}
