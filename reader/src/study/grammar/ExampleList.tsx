import { useEffect, useState, type ReactNode } from 'react';

import type { PatternExample } from '@/services/db/grammar';
import { parseRubyText } from '@/utils/ruby';

import { hasClipFor } from '../../clips/clipIndex';
import { ClipButton } from '../../ui/ClipButton';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';
import { navigate } from '../nav';
import type { Example, Occurrence } from './familiar';

/** A bracket-syntax example read aloud by its readings (私[わたし]は → わたしは), so the voice can't misread it. */
export const readingText = (ruby: string) => parseRubyText(ruby).map((part) => part.reading ?? part.text).join('');

/** A lesson's own worked sentence, with its sound and its English. */
export function WorkedExample({ ja, en }: { ja: string; en: string }) {
  return (
    <div className="grammar-example">
      <p className="grammar-example-ja" lang="ja">
        <RubyText text={ja} />
        <SpeakButton text={readingText(ja)} />
      </p>
      <p className="muted">{en}</p>
    </div>
  );
}

/** A row's sentence: a corpus one has no more than `PatternExample`; a saved one also has its moments. */
export type RowExample = PatternExample & Partial<Pick<Example, 'source' | 'keys' | 'url' | 'occurrences'>>;

const AI_TITLE = 'Translated by the AI on this PC; it may be wrong';

/** The sentence with furigana, the found pieces marked. */
export function MarkedSentence({ example }: { example: Pick<PatternExample, 'breakdown' | 'highlight'> }) {
  const marked = new Set(example.highlight);
  return (
    <>
      {example.breakdown.pieces.map((piece, i) =>
        piece.kind === 'punctuation' ? (
          <span key={piece.start}>{piece.text}</span>
        ) : (
          <RubyText key={piece.start} segments={piece.furigana} className={marked.has(i) ? 'pattern-mark' : undefined} />
        ),
      )}
    </>
  );
}

/** What a sentence says, by its readings. */
export const spokenText = (example: Pick<PatternExample, 'breakdown'>): string =>
  example.breakdown.pieces
    .map((piece) => (piece.kind === 'punctuation' ? piece.text : piece.furigana.map((part) => part.reading ?? part.text).join('')))
    .join('');

/** The line's own sound when a record of it has a clip here, else a computer voice: two buttons with two names. */
export function ExampleAudio({ keys, text, label = 'Read it in a computer voice' }: { keys: readonly string[]; text: string; label?: string }) {
  const [clip, setClip] = useState<string | null>(null);
  const wanted = keys.join('\n');
  useEffect(() => {
    let active = true;
    setClip(null);
    void (async () => {
      for (const key of wanted ? wanted.split('\n') : []) {
        if (await hasClipFor(key)) return active && setClip(key);
      }
    })();
    return () => {
      active = false;
    };
  }, [wanted]);
  return clip ? <ClipButton lineKey={clip} /> : <SpeakButton text={text} label={label} />;
}

const openLine = (key: string) => navigate({ section: 'mined', lineKey: key });

const DeleteLine = ({ onClick }: { onClick: () => void }) => (
  <button className="saved-line-delete" title="Delete this saved line" aria-label="Delete this saved line" onClick={onClick}>
    ×
  </button>
);

/** The other videos, songs or pages the same line was saved from, each opening its own. */
function Also({ moments, text, onDelete }: { moments: readonly Occurrence[]; text: string; onDelete?: (key: string) => void }) {
  return (
    <details className="example-also">
      <summary>Also in {moments.length} more</summary>
      <ul>
        {moments.map((moment) => (
          <li key={moment.keys[0]}>
            <span className="muted">{moment.source}</span>
            <ExampleAudio keys={moment.keys} text={text} />
            <button className="link" data-focus={`open:${moment.keys[0]}`} onClick={() => openLine(moment.keys[0])}>
              Open line
            </button>
            {onDelete && <DeleteLine onClick={() => onDelete(moment.keys[0])} />}
            {moment.english && (
              <p className="muted" title={moment.englishAi ? AI_TITLE : undefined}>
                {moment.englishAi && <span className="ai-mark">✦ </span>}
                {moment.english}
              </p>
            )}
          </li>
        ))}
      </ul>
    </details>
  );
}

/** One sentence: Japanese, its English, where it is from, its sound, and the way to it. `actions` and `below` add to the row. */
export function ExampleRow({
  example,
  actions,
  below,
  onDelete,
}: {
  example: RowExample;
  actions?: ReactNode;
  below?: ReactNode;
  onDelete?: (key: string) => void;
}) {
  const text = example.breakdown.pieces.map((p) => p.text).join('');
  const key = example.savedKey;
  const source = example.source ?? example.sourceTitle;
  return (
    <li>
      <p className="grammar-sentence" lang="ja">
        <MarkedSentence example={example} />
      </p>
      {example.english && (
        <p className="muted" title={example.englishAi ? AI_TITLE : undefined}>
          {example.englishAi && <span className="ai-mark">✦ </span>}
          {example.english}
        </p>
      )}
      <div className="example-meta">
        {source &&
          (example.url ? (
            <a className="muted" href={example.url} target="_blank" rel="noreferrer noopener">
              ▶ {source}
            </a>
          ) : (
            <span className="muted">{source}</span>
          ))}
        <ExampleAudio keys={example.keys ?? (key ? [key] : [])} text={spokenText(example)} />
        {key ? (
          <button className="link" data-focus={`open:${key}`} onClick={() => openLine(key)}>
            Open line
          </button>
        ) : (
          <button className="link" data-focus={`breakdown:${text}`} onClick={() => navigate({ section: 'breakdown', text })}>
            Break it down
          </button>
        )}
        {actions}
        {onDelete && key && <DeleteLine onClick={() => onDelete(key)} />}
      </div>
      {example.occurrences && example.occurrences.length > 0 && <Also moments={example.occurrences} text={spokenText(example)} onDelete={onDelete} />}
      {below}
    </li>
  );
}

export function ExampleList({ title, examples, empty, children }: { title: string; examples: RowExample[] | null; empty: string; children?: ReactNode }) {
  return (
    <section className="grammar-examples">
      <p className="section-title">{title}</p>
      {examples === null ? (
        <p className="muted">Finding sentences that really use it…</p>
      ) : examples.length === 0 ? (
        <p className="muted">{empty}</p>
      ) : (
        <ul>
          {examples.map((example) => (
            <ExampleRow key={example.breakdown.text} example={example} />
          ))}
        </ul>
      )}
      {children}
    </section>
  );
}
