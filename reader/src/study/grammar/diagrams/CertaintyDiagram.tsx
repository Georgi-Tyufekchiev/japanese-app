import { CERTAINTY_NOTE, CERTAINTY_SCALE, EVIDENCE_NOTE, EVIDENCE_SOURCES, type EvidenceSourceKey } from '@/utils/diagrams/certainty';
import { parseRubyText, rubyPlainText, stripRuby } from '@/utils/ruby';

import { speakJapanese } from '../../../speech';
import { RubyText } from '../../../ui/RubyText';
import './certainty.css';
import type { DiagramProps } from './types';

/** Says an ending (kana, readings taken over the kanji if it ever has any). */
const say = (ending: string) => void speakJapanese(rubyPlainText(parseRubyText(ending)));

/**
 * The certainty diagrams (utils/diagrams/certainty.ts) in Onigi Reader, as KanjiApp's: How sure (a line) or Based on
 * (the sources and their endings). The pattern being viewed is indigo; a click says the ending.
 */
export function CertaintyDiagram({ id, highlight }: DiagramProps) {
  return id === 'evidence' ? <Evidence highlight={highlight} /> : <Scale highlight={highlight} />;
}

/** A stop's dot: full for the surest end, half in the middle, empty for the least sure (only the order, no amounts). */
function Dot({ step, of }: { step: number; of: number }) {
  return (
    <svg className={`certainty-dot${step === 0 ? ' full' : ''}`} viewBox="0 0 14 14" width="14" height="14" aria-hidden="true">
      <circle cx="7" cy="7" r="6" />
      {step > 0 && step < of - 1 && <path d="M7 1 A6 6 0 0 0 7 13 Z" />}
    </svg>
  );
}

/** How sure: はず, でしょう, かもしれない on one line from the surest. */
function Scale({ highlight }: { highlight?: string }) {
  return (
    <div className="certainty-diagram">
      <div className="certainty-scale">
        {CERTAINTY_SCALE.map((stop, index) => (
          <button
            key={stop.patternId}
            type="button"
            className={`certainty-stop${stop.patternId === highlight ? ' marked' : ''}`}
            onClick={() => say(stop.ending)}
            aria-label={`${stripRuby(stop.ending)}: ${stop.label}, ${index + 1} of ${CERTAINTY_SCALE.length} from sure to not sure`}
          >
            <span className="certainty-chip" lang="ja">
              <RubyText text={stop.ending} />
            </span>
            <span className="certainty-line">
              <Dot step={index} of={CERTAINTY_SCALE.length} />
            </span>
            <span className="certainty-label">{stop.label}</span>
          </button>
        ))}
      </div>
      <p className="muted">
        <RubyText text={CERTAINTY_NOTE} />
      </p>
    </div>
  );
}

/** A plain outline icon per source (Lucide's eye, search and ear), as the reader's inline icons. */
function SourceIcon({ source }: { source: EvidenceSourceKey }) {
  return (
    <svg className="evidence-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      {source === 'see' && (
        <>
          <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
      {source === 'notice' && (
        <>
          <path d="m21 21-4.34-4.34" />
          <circle cx="11" cy="11" r="8" />
        </>
      )}
      {source === 'hear' && (
        <>
          <path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0" />
          <path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4" />
        </>
      )}
    </svg>
  );
}

/** Based on: what you see, notice or heard, each with its endings. */
function Evidence({ highlight }: { highlight?: string }) {
  return (
    <div className="certainty-diagram">
      {EVIDENCE_SOURCES.map((source) => (
        <div key={source.key} className="evidence-source">
          <p className="evidence-head">
            <SourceIcon source={source.key} />
            <span>{source.label}</span>
          </p>
          <div className="evidence-endings">
            {source.endings.map((item) => (
              <button
                key={item.patternId}
                type="button"
                className={`evidence-chip${item.patternId === highlight ? ' marked' : ''}`}
                onClick={() => say(item.ending)}
                aria-label={`${stripRuby(item.ending)}, ${item.label}: ${source.label.toLowerCase()}`}
              >
                <span className="evidence-ending" lang="ja">
                  <RubyText text={item.ending} />
                </span>
                <span className="certainty-label">{item.label}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
      <p className="muted">
        <RubyText text={EVIDENCE_NOTE} />
      </p>
    </div>
  );
}
