import { MEASURED_RETENTION_MIN } from '@/services/db/fsrsParameters';
import { calibrationVerdict, type Calibration } from '@/services/srs/calibration';

import { GAIN_STEPS, shareAfterLearning } from '../stats/coverage';
import { forecastMinutes, KIND_NAMES, KINDS, type Insights } from '../stats/insights';
import { sourceLabel } from '../stats/watchLog';
import { Bars, Columns, dayLabel, type Bar } from '../ui/Bars';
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
        <p className="muted">Nothing watched yet.</p>
      </StatBlock>
    );
  }
  return (
    <StatBlock
      title="What to learn next"
      info={`Counts the words your videos and songs showed, per line, from the ${coverage.bySource.length} the reader still remembers. Grammar and names are not counted.`}
      className="st-wide"
    >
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
          {coverage.bySource.length > 1 && (
            <>
              <h4 className="stats-sub">By video or song</h4>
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
        </div>
        <div className="st-stack">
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
      </div>
    </StatBlock>
  );
}

const VERDICTS = {
  close: 'The schedule matches what you remember.',
  optimistic: 'You remember less than the schedule expects.',
  cautious: 'You remember more than the schedule expects.',
} as const;

export function CalibrationSection({ insights }: { insights: Insights }) {
  const shown = KINDS.filter((kind) => insights.calibration[kind].counted >= MEASURED_RETENTION_MIN);
  return (
    <StatBlock
      title="Does the schedule fit you?"
      info="Compares the chance the schedule gave with what happened, for reviews on a later day. Last 90 days, practice not counted. Log loss and RMSE: lower is better. Remember less than expected: raise the target retention or optimize. More: lower it."
      className="st-wide"
    >
      {shown.length === 0 && (
        <p className="muted">
          Needs {MEASURED_RETENTION_MIN} reviews of a kind. So far:{' '}
          {KINDS.map((kind) => `${KIND_NAMES[kind]} ${insights.calibration[kind].counted}`).join(' · ')}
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
                Log loss {calibration.logLoss?.toFixed(3)} · RMSE {((calibration.rmse ?? 0) * 100).toFixed(1)} points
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
    <StatBlock
      title="Where it works and where it slips"
      info="The share of reviews remembered over the last 90 days, by memory age and kind of item. Practice is not counted."
      className="st-wide"
    >
      {shown.length === 0 && <p className="muted">Needs {MEASURED_RETENTION_MIN} reviews of a kind.</p>}
      <div className="st-cols">
        {shown.map((kind) => {
          const profile = insights.profile[kind];
          const weak = profile.groups.flatMap((g) => g.weakest.map((w) => `${w.label} (${Math.round(w.rate * 100)}%)`));
          return (
            <div key={kind} className="stats-profile">
              <h4 className="stats-sub">
                {KIND_NAMES[kind]} <span className="muted">· {percent(profile.overall)} of {profile.counted} reviews remembered</span>
              </h4>
              {weak.length > 0 && <p>Weakest: {weak.join(', ')}</p>}
              <Bars bars={rateBars(profile.maturity, 'Memory age')} />
              {profile.hint && (
                <p className="muted">
                  After a review with the outline: {percent(profile.hint.after.rate)} remembered ({profile.hint.after.count}) · without:{' '}
                  {percent(profile.hint.without.rate)} ({profile.hint.without.count})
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
    <StatBlock
      title="Time and workload"
      info="Median times use reviews answered within two minutes. The phone has recorded times all along, and they appear once its reviews are merged. Scheduled counts leave out new items and reviews that come due again, so a real day is a little heavier."
      className="st-wide"
    >
      <div className="st-cols">
        {!timed ? (
          <p className="muted">No review times yet: recorded from now on.</p>
        ) : (
          <>
            <div className="st-stack">
              <h4 className="stats-sub">Median time a review takes</h4>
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
              <h4 className="stats-sub">Minutes reviewing, last 14 days</h4>
              <Columns
                name="Minutes reviewing, last 14 days"
                every={3}
                columns={perDay.map((d) => ({ key: d.date, label: dayLabel(d.date), value: Math.round(d.minutes * 10) / 10, detail: `${d.minutes.toFixed(0)} min` }))}
              />
            </div>
          </>
        )}
        <div className="st-stack">
          <h4 className="stats-sub">Already scheduled, next 14 days</h4>
          {insights.forecast.every((d) => d.cards + d.writing === 0) ? (
            <p className="muted">Nothing scheduled.</p>
          ) : (
            <Columns
              name="Already scheduled, next 14 days"
              pin="first"
              every={3}
              columns={insights.forecast.map((d, i) => ({
                key: d.date,
                label: dayLabel(d.date),
                value: d.cards + d.writing,
                detail: `${d.cards + d.writing}${minutes ? ` · ~${Math.round(minutes[i].minutes)} min` : ''}`,
              }))}
            />
          )}
        </div>
      </div>
    </StatBlock>
  );
}
