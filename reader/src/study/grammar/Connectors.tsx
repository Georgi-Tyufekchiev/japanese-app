import { CLAUSE_CONNECTORS, CONNECTOR_COMPARISONS, CONNECTOR_GROUPS, STARTER_GROUPS, STARTERS, type Comparison } from '@/utils/connectors';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';
import { readingText } from './ExampleList';
import { forPattern, forProbe, ReferencePane, ReferenceRow } from './ReferencePane';
import { GrammarIndex } from './Index';
import { TableScroll } from './TableScroll';
import { usePicked } from './session';

/** The chosen item: a sentence starter, a clause ending or a "Which one?" table. */
type Pick = `starter:${string}` | `clause:${string}` | `compare:${string}`;

/**
 * Connectors (KanjiApp's reference page, docs/rules.md 12): the words that open a sentence and the endings that join
 * clauses, each grouped by what they do; the chosen one beside the list with its note, an example, its grammar point (the
 * endings) and real sentences, the learner's saved lines first. A group of endings can end with a "Which one?" table.
 */
export function Connectors() {
  const [picked, setPicked] = usePicked<Pick>('connectors', `starter:${STARTERS[0].text}`);
  const starter = STARTERS.find((s) => `starter:${s.text}` === picked);
  const clause = CLAUSE_CONNECTORS.find((c) => `clause:${c.head}` === picked);
  const comparison = CONNECTOR_COMPARISONS.find((c) => `compare:${c.title}` === picked);
  return (
    <div className="grammar-layout">
      <GrammarIndex name="connectors">
          {STARTER_GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="eyebrow grammar-group">Opening a sentence · {group.title}</h3>
              {group.starters.map((s) => (
                <ReferenceRow key={s.text} active={picked === `starter:${s.text}`} onPick={() => setPicked(`starter:${s.text}`)} title={s.text} meaning={s.meaning} />
              ))}
            </div>
          ))}
          {CONNECTOR_GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="eyebrow grammar-group">Joining clauses · {group.title}</h3>
              {group.connectors.map((c) => (
                <ReferenceRow key={c.head} active={picked === `clause:${c.head}`} onPick={() => setPicked(`clause:${c.head}`)} title={c.head} meaning={c.meaning} patternId={c.patternId} />
              ))}
              {group.compare && (
                <ReferenceRow
                  active={picked === `compare:${group.compare.title}`}
                  onPick={() => setPicked(`compare:${group.compare?.title ?? ''}`)}
                  title={group.compare.title}
                  meaning="Which one?"
                />
              )}
            </div>
          ))}
      </GrammarIndex>
      {starter ? (
        <ReferencePane key={picked} head={starter.text} reading={starter.reading} meaning={starter.meaning} note={starter.note} example={starter.example} load={() => forProbe(starter.probe)} />
      ) : clause ? (
        <ReferencePane
          key={picked}
          head={clause.head}
          reading={clause.reading}
          meaning={clause.meaning}
          note={clause.note}
          example={clause.example}
          patternId={clause.patternId}
          load={() => forPattern(clause.patternId)}
        />
      ) : comparison ? (
        <ComparisonTable comparison={comparison} />
      ) : null}
    </div>
  );
}

/** Near neighbours side by side: a column per ending, a row per point, an example each (a click says it). Also Sentence endings'. */
export function ComparisonTable({ comparison }: { comparison: Comparison }) {
  const { title, heads, rows, examples } = comparison;
  return (
    <article className="grammar-pane">
      <h2 className="grammar-title" lang="ja">
        {title}
      </h2>
      <TableScroll label={title}>
        <table className="kosoado-table compare-table">
        <thead>
          <tr>
            <th />
            {heads.map((head) => (
              <th key={head}>
                <span className="kosoado-head" lang="ja">
                  {head}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label}>
              <th scope="row" className="muted">
                <RubyText text={row.label} />
              </th>
              {row.cells.map((cell, index) => (
                <td key={heads[index]}>
                  <RubyText text={cell} />
                </td>
              ))}
            </tr>
          ))}
          <tr>
            <th scope="row" className="muted">
              Example
            </th>
            {examples.map((example, index) => (
              <td key={heads[index]}>
                <button className="kosoado-cell" onClick={() => void speakJapanese(readingText(example.ja))}>
                  <span lang="ja">
                    <RubyText text={example.ja} />
                  </span>
                  <span className="muted">{example.en}</span>
                </button>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
      </TableScroll>
    </article>
  );
}
