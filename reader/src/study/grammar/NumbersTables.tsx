import { useState } from 'react';

import { counterTable, COUNTERS, DURATIONS, NUMBER_TOPICS, type Counter, type NumberCell } from '@/utils/numbers';
import { NUMBER_USES } from '@/utils/numberUsage';

import { speakJapanese } from '../../speech';
import { InfoButton } from '../../ui/InfoButton';
import { RubyText } from '../../ui/RubyText';
import { GrammarIndex } from './Index';
import { NumberListening } from './NumberListening';
import { usePicked } from './session';
import { TableScroll } from './TableScroll';
import { forPattern, ReferencePane, ReferenceRow } from './ReferencePane';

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
    <section className="counters-card">
      <h2 className="section-title">{title}</h2>
      <TableScroll label={title}>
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
      </TableScroll>
      <ul className="counter-rules">
        {counters.map((counter) => (
          <li key={counter.symbol}>
            <span lang="ja" className="counter-symbol-small">
              {counter.symbol}
            </span>{' '}
            <RubyText text={counter.rule} />
            {counter.examples && (
              <span className="counter-things">
                {counter.examples.map((thing) => (
                  <span key={thing.ja} className="counter-thing">
                    <span lang="ja">
                      <RubyText text={thing.ja} />
                    </span>{' '}
                    <span className="muted">{thing.en}</span>
                  </span>
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Numbers in a sentence: where the counter goes, how long, how often, about, only. A list of the grammar points with
 * the chosen one beside it (its note, example and real sentences), as on Making questions.
 */
function InSentence() {
  const [picked, setPicked] = usePicked<string>('numbers', NUMBER_USES[0].patternId);
  const use = NUMBER_USES.find((u) => u.patternId === picked) ?? NUMBER_USES[0];
  return (
    <div className="grammar-layout">
      <GrammarIndex name="numbers" embedded>
          <div>
            <h3 className="eyebrow grammar-group">In a sentence</h3>
            {NUMBER_USES.map((u) => (
              <ReferenceRow key={u.patternId} active={picked === u.patternId} onPick={() => setPicked(u.patternId)} title={u.head} meaning={u.meaning} patternId={u.patternId} />
            ))}
          </div>
      </GrammarIndex>
      <ReferencePane
        key={picked}
        head={use.head}
        reading={use.reading}
        meaning={use.meaning}
        note={use.note}
        example={use.example}
        patternId={use.patternId}
        load={() => forPattern(use.patternId)}
      />
    </div>
  );
}

/**
 * Counters & numbers (KanjiApp's page, designed for a wide screen): every counter and every length of time as a row
 * of its readings from 1 to 10, 20, 100 and 何, then the numbers, times and dates (the shared tables in utils/numbers.ts). A
 * click says the reading; amber marks the exceptions to learn.
 */
export function NumbersTables() {
  const [listening, setListening] = useState(false);
  const tables = NUMBER_TOPICS.flatMap((topic) => topic.tables);
  if (listening) {
    return (
      <div className="numbers-page">
        <NumberListening onClose={() => setListening(false)} />
      </div>
    );
  }
  return (
    <div className="numbers-page">
      <div className="numbers-top">
        <p className="muted numbers-intro">
          <span className="amber-text">Amber</span> readings change
          <InfoButton label="About counters">Most readings are just number + counter. Click one to hear it.</InfoButton>
        </p>
        <button className="button outline indigo" onClick={() => setListening(true)}>
          Listen
        </button>
      </div>
      <CounterTable title="Counters" counters={COUNTERS} />
      <CounterTable title="How long" counters={DURATIONS} />
      <InSentence />
      <div className="numbers-grid">
        {tables.map((table) => (
          <section key={table.key} className="numbers-section">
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
