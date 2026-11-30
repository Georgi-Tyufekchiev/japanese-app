import type { PatternExample } from '@/services/db/grammar';
import { parseRubyText } from '@/utils/ruby';

import { speakJapanese } from '../../speech';
import { RubyText } from '../../ui/RubyText';
import { navigate } from '../nav';

/** A bracket-syntax example read aloud by its readings (私[わたし]は → わたしは), so the voice can't misread it. */
export const readingText = (ruby: string) => parseRubyText(ruby).map((part) => part.reading ?? part.text).join('');

export function ExampleList({ title, examples, empty }: { title: string; examples: PatternExample[] | null; empty: string }) {
  return (
    <section className="grammar-examples">
      <p className="section-title">{title}</p>
      {examples === null ? (
        <p className="muted">Finding sentences that really use it…</p>
      ) : examples.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul>
          {examples.map((example) => {
            const text = example.breakdown.pieces.map((p) => p.text).join('');
            const marked = new Set(example.highlight);
            return (
              <li key={text}>
                <p className="grammar-sentence" lang="ja">
                  {example.breakdown.pieces.map((piece, i) =>
                    piece.kind === 'punctuation' ? (
                      <span key={piece.start}>{piece.text}</span>
                    ) : (
                      <RubyText key={piece.start} segments={piece.furigana} className={marked.has(i) ? 'pattern-mark' : undefined} />
                    ),
                  )}
                  <button className="speak-inline link" title="Hear it" onClick={() => void speakJapanese(text)}>
                    ▶
                  </button>
                  <button className="link" onClick={() => navigate({ section: 'breakdown', text })}>
                    Break it down
                  </button>
                </p>
                {example.english && (
                  <p className="muted" title={example.englishAi ? 'Translated by the AI on this PC; it may be wrong' : undefined}>
                    {example.englishAi && <span className="ai-mark">✦ </span>}
                    {example.english}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
