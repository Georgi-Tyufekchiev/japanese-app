import { useState } from 'react';

import { diagramById } from '@/utils/grammarDiagrams';
import { PARTICLE_COMPARISONS, PARTICLE_GROUPS, PARTICLES } from '@/utils/particles';

import { ComparisonTable } from './Connectors';
import { GrammarDiagram } from './GrammarDiagram';
import { forPattern, ReferencePane, ReferenceRow } from './ReferencePane';

/** The chosen item: a particle, a "Which one?" table or the places diagram. */
type Pick = `particle:${string}` | `compare:${string}` | 'diagram';

/** The places diagram heads the first group that holds one of its patterns ("Where and when"), as on KanjiApp's page. */
const PLACES = diagramById('places');
const PLACES_GROUP = PLACES && PARTICLE_GROUPS.find((group) => group.particles.some((p) => PLACES.patternIds.includes(p.patternId)))?.title;

/**
 * Particles (KanjiApp's reference page, utils/particles.ts): the particles grouped by job, the chosen one beside the list
 * with its note, an example, its grammar point and real sentences; a group can end with "Which one?" tables. "Where and
 * when" starts with the places diagram (utils/diagrams/places.ts).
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
              {PLACES && group.title === PLACES_GROUP && (
                <ReferenceRow active={picked === 'diagram'} onPick={() => setPicked('diagram')} title={PLACES.title} meaning="に・で・へ・から・まで" />
              )}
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
          reading={particle.reading}
          meaning={particle.meaning}
          note={particle.note}
          example={particle.example}
          patternId={particle.patternId}
          load={() => forPattern(particle.patternId)}
        />
      ) : comparison ? (
        <ComparisonTable comparison={comparison} />
      ) : picked === 'diagram' && PLACES ? (
        <article className="card grammar-pane">
          <h2 className="grammar-title">{PLACES.title}</h2>
          <GrammarDiagram diagram={PLACES} />
        </article>
      ) : null}
    </div>
  );
}
