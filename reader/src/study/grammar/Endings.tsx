import { useState } from 'react';

import { CERTAINTY_DIAGRAMS, CERTAINTY_ENDINGS_GROUP } from '@/utils/diagrams/certainty';
import { ENDING_COMPARISONS, ENDING_GROUPS, SENTENCE_ENDINGS, type SentenceEnding } from '@/utils/sentenceEndings';

import { ComparisonTable } from './Connectors';
import { GrammarDiagram } from './GrammarDiagram';
import { forPattern, forProbe, ReferencePane, ReferenceRow } from './ReferencePane';

/** The chosen item: an ending, a "Which one?" table or a diagram. */
type Pick = `ending:${string}` | `compare:${string}` | `diagram:${string}`;

/** A diagram's row in the list: the endings it draws, in its order. */
const diagramEndings = (patternIds: readonly string[]) =>
  patternIds.flatMap((id) => SENTENCE_ENDINGS.find((e) => e.patternId === id)?.head ?? []).join('・');

/** Where an ending's real sentences come from: its pattern (narrowed to its spellings), or its probe; none without either. */
const loaderFor = (ending: SentenceEnding) => {
  const { patternId, search, probe } = ending;
  if (patternId) return () => forPattern(patternId, search);
  if (probe) return () => forProbe(probe);
  return undefined;
};

/**
 * Sentence endings (KanjiApp's reference page, utils/sentenceEndings.ts): what an ending adds (ね, よ, かな…) and the ways
 * to guess or pass on what you heard (でしょう, らしい, そうだ…), in a list with the chosen one beside it (note, example,
 * grammar point, real sentences), and the "Which one?" tables; the guessing group ends with its diagrams (how sure,
 * and based on what; utils/diagrams/certainty.ts).
 */
export function Endings() {
  const [picked, setPicked] = useState<Pick>(`ending:${SENTENCE_ENDINGS[0].head}`);
  const ending = SENTENCE_ENDINGS.find((e) => `ending:${e.head}` === picked);
  const comparison = ENDING_COMPARISONS.find((c) => `compare:${c.title}` === picked);
  const diagram = CERTAINTY_DIAGRAMS.find((d) => `diagram:${d.id}` === picked);
  return (
    <div className="grammar-layout">
      <aside className="card grammar-index questions-index">
        <div className="grammar-list">
          {ENDING_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="section-title grammar-group">{group.title}</p>
              {group.endings.map((e) => (
                <ReferenceRow key={e.head} active={picked === `ending:${e.head}`} onPick={() => setPicked(`ending:${e.head}`)} title={e.head} meaning={e.meaning} patternId={e.patternId} />
              ))}
              {group.compare?.map((c) => (
                <ReferenceRow key={c.title} active={picked === `compare:${c.title}`} onPick={() => setPicked(`compare:${c.title}`)} title={c.title} meaning="Which one?" />
              ))}
              {group.title === CERTAINTY_ENDINGS_GROUP &&
                CERTAINTY_DIAGRAMS.map((d) => (
                  <ReferenceRow key={d.id} active={picked === `diagram:${d.id}`} onPick={() => setPicked(`diagram:${d.id}`)} title={d.title} meaning={diagramEndings(d.patternIds)} />
                ))}
            </div>
          ))}
        </div>
      </aside>
      {ending ? (
        <ReferencePane
          key={picked}
          head={ending.head}
          meaning={ending.meaning}
          note={ending.note}
          example={ending.example}
          patternId={ending.patternId}
          load={loaderFor(ending)}
        />
      ) : comparison ? (
        <ComparisonTable comparison={comparison} />
      ) : diagram ? (
        <article className="card grammar-pane">
          <h2 className="grammar-title">{diagram.title}</h2>
          <GrammarDiagram diagram={diagram} />
        </article>
      ) : null}
    </div>
  );
}
