import { MEASURED_RETENTION_MIN } from '@/services/db/fsrsParameters';
import { calibrationVerdict, type Calibration } from '@/services/srs/calibration';

import { GAIN_STEPS, shareAfterLearning } from '../stats/coverage';
import { forecastMinutes, KIND_NAMES, KINDS, type Insights } from '../stats/insights';
import { sourceLabel } from '../stats/watchLog';
import { Bars, dayLabel, type Bar } from '../ui/Bars';
import { navigate } from './nav';
import { StatBlock } from './StatBlock';

const percent = (share: number | null) => (share === null ? '–' : `${Math.round(share * 100)}%`);

/**
 * What to learn next: the known share of the learner's videos and songs, what the next words would add, the words
 * (each opens in Words) and the share per video or song. The three answers on top of the page quote the same figures.
 */
export function CoverageSection({ insights }: { insights: Insights }) {
  const { coverage, titles, topWords } = insights;
  if (coverage.share === null) {
    return (
      <StatBlock title="What to learn next" className="st-wide">
        <p className="muted">
          Watch something with the overlay on, or open a song's lyrics, and this shows how much of its words you know and
          which unknown words would help most.
        </p>
      </StatBlock>
    );
  }
  return (
    <StatBlock title="What to learn next" className="st-wide">
      <div className="st-cols st-cols-coverage">
        <div className="st-stack">
          <div className="st-figures" aria-label="Coverage">
            <p>
              <span className="muted">Known in your videos and songs</span>
              <strong className="st-figure">{percent(coverage.share)}</strong>
              <span className="muted">of the words that came up ({coverage.lines} in all)</span>
            </p>
            {GAIN_STEPS.filter((n) => n <= coverage.gain.length).slice(0, 3).map((n) => (
              <p key={n}>
                <span className="muted">Learn {n} more words</span>
                <strong className="st-figure">{percent(shareAfterLearning(coverage, n))}</strong>
                <span className="muted">the ones met most often</span>
              </p>
            ))}
          </div>
          {topWords.length > 0 && (
            <ol className="stats-words" aria-label="Unknown words that would add the most">
              {topWords.map(({ word, lines, cumulative }) => (
                <li key={word.id}>
                  <button
                    type="button"
                    className="stats-word"
                    lang="ja"
                    title={`Open ${word.word} in Words`}
                    onClick={() => navigate({ section: 'words', wordId: word.id })}
                  >
                    {word.word}
                  </button>
                  <span lang="ja" className="muted">
                    {word.reading !== word.word ? word.reading : ''}
                  </span>
                  <span className="muted">
                    {lines} {lines === 1 ? 'time' : 'times'} · {percent(cumulative)} once known
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="st-stack">
          {coverage.bySource.length > 1 && (
            <>
              <h3 className="stats-sub">By video or song</h3>
              <Bars
                bars={coverage.bySource.slice(0, 6).map((s) => ({
                  key: s.source,
                  label: sourceLabel(titles, s.source),
                  value: Math.round((s.known / s.lines) * 100),
                  of: 100,
                  detail: `${Math.round((s.known / s.lines) * 100)}%`,
                }))}
              />
            </>
          )}
          <p className="muted stats-note">
            Counts the words your videos and songs showed, per line, from the {coverage.bySource.length} the reader still
            remembers. Grammar and names are not counted.
          </p>
        </div>
      </div>
    </StatBlock>
  );
}

const VERDICTS = {
  close: 'The schedule matches what you remember.',
  optimistic:
    'You remember less than the schedule expects. A higher target retention (Review settings) or optimized parameters would bring reviews back sooner.',
  cautious:
    'You remember more than the schedule expects. A lower target retention would save reviews without losing much.',
} as const;

export function CalibrationSection({ insights }: { insights: Insights }) {
  const shown = KINDS.filter((kind) => insights.calibration[kind].counted >= MEASURED_RETENTION_MIN);
  return (
    <StatBlock title="Does the schedule fit you?" className="st-wide">
      <p className="muted st-lead">
        For each review on a later day, the chance the schedule gave of remembering against what happened. The last 90
        days, not counting practice.
      </p>
      {shown.length === 0 && (
        <p className="muted">
          Shown once a kind has {MEASURED_RETENTION_MIN} reviews to look at. Counted so far:{' '}
          {KINDS.map((kind) => `${KIND_NAMES[kind]} ${insights.calibration[kind].counted}`).join(' · ')}.
        </p>
      )}
      <div className="stats-calibrations">
        {shown.map((kind) => {
          const calibration = insights.calibration[kind];
          const verdict = calibrationVerdict(calibration, MEASURED_RETENTION_MIN);
          return (
            <figure key={kind} className="stats-calibration">
              <figcaption>
                <strong>{KIND_NAMES[kind]}</strong>{' '}
                <span className="muted">
                  expected {percent(calibration.predicted)}, remembered {percent(calibration.actual)} · {calibration.counted}{' '}
                  reviews
                </span>
              </figcaption>
              <CalibrationChart calibration={calibration} label={KIND_NAMES[kind]} />
              {verdict && <p className="muted">{VERDICTS[verdict]}</p>}
              <p className="muted stats-note">
                Log loss {calibration.logLoss?.toFixed(3)} · RMSE {((calibration.rmse ?? 0) * 100).toFixed(1)} points (the
                numbers the optimizer reports; lower is better)
              </p>
            </figure>
          );
        })}
      </div>
    </StatBlock>
  );
}

/** Predicted chance (across) against the share remembered (up), the diagonal being a perfect fit. */
function CalibrationChart({ calibration, label }: { calibration: Calibration; label: string }) {
  const size = 200;
  const pad = 22;
  const x = (v: number) => pad + v * (size - 2 * pad);
  const y = (v: number) => size - pad - v * (size - 2 * pad);
  const biggest = Math.max(...calibration.bins.map((b) => b.count), 1);
  return (
    <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: remembered against predicted`} className="stats-calibration-chart">
      <rect x={pad} y={pad} width={size - 2 * pad} height={size - 2 * pad} fill="none" stroke="var(--border)" />
      <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="var(--text-secondary)" strokeDasharray="4 3" />
      {calibration.bins.map((bin) => (
        <circle
          key={bin.low}
          cx={x(bin.predicted)}
          cy={y(bin.actual)}
          r={3 + 5 * Math.sqrt(bin.count / biggest)}
          fill="var(--indigo)"
          fillOpacity={0.7}
        >
          <title>{`Expected ${Math.round(bin.predicted * 100)}%, remembered ${Math.round(bin.actual * 100)}% (${bin.count} reviews)`}</title>
        </circle>
      ))}
      <text x={size / 2} y={size - 4} textAnchor="middle" fontSize="7" fill="var(--text-secondary)">
        expected
      </text>
      <text x={8} y={size / 2} textAnchor="middle" fontSize="7" fill="var(--text-secondary)" transform={`rotate(-90 8 ${size / 2})`}>
        remembered
      </text>
    </svg>
  );
}

/** How it goes as memories age, after the outline, and for which kinds of item: where effort pays. */
export function ProfileSection({ insights }: { insights: Insights }) {
  const shown = KINDS.filter((kind) => insights.profile[kind].counted >= MEASURED_RETENTION_MIN);
  return (
    <StatBlock title="Where it works and where it slips" className="st-wide">
      <p className="muted st-lead">
        The share of reviews remembered, over the last 90 days, by how old the memory was and by the kind of item.
        Practice is not counted.
      </p>
      {shown.length === 0 && <p className="muted">Shown once a kind has {MEASURED_RETENTION_MIN} reviews to look at.</p>}
      <div className="st-cols">
        {shown.map((kind) => {
          const profile = insights.profile[kind];
          const weak = profile.groups.flatMap((g) => g.weakest.map((w) => `${w.label} (${Math.round(w.rate * 100)}%)`));
          return (
            <div key={kind} className="stats-profile">
              <h3 className="stats-sub">
                {KIND_NAMES[kind]} <span className="muted">· {percent(profile.overall)} of {profile.counted} reviews remembered</span>
              </h3>
              {weak.length > 0 && <p>Weakest: {weak.join(', ')}. That is where extra practice pays off most.</p>}
              <Bars bars={rateBars(profile.maturity, 'Memory age')} />
              {profile.hint && (
                <p className="muted">
                  After a review that needed the outline: {percent(profile.hint.after.rate)} remembered ({profile.hint.after.count}).
                  After one that didn't: {percent(profile.hint.without.rate)} ({profile.hint.without.count}).
                </p>
              )}
              {profile.groups.map((group) => (
                <div key={group.title}>
                  <p className="muted stats-note">{group.title}</p>
                  <Bars bars={rateBars(group.groups, group.title)} />
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <p className="muted stats-note">
        Which card style (read, listen, produce, context) a review used is not logged, and neither is the introduction
        step, so those can't be compared.
      </p>
    </StatBlock>
  );
}

const rateBars = (groups: { label: string; count: number; rate: number }[], prefix: string): Bar[] =>
  groups
    .filter((g) => g.count > 0)
    .map((g) => ({
      key: `${prefix}:${g.label}`,
      label: g.label,
      value: Math.round(g.rate * 100),
      of: 100,
      detail: `${Math.round(g.rate * 100)}% · ${g.count}`,
      color: g.rate < 0.8 ? 'var(--amber)' : 'var(--sage)',
    }));

export function TimeSection({ insights }: { insights: Insights }) {
  const minutes = forecastMinutes(insights.forecast, insights.time);
  const perDay = insights.time.writing.minutesPerDay.map((day, i) => ({
    date: day.date,
    minutes: KINDS.reduce((total, kind) => total + insights.time[kind].minutesPerDay[i].minutes, 0),
  }));
  const timed = KINDS.some((kind) => insights.time[kind].counted > 0);
  return (
    <StatBlock title="Time and workload" className="st-wide">
      <div className="st-cols">
        {!timed ? (
          <p className="muted">Review times are recorded from now on (the phone has recorded them all along, once its reviews are merged).</p>
        ) : (
          <>
            <div className="st-stack">
              <h3 className="stats-sub">Median time a review takes</h3>
              <p className="muted">Reviews you answered within two minutes.</p>
              <ul className="stats-times">
                {KINDS.map((kind) => {
                  const t = insights.time[kind];
                  return (
                    <li key={kind}>
                      <span>{KIND_NAMES[kind]}</span>
                      <strong>{t.medianSeconds === null ? '–' : `${t.medianSeconds.toFixed(1)} s`}</strong>
                      <span className="muted">{t.counted} timed</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className="st-stack">
              <h3 className="stats-sub">Minutes reviewing, last 14 days</h3>
              <Bars
                bars={perDay.map((d) => ({ key: d.date, label: dayLabel(d.date), value: Math.round(d.minutes * 10) / 10, detail: `${d.minutes.toFixed(0)} min` }))}
              />
            </div>
          </>
        )}
        <div className="st-stack">
          <h3 className="stats-sub">Already scheduled, next 14 days</h3>
          <Bars
            bars={insights.forecast.map((d, i) => ({
              key: d.date,
              label: dayLabel(d.date),
              value: d.cards + d.writing,
              detail: `${d.cards + d.writing}${minutes ? ` · ~${Math.round(minutes[i].minutes)} min` : ''}`,
              color: 'var(--indigo)',
            }))}
          />
          <p className="muted stats-note">
            Cards and kanji already given a date. It leaves out reviews that come due again after being answered, and new
            items, so a real day is a little heavier.
          </p>
        </div>
      </div>
    </StatBlock>
  );
}
