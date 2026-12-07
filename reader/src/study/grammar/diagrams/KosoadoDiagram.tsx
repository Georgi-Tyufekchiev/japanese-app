import { useState, type ReactNode } from 'react';

import { KOSOADO_FIGURES, KOSOADO_LAYOUTS, kosoadoLayout, kosoadoMapRow, type KosoadoArrangement } from '@/utils/diagrams/kosoado';
import { stripRuby } from '@/utils/ruby';

import { speakJapanese } from '../../../speech';
import type { DiagramProps } from './types';
import './kosoado.css';

type Facing = 'right' | 'left' | 'up';

/** A person seen from above, with a chevron the way they face (as KanjiApp's KosoadoDiagram). */
function Figure({ facing }: { facing: Facing }) {
  // Drawn facing right; facing left is its mirror. Facing up has its own shape.
  const x = (value: number) => (facing === 'left' ? 32 - value : value);
  return (
    <svg className="kosoado-figure" viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      {facing === 'up' ? (
        <>
          <circle cx="16" cy="14" r="5" />
          <path d="M7 31 C7 25 11 22 16 22 C21 22 25 25 25 31" />
          <polyline points="12,6 16,2 20,6" />
        </>
      ) : (
        <>
          <circle cx={x(12)} cy="10" r="5" />
          <path d={`M${x(3)} 30 C${x(3)} 23 ${x(7)} 19 ${x(12)} 19 C${x(17)} 19 ${x(21)} 23 ${x(21)} 30`} />
          <polyline points={`${x(25)},6 ${x(29)},10 ${x(25)},14`} />
        </>
      )}
    </svg>
  );
}

function Person({ who, facing }: { who: keyof typeof KOSOADO_FIGURES; facing: Facing }) {
  return (
    <span className={who === 'me' ? 'kosoado-person kosoado-person-me' : 'kosoado-person'}>
      <Figure facing={facing} />
      <span>{KOSOADO_FIGURES[who]}</span>
    </span>
  );
}

/**
 * The こ・そ・あ・ど map (utils/diagrams/kosoado.ts) in Onigi Reader, as KanjiApp's: "me" and "you" face to face, こ the
 * zone round me (indigo, my side), そ round you, あ far from both, ど set apart; or side by side. Shows the highlighted
 * pattern's row, or `row` (the reference page's pick); a click says the word.
 */
export function KosoadoDiagram({ highlight, row }: DiagramProps & { row?: string }) {
  const [arrangement, setArrangement] = useState<KosoadoArrangement>('facing');
  const layout = kosoadoLayout(arrangement);
  const forms = kosoadoMapRow(highlight, row).forms;

  /** One zone: its word and label. `index` is the column: 0 こ, 1 そ, 2 あ, 3 ど. */
  const zone = (index: number, className: string, people?: ReactNode) => {
    const form = forms[index];
    const label = layout.zones[index];
    return (
      <button
        key={index}
        className={`kosoado-zone ${className}`}
        onClick={() => void speakJapanese(form.text)}
        aria-label={`${form.text}, ${label}: ${stripRuby(form.meaning)}`}
      >
        {people}
        <span className="kosoado-words">
          <span className="kosoado-form" lang="ja">
            {form.text}
          </span>
          <span className="kosoado-zone-label">{label}</span>
        </span>
      </button>
    );
  };

  return (
    <div className="kosoado-map">
      <div className="segmented" role="radiogroup" aria-label="How they stand">
        {KOSOADO_LAYOUTS.map((option) => (
          <button
            key={option.key}
            role="radio"
            aria-checked={option.key === arrangement}
            className={option.key === arrangement ? 'on' : undefined}
            onClick={() => setArrangement(option.key)}
          >
            {option.label}
          </button>
        ))}
      </div>
      {layout.key === 'facing' ? (
        <>
          {zone(2, 'kosoado-far kosoado-centred')}
          <div className="kosoado-pair">
            {zone(0, 'kosoado-mine kosoado-me-side', <Person who="me" facing="right" />)}
            {zone(1, 'kosoado-you-side', <Person who="you" facing="left" />)}
          </div>
        </>
      ) : (
        <>
          {zone(2, 'kosoado-far')}
          {zone(1, '')}
          {zone(
            0,
            'kosoado-mine kosoado-me-side',
            <span className="kosoado-people">
              <Person who="me" facing="up" />
              <Person who="you" facing="up" />
            </span>,
          )}
        </>
      )}
      <div className="kosoado-apart">{zone(3, '')}</div>
    </div>
  );
}
