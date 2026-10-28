import {
  COUNTERS,
  dayReading,
  formatNumber,
  hourReading,
  minuteReading,
  MONTHS,
  numberReading,
  WEEKDAYS,
} from '@/utils/numbers';

import { speakJapanese } from '../../speech';

/** A reading in a table: amber when it breaks the plain "number + counter" pattern (KanjiApp's Counters & numbers). */
interface Cell {
  label: string;
  reading: string;
  special: boolean;
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const plainHundred = (n: number) => `${n === 100 ? '' : numberReading(n / 100)}ひゃく`;
const plainThousand = (n: number) => `${n === 1000 ? '' : numberReading(n / 1000)}せん`;

/** The same tables as the phone's page (app/(tabs)/words/numbers.tsx), with the same rule for what is amber. */
const SECTIONS: { title: string; note: string; cells: Cell[] }[] = [
  {
    title: 'Hundreds & thousands',
    note: 'Sound changes at 300, 600, 800, 3,000 and 8,000. 10,000 is いちまん: Japanese counts in units of 10,000 (まん).',
    cells: [
      ...range(1, 9).map((k) => k * 100).map((n) => ({ label: formatNumber(n), reading: numberReading(n), special: numberReading(n) !== plainHundred(n) })),
      ...range(1, 9).map((k) => k * 1000).map((n) => ({ label: formatNumber(n), reading: numberReading(n), special: numberReading(n) !== plainThousand(n) })),
      { label: '10,000', reading: 'いちまん', special: true },
    ],
  },
  {
    title: "O'clock",
    note: '4時 よじ, 7時 しちじ, 9時 くじ. Half past is 半 (はん): 3時半.',
    cells: range(1, 12).map((h) => ({ label: `${h}時`, reading: hourReading(h), special: hourReading(h) !== `${numberReading(h)}じ` })),
  },
  {
    title: 'Minutes',
    note: 'ぷん after 1, 3, 4, 6, 8 and 10 (いっぷん, さんぷん); ふん after 2, 5, 7, 9.',
    cells: [...range(1, 10), 15, 20, 30, 45].map((m) => ({ label: `${m}分`, reading: minuteReading(m), special: minuteReading(m).endsWith('ぷん') })),
  },
  {
    title: 'Months',
    note: 'The number + がつ, but 4月 しがつ, 7月 しちがつ, 9月 くがつ.',
    cells: MONTHS.map((reading, i) => ({ label: `${i + 1}月`, reading, special: reading !== `${numberReading(i + 1)}がつ` })),
  },
  {
    title: 'Days of the month',
    note: 'Days 1-10, 14, 20 and 24 are words of their own; the others are number + にち.',
    cells: range(1, 31).map((d) => ({ label: `${d}日`, reading: dayReading(d), special: !dayReading(d).endsWith('にち') })),
  },
  {
    title: 'Days of the week',
    note: 'Each is named after an element: moon, fire, water, tree, gold, earth, sun.',
    cells: WEEKDAYS.map((day) => ({ label: day.symbol, reading: day.reading, special: false })),
  },
];

function ReadingCell({ cell }: { cell: Cell }) {
  return (
    <button className={`number-cell${cell.special ? ' special' : ''}`} title="Hear it" onClick={() => void speakJapanese(cell.reading)}>
      <span className="number-label" lang="ja">
        {cell.label}
      </span>
      <span className="number-reading" lang="ja">
        {cell.reading}
      </span>
    </button>
  );
}

/**
 * Counters & numbers (KanjiApp's page, designed for a wide screen): every counter as a row of its readings from 1 to
 * 10 and 何, then the numbers, times and dates. A click says the reading; amber marks the exceptions to learn.
 */
export function NumbersTables({ onQuiz }: { onQuiz: () => void }) {
  return (
    <div className="numbers-page">
      <p className="muted numbers-intro">
        Most readings are just number + counter; the ones in <span className="amber-text">amber</span> change. Click a reading to
        hear it.{' '}
        <button className="link" onClick={onQuiz}>
          Quiz yourself (Review → Numbers)
        </button>
      </p>
      <section className="card counters-card">
        <h2 className="section-title">Counters</h2>
        <div className="counters-scroll">
          <table className="counters-table">
            <thead>
              <tr>
                <th>Counter</th>
                {range(1, 10).map((n) => (
                  <th key={n}>{n}</th>
                ))}
                <th lang="ja">何</th>
              </tr>
            </thead>
            <tbody>
              {COUNTERS.map((counter) => (
                <tr key={counter.symbol}>
                  <th>
                    <span className="counter-symbol" lang="ja">
                      {counter.symbol}
                    </span>
                    <span className="muted counter-counts">{counter.counts}</span>
                  </th>
                  {counter.readings.map((readings, i) => {
                    const special = readings[0] !== `${numberReading(i + 1)}${counter.reading}`;
                    return (
                      <td key={i}>
                        <button
                          className={`counter-reading${special ? ' special' : ''}`}
                          lang="ja"
                          title={readings.length > 1 ? `Also ${readings.slice(1).join(', ')}` : 'Hear it'}
                          onClick={() => void speakJapanese(readings[0])}
                        >
                          {readings[0]}
                          {readings.length > 1 && <sup>+</sup>}
                        </button>
                      </td>
                    );
                  })}
                  <td>
                    <button className="counter-reading" lang="ja" onClick={() => void speakJapanese(counter.howMany)}>
                      {counter.howMany}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="counter-rules">
          {COUNTERS.map((counter) => (
            <li key={counter.symbol}>
              <span lang="ja" className="counter-symbol-small">
                {counter.symbol}
              </span>{' '}
              {counter.rule}
            </li>
          ))}
        </ul>
      </section>
      <div className="numbers-grid">
        {SECTIONS.map((section) => (
          <section key={section.title} className="card numbers-section">
            <h2 className="section-title">{section.title}</h2>
            <p className="muted">{section.note}</p>
            <div className="number-cells">
              {section.cells.map((cell) => (
                <ReadingCell key={cell.label} cell={cell} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
