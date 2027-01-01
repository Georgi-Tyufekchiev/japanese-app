import type { PatternExample } from '@/services/db/grammar';
import { parseRubyText } from '@/utils/ruby';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate } from '../nav';

/** A bracket-syntax example read aloud by its readings (私[わたし]は → わたしは), so the voice can't misread it. */
export const readingText = (ruby: string) => parseRubyText(ruby).map((part) => part.reading ?? part.text).join('');

/** The Japanese and English of a hand-written example: the one tinted object of a page. */
export function WorkedExample({ example }: { example: { ja: string; en: string } }) {
  return (
    <div className="grammar-example">
      <p className="grammar-example-ja" lang="ja">
        <RubyText text={example.ja} />
      </p>
      <SpeakButton text={readingText(example.ja)} />
      <p className="muted">{example.en}</p>
    </div>
  );
}

export function ExampleList({ title, examples, empty }: { title: string; examples: PatternExample[] | null; empty: string }) {
  return (
    <section className="grammar-examples">
      <h3 className="section-title">{title}</h3>
      {examples === null ? (
        <p className="muted">Finding sentences that really use it…</p>
      ) : examples.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul className="grammar-rows">
          {examples.map((example) => {
            const text = example.breakdown.pieces.map((p) => p.text).join('');
            const marked = new Set(example.highlight);
            return (
              <li key={text}>
                <div className="grammar-row-text">
                  <p className="grammar-sentence" lang="ja">
                    {example.breakdown.pieces.map((piece, i) =>
                      piece.kind === 'punctuation' ? (
                        <span key={piece.start}>{piece.text}</span>
                      ) : (
                        <RubyText key={piece.start} segments={piece.furigana} className={marked.has(i) ? 'pattern-mark' : undefined} />
                      ),
                    )}
                  </p>
                  {example.english && (
                    <p className="muted" title={example.englishAi ? 'Translated by the AI on this PC; it may be wrong' : undefined}>
                      {example.englishAi && <span className="ai-mark">✦ </span>}
                      {example.english}
                    </p>
                  )}
                </div>
                <div className="grammar-row-actions">
                  {/* Said as written: the reading cleanup of SpeakButton would drop a decimal point. */}
                  <button type="button" className="speak" title="Hear it" aria-label="Hear it" onClick={() => void speakJapanese(text)}>
                    <SpeakIcon />
                  </button>
                  <button type="button" className="grammar-break" onClick={() => navigate({ section: 'breakdown', text })}>
                    Break it down →
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function SpeakIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
      <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}
