import { useState } from 'react';

import { PARTICLE_COMPARISONS, PARTICLE_GROUPS, PARTICLES } from '@/utils/particles';

import { ComparisonTable } from './Connectors';
import { forPattern, ReferencePane, ReferenceRow } from './ReferencePane';

/** The chosen item: a particle or a "Which one?" table. */
type Pick = `particle:${string}` | `compare:${string}`;

/**
 * Particles (KanjiApp's reference page, utils/particles.ts): the particles grouped by job, the chosen one beside the list
 * with its note, an example, its grammar point and real sentences; a group can end with "Which one?" tables.
 */
export function Particles() {
  const [picked, setPicked] = useState<Pick>(`particle:${PARTICLES[0].head}`);
  const particle = PARTICLES.find((p) => `particle:${p.head}` === picked);
  const comparison = PARTICLE_COMPARISONS.find((c) => `compare:${c.title}` === picked);
  return (
    <div className="grammar-layout">
      <aside className="card grammar-index questions-index">
        <div className="grammar-list">
          {PARTICLE_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="section-title grammar-group">{group.title}</p>
              {group.particles.map((p) => (
                <ReferenceRow key={p.head} active={picked === `particle:${p.head}`} onPick={() => setPicked(`particle:${p.head}`)} title={p.head} meaning={p.meaning} patternId={p.patternId} />
              ))}
              {group.compare?.map((c) => (
                <ReferenceRow key={c.title} active={picked === `compare:${c.title}`} onPick={() => setPicked(`compare:${c.title}`)} title={c.title} meaning="Which one?" />
              ))}
            </div>
          ))}
        </div>
      </aside>
      {particle ? (
        <ReferencePane
          key={picked}
          head={particle.head}
          meaning={particle.meaning}
          note={particle.note}
          example={particle.example}
          patternId={particle.patternId}
          load={() => forPattern(particle.patternId)}
        />
      ) : comparison ? (
        <ComparisonTable comparison={comparison} />
      ) : null}
    </div>
  );
}
