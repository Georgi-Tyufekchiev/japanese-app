import { COUNTERS, DURATIONS, NUMBER_TOPICS, numberReading, type Counter, type NumberCell } from '@/utils/numbers';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** A reading in a table: amber when it breaks the plain "number + counter" pattern (KanjiApp's Counters & numbers). */
function ReadingCell({ cell }: { cell: NumberCell }) {
  return (
    <button className={`number-cell${cell.special ? ' special' : ''}`} title="Hear it" onClick={() => void speakJapanese(cell.reading)}>
      <span className="number-label" lang="ja">
        {cell.label}
      </span>
      <span className="number-reading" lang="ja">
        {cell.reading}
      </span>
      {cell.also && (
        <span className="number-also" lang="ja">
          or {cell.also}
        </span>
      )}
    </button>
  );
}

/** Counters (or lengths of time) as rows of their readings from 1 to 10 and 何, with each one's rule under the table. */
function CounterTable({ title, counters }: { title: string; counters: readonly Counter[] }) {
  return (
    <section className="card counters-card">
      <h2 className="section-title">{title}</h2>
      <div className="counters-scroll">
        <table className="counters-table">
          <thead>
            <tr>
              <th>{title === 'Counters' ? 'Counter' : 'Unit'}</th>
              {range(1, 10).map((n) => (
                <th key={n}>{n}</th>
              ))}
              <th lang="ja">何</th>
            </tr>
          </thead>
          <tbody>
            {counters.map((counter) => (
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
        {counters.map((counter) => (
          <li key={counter.symbol}>
            <span lang="ja" className="counter-symbol-small">
              {counter.symbol}
            </span>{' '}
            <RubyText text={counter.rule} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Counters & numbers (KanjiApp's page, designed for a wide screen): every counter and every length of time as a row
 * of its readings from 1 to 10 and 何, then the numbers, times and dates (the shared tables in utils/numbers.ts). A
 * click says the reading; amber marks the exceptions to learn.
 */
export function NumbersTables() {
  const tables = NUMBER_TOPICS.flatMap((topic) => topic.tables);
  return (
    <div className="numbers-page">
      <p className="muted numbers-intro">
        Most readings are just number + counter; the ones in <span className="amber-text">amber</span> change. Click a reading to
        hear it.
      </p>
      <CounterTable title="Counters" counters={COUNTERS} />
      <CounterTable title="How long" counters={DURATIONS} />
      <div className="numbers-grid">
        {tables.map((table) => (
          <section key={table.key} className="card numbers-section">
            <h2 className="section-title">{table.title}</h2>
            <p className="muted">
              <RubyText text={table.note} />
            </p>
            <div className="number-cells">
              {(table.howMany ? [...table.cells, table.howMany] : table.cells).map((cell) => (
                <ReadingCell key={cell.label} cell={cell} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
