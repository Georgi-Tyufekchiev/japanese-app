import { DIRECTION_NOTE, DIRECTION_SIDES, DIRECTIONS, FAVOUR_VERBS, GIVER_VIEWS, GIVING_VERBS, POLITE_VERBS, type GivingVerb } from '@/utils/giving';
import { stripRuby } from '@/utils/ruby';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { readingText } from './ExampleList';
import { forPattern, ReferencePane, ReferenceRow } from './ReferencePane';
import { GrammarIndex } from './Index';
import { usePicked } from './session';

/** What the pane shows: the direction diagram, the giver views, or a verb. */
type Pick = 'diagram' | 'views' | `verb:${string}`;

const GROUPS: { title: string; verbs: readonly GivingVerb[] }[] = [
  { title: 'あげる・くれる・もらう', verbs: GIVING_VERBS },
  { title: 'Politely', verbs: POLITE_VERBS },
  { title: 'Doing a favour', verbs: FAVOUR_VERBS },
];
const VERBS = GROUPS.flatMap((group) => group.verbs);

/**
 * Giving & receiving (KanjiApp's reference page, utils/giving.ts): who gives to whom as a diagram, the verbs, their
 * polite forms and the favour forms in a list with the chosen one beside it (note, example, grammar point, real
 * sentences), and one event said from each side.
 */
export function Giving() {
  const [picked, setPicked] = usePicked<Pick>('giving', 'diagram');
  const verb = VERBS.find((v) => `verb:${v.head}` === picked);
  return (
    <div className="grammar-layout">
      <GrammarIndex name="giving">
          <div>
            <h3 className="eyebrow grammar-group">Overviews</h3>
            <ReferenceRow active={picked === 'diagram'} onPick={() => setPicked('diagram')} title="Who gives to whom" meaning="あげる・くれる・もらう" />
            <ReferenceRow active={picked === 'views'} onPick={() => setPicked('views')} title="Who’s the giver?" meaning="One event, two sides" />
          </div>
          {GROUPS.map((group) => (
            <div key={group.title}>
              <h3 className="eyebrow grammar-group">{group.title}</h3>
              {group.verbs.map((v) => (
                <ReferenceRow key={v.head} active={picked === `verb:${v.head}`} onPick={() => setPicked(`verb:${v.head}`)} title={v.head} meaning={v.meaning} patternId={v.patternId} />
              ))}
            </div>
          ))}
      </GrammarIndex>
      {verb ? (
        <ReferencePane
          key={picked}
          head={verb.head}
          reading={verb.reading}
          meaning={verb.meaning}
          note={verb.note}
          example={verb.example}
          patternId={verb.patternId}
          load={verb.search ? () => forPattern(verb.patternId, verb.search) : undefined}
        />
      ) : picked === 'diagram' ? (
        <Diagram />
      ) : (
        <Views />
      )}
    </div>
  );
}

/** A plain arrow between the two sides: which way the thing goes. */
function Arrow({ toMe }: { toMe: boolean }) {
  return (
    <svg className="giving-arrow" viewBox="0 0 40 16" width="40" height="16" aria-hidden="true">
      <line x1="4" y1="8" x2="36" y2="8" />
      <polyline points={toMe ? '10,3 4,8 10,13' : '30,3 36,8 30,13'} />
    </svg>
  );
}

/** Who gives to whom: my side on the left, the others on the right, the arrow the way the thing goes; a click says the verb. */
function Diagram() {
  return (
    <article className="grammar-pane">
      <h2 className="grammar-title">Who gives to whom</h2>
      <div className="giving-diagram">
        <div className="giving-head">
          <span />
          <span className="giving-side giving-side-mine">{DIRECTION_SIDES.mine}</span>
          <span />
          <span className="giving-side">{DIRECTION_SIDES.other}</span>
        </div>
        {DIRECTIONS.map((row) => (
          <button
            key={row.verb}
            className="giving-row"
            onClick={() => void speakJapanese(row.verb)}
            aria-label={`${row.verb}, ${row.meaning}: ${row.toMe ? `${stripRuby(row.other)} to ${stripRuby(row.mine)}` : `${stripRuby(row.mine)} to ${stripRuby(row.other)}`}`}
          >
            <span className="giving-verb">
              <span lang="ja">{row.verb}</span>
              <span className="muted">{row.meaning}</span>
            </span>
            <span className="giving-chip giving-chip-mine" lang="ja">
              <RubyText text={row.mine} />
            </span>
            <Arrow toMe={row.toMe} />
            <span className="giving-chip" lang="ja">
              <RubyText text={row.other} />
            </span>
          </button>
        ))}
      </div>
      <p className="muted">
        <RubyText text={DIRECTION_NOTE} />
      </p>
    </article>
  );
}

/** One event said from each side, and the あげる one. */
function Views() {
  return (
    <article className="grammar-pane">
      <h2 className="grammar-title">Who’s the giver?</h2>
      <ul className="grammar-rows">
        {GIVER_VIEWS.map((view) => (
          <li key={view.ja}>
            <p className="giving-flow" lang="ja">
              <RubyText text={view.flow} />
            </p>
            <p className="say-line" lang="ja">
              <span className="grammar-sentence">
                <RubyText text={view.ja} />
              </span>
              <SpeakButton text={readingText(view.ja)} />
            </p>
            <p className="muted">{view.en}</p>
            <p className="muted">
              <RubyText text={view.how} />
            </p>
          </li>
        ))}
      </ul>
    </article>
  );
}
