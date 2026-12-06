import { counterTable, COUNTERS, DURATIONS, NUMBER_TOPICS, type Counter, type NumberCell } from '@/utils/numbers';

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

/** A reading in the counters table: amber when it changes; a second reading shows as + and in the tooltip. */
function CounterReading({ cell }: { cell?: NumberCell }) {
  if (!cell) return <td />;
  return (
    <td>
      <button
        className={`counter-reading${cell.special ? ' special' : ''}`}
        lang="ja"
        title={cell.also ? `Also ${cell.also}` : 'Hear it'}
        onClick={() => void speakJapanese(cell.reading)}
      >
        {cell.reading}
        {cell.also && <sup>+</sup>}
      </button>
    </td>
  );
}

/** Counters (or lengths of time) as rows of their readings from 1 to 10, 20, 100 and 何, each one's rule under the table. */
function CounterTable({ title, counters }: { title: string; counters: readonly Counter[] }) {
  return (
    <section className="card counters-card">
      <h2 className="section-title">{title}</h2>
      <div className="counters-scroll">
        <table className="counters-table">
          <thead>
            <tr>
              <th>{title === 'Counters' ? 'Counter' : 'Unit'}</th>
              {[...range(1, 10), 20, 100].map((n) => (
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
                {(() => {
                  const table = counterTable(counter);
                  // つ stops at 10: its 20 and 100 cells stay empty.
                  return [...table.cells, table.extra?.[0], table.extra?.[1], table.howMany].map((cell, i) => (
                    <CounterReading key={i} cell={cell} />
                  ));
                })()}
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
 * of its readings from 1 to 10, 20, 100 and 何, then the numbers, times and dates (the shared tables in utils/numbers.ts). A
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
              {[...table.cells, ...(table.extra ?? []), ...(table.howMany ? [table.howMany] : [])].map((cell) => (
                <ReadingCell key={cell.label} cell={cell} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
