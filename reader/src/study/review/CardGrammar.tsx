import { useState } from 'react';

import { patternPlace } from '@/utils/grammarPatterns';
import type { CardGrammar as CardGrammarLine } from '@/utils/cardGrammar';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';

import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';

/**
 * The one grammar line of a word card's back (utils/cardGrammar.ts, docs/rules.md 7), as on the phone: always one of the
 * refresher's own lines, with its furigana. A click opens the pattern's refresher in place (the phone's sheet without
 * "Full page"), so the review is never left; a second click closes it.
 */
export function CardGrammar({ grammar }: { grammar: CardGrammarLine }) {
  const [open, setOpen] = useState(false);
  const { pattern, line } = grammar;
  return (
    <section>
      <h3 className="section-title">Grammar</h3>
      <button
        className="card-grammar"
        aria-expanded={open}
        aria-label={`Grammar: ${stripRuby(line)}`}
        title={`${open ? 'Close' : 'Open'} ${stripRuby(pattern.title)}`}
        onClick={() => setOpen((on) => !on)}
      >
        <RubyText text={line} />
        <span aria-hidden="true">{open ? ' ▾' : ' →'}</span>
      </button>
      {open && (
        <div className="card-refresher">
          <p lang="ja" className="card-refresher-title">
            <RubyText text={pattern.title} />
          </p>
          <p className="muted">{patternPlace(pattern)}</p>
          <div className="card-sentence">
            <div>
              <RubyText text={pattern.example.ja} className="card-sentence-ja" />
              <p className="muted">{pattern.example.en}</p>
            </div>
            <SpeakButton text={rubyPlainText(parseRubyText(pattern.example.ja))} label="Read the example aloud" />
          </div>
          <p>
            <RubyText text={pattern.meaning} />
          </p>
          <p>
            <RubyText text={pattern.formation} />
          </p>
          {pattern.points.length > 0 && (
            <ul className="card-refresher-points muted">
              {pattern.points.map((point) => (
                <li key={point}>
                  <RubyText text={point} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
