import { useState } from 'react';

import { CLAUSE_CONNECTORS, STARTER_GROUPS, STARTERS } from '@/utils/connectors';

import { forPattern, forProbe, ReferencePane, ReferenceRow } from './ReferencePane';

/** The chosen item: a sentence starter or a clause ending. */
type Pick = `starter:${string}` | `clause:${string}`;

/**
 * Connectors (KanjiApp's reference page, CLAUDE.md item 12): the words that open a sentence, grouped by what they do, and
 * the endings that join clauses; the chosen one beside the list with its note, an example, its grammar point (the
 * endings) and real sentences, the learner's saved lines first.
 */
export function Connectors() {
  const [picked, setPicked] = useState<Pick>(`starter:${STARTERS[0].text}`);
  const starter = STARTERS.find((s) => `starter:${s.text}` === picked);
  const clause = CLAUSE_CONNECTORS.find((c) => `clause:${c.head}` === picked);
  return (
    <div className="grammar-layout">
      <aside className="card grammar-index questions-index">
        <div className="grammar-list">
          {STARTER_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="section-title grammar-group">Opening a sentence · {group.title}</p>
              {group.starters.map((s) => (
                <ReferenceRow key={s.text} active={picked === `starter:${s.text}`} onPick={() => setPicked(`starter:${s.text}`)} title={s.text} meaning={s.meaning} />
              ))}
            </div>
          ))}
          <div>
            <p className="section-title grammar-group">Joining clauses</p>
            {CLAUSE_CONNECTORS.map((c) => (
              <ReferenceRow key={c.head} active={picked === `clause:${c.head}`} onPick={() => setPicked(`clause:${c.head}`)} title={c.head} meaning={c.meaning} />
            ))}
          </div>
        </div>
      </aside>
      {starter ? (
        <ReferencePane key={picked} head={starter.text} meaning={starter.meaning} note={starter.note} example={starter.example} load={() => forProbe(starter.probe)} />
      ) : clause ? (
        <ReferencePane key={picked} head={clause.head} meaning={clause.meaning} note={clause.note} example={clause.example} patternId={clause.patternId} load={() => forPattern(clause.patternId)} />
      ) : null}
    </div>
  );
}
