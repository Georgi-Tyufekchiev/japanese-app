import { KEIGO_TIERS, keigoPartFor, POLITE_GIFTS, POLITE_SIDES } from '@/utils/diagrams/keigo';
import { parseRubyText, rubySpokenText, stripRuby } from '@/utils/ruby';

import { speakJapanese } from '../../../speech';
import { RubyText } from '../../../ui/RubyText';
import type { DiagramProps } from './types';
import './keigo.css';

/** Say a verb in ruby syntax by its reading (参る as まいる). */
const say = (verb: string) => void speakJapanese(rubySpokenText(parseRubyText(verb)));

/** A plain vertical arrow between the tiers: up to the superior, or down to me (as the giving page's Arrow). */
function Arrow({ up }: { up: boolean }) {
  return (
    <svg className="keigo-arrow" viewBox="0 0 16 40" width="16" height="40" aria-hidden="true">
      <line x1="8" y1="4" x2="8" y2="36" />
      <polyline points={up ? '3,10 8,4 13,10' : '3,30 8,36 13,30'} />
    </svg>
  );
}

/** Whose action: the other person's tier (respectful) above mine (humble), each with its form and special verbs. */
function Tiers({ highlight }: Omit<DiagramProps, 'id'>) {
  const marked = keigoPartFor(highlight);
  return (
    <div className="keigo-diagram">
      {KEIGO_TIERS.map((tier) => (
        <div key={tier.side} className={`keigo-tier${marked === tier.side ? ' keigo-tier-marked' : ''}`}>
          <div className="keigo-head" aria-label={`${tier.who}: ${tier.kind.toLowerCase()}, ${tier.form}`} role="group">
            <span className={`keigo-side${tier.side === 'mine' ? ' keigo-side-mine' : ''}`}>{tier.who}</span>
            <span className="keigo-kind">{tier.kind}</span>
          </div>
          <p className="keigo-form" lang="ja" aria-hidden="true">
            {tier.form}
          </p>
          <div className="keigo-verbs">
            {tier.verbs.map((verb) => (
              <button key={verb} className="keigo-verb" lang="ja" onClick={() => say(verb)} aria-label={`${stripRuby(verb)}, ${tier.kind.toLowerCase()}`}>
                <RubyText text={verb} />
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Up and down: the superior's tier above mine, the polite giving verbs as arrows between them; a click says the verb. */
function Gifts({ highlight }: Omit<DiagramProps, 'id'>) {
  const marked = keigoPartFor(highlight) === 'gifts';
  return (
    <div className={`keigo-diagram${marked ? ' keigo-gifts-marked' : ''}`}>
      <div className="keigo-tier">
        <span className="keigo-side">{POLITE_SIDES.superior}</span>
        <div className="keigo-columns" aria-hidden="true">
          {POLITE_GIFTS.map((gift) => (
            <span key={gift.verb} className="keigo-end" lang="ja">
              <RubyText text={gift.superior} />
            </span>
          ))}
        </div>
      </div>
      <div className="keigo-columns keigo-gifts">
        {POLITE_GIFTS.map((gift) => (
          <button
            key={gift.verb}
            className="keigo-gift"
            onClick={() => say(gift.verb)}
            aria-label={`${stripRuby(gift.verb)}, ${gift.meaning}: ${gift.up ? `${stripRuby(gift.mine)} to ${stripRuby(gift.superior)}` : `${stripRuby(gift.superior)} to ${stripRuby(gift.mine)}`}`}
          >
            <Arrow up={gift.up} />
            <span className="keigo-gift-text">
              <span lang="ja">
                <RubyText text={gift.verb} />
              </span>
              <span className="muted">{gift.meaning}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="keigo-tier keigo-tier-mine">
        <div className="keigo-columns" aria-hidden="true">
          {POLITE_GIFTS.map((gift) => (
            <span key={gift.verb} className="keigo-end" lang="ja">
              <RubyText text={gift.mine} />
            </span>
          ))}
        </div>
        <span className="keigo-side keigo-side-mine">{POLITE_SIDES.mine}</span>
      </div>
    </div>
  );
}

/**
 * The keigo diagrams (utils/diagrams/keigo.ts) in Onigi Reader, as KanjiApp's: the other person above, me below.
 * `keigo`: whose action each kind is for; `giving-polite`: the polite giving verbs as arrows between a superior and me.
 * The pattern being viewed is marked indigo.
 */
export function KeigoDiagram({ id, highlight }: DiagramProps) {
  return id === 'giving-polite' ? <Gifts highlight={highlight} /> : <Tiers highlight={highlight} />;
}
