import { directionDrawing, type DirectionArrow, type DirectionGroup } from '@/utils/diagrams/direction';
import { stripRuby } from '@/utils/ruby';

import { speakJapanese } from '../../../speech';
import { RubyText } from '../../../ui/RubyText';
import { readingText } from '../ExampleList';
import type { DiagramProps } from './types';
import './direction.css';

/** A plain arrow pointing right across its cell (the Giving & receiving page's line and chevron). */
function Arrow() {
  return (
    <span className="direction-arrow" aria-hidden="true">
      <span className="direction-shaft" />
      <svg viewBox="0 0 8 16" width="8" height="16">
        <line x1="0" y1="8" x2="7" y2="8" />
        <polyline points="1,3 7,8 1,13" />
      </svg>
    </span>
  );
}

/** One use: its arrow (indigo when it is the marked pattern's), its example word and the use; a click says the word. */
function ArrowItem({ arrow, marked }: { arrow: DirectionArrow; marked: boolean }) {
  return (
    <button
      className={marked ? 'direction-item direction-item-marked' : 'direction-item'}
      onClick={() => void speakJapanese(readingText(arrow.word))}
      aria-label={`${stripRuby(arrow.word)}, ${arrow.label}`}
    >
      <Arrow />
      <span className="direction-word" lang="ja">
        <RubyText text={arrow.word} />
      </span>
      <span className="muted">{arrow.label}</span>
    </button>
  );
}

/** A row of meaning: the arrows that come in, the mark (indigo, like "my side"), the arrows that go out. */
function Group({ group, highlight }: { group: DirectionGroup; highlight?: string }) {
  const side = (toMark: boolean) => (
    <div className="direction-side">
      {group.arrows
        .filter((arrow) => arrow.toMark === toMark)
        .map((arrow) => (
          <ArrowItem key={arrow.word} arrow={arrow} marked={highlight === undefined || arrow.patternId === highlight} />
        ))}
    </div>
  );
  return (
    <div className="direction-group">
      <p className="direction-group-label">{group.label}</p>
      <div className="direction-row">
        {side(true)}
        <span className="direction-mark">{group.mark}</span>
        {side(false)}
      </div>
    </div>
  );
}

/**
 * てくる and ていく in Onigi Reader (utils/diagrams/direction.ts, as KanjiApp's components/diagrams/DirectionDiagram.tsx):
 * the てくる arrows come in to the mark (the speaker, now), the ていく arrows go out of it; `highlight`'s are indigo.
 */
export function DirectionDiagram({ id, highlight }: DiagramProps) {
  const drawing = directionDrawing(id);
  if (!drawing) return null;
  return (
    <div className="direction-diagram">
      {drawing.groups.map((group) => (
        <Group key={group.label} group={group} highlight={highlight} />
      ))}
    </div>
  );
}
