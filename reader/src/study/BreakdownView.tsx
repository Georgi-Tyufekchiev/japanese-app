import { useState } from 'react';

import { breakDownText, type SentenceBreakdown } from '@/services/db/breakdown';
import type { Piece } from '@/utils/sentence';

import { RubyText } from '../ui/RubyText';
import { SentenceRuby } from '../ui/SentenceRuby';
import { navigate, useNavTarget } from './nav';

/** One line of Japanese at a time, as a subtitle line is (docs/pc-reader.md 10.2: a line at most 500 characters). */
const MAX_LINE = 500;

/**
 * Phase 1's check that the whole stack works (docs/pc-reader.md 12): a pasted sentence broken down by the shared
 * breakdown, from the reader's own database, with furigana. The PC's real sentence view comes with the reader.
 */
export function BreakdownView() {
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ breakdown: SentenceBreakdown; ms: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (input: string = text) => {
    const line = input.trim();
    if (!line) return;
    setError(null);
    try {
      const started = performance.now();
      const breakdown = await breakDownText(line);
      setResult({ breakdown, ms: Math.round(performance.now() - started) });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // A sentence pasted into Ctrl+K arrives here, broken down at once.
  useNavTarget('breakdown', (target) => {
    setText(target.text.slice(0, MAX_LINE));
    void run(target.text.slice(0, MAX_LINE));
  });

  return (
    <div className="view">
      <header className="view-header">
        <h1>Breakdown</h1>
        <p className="muted">Paste a sentence; Ctrl+Enter breaks it down.</p>
      </header>
      <textarea
        className="breakdown-input"
        lang="ja"
        rows={3}
        maxLength={MAX_LINE}
        value={text}
        placeholder="もう食べられなかったって言ってたじゃん"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.ctrlKey) {
            e.preventDefault();
            void run();
          }
        }}
      />
      <div>
        <button className="button" onClick={() => void run()} disabled={!text.trim()}>
          Break down
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {result && (
        <>
          <p className="breakdown-sentence">
            <SentenceRuby pieces={result.breakdown.pieces} />
          </p>
          <p className="muted">Broken down in {result.ms} ms.</p>
          <ul className="pieces">
            {result.breakdown.pieces.filter((p) => p.kind !== 'punctuation').map((piece) => (
              <PieceRow key={piece.start} piece={piece} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function PieceRow({ piece }: { piece: Exclude<Piece, { kind: 'punctuation' }> }) {
  return (
    <li className={`card piece-row piece-${piece.kind}`}>
      <RubyText segments={piece.furigana} className="piece-text" />
      {piece.kind === 'word' && (
        <div>
          <p>
            <button
              className="word-link piece-form"
              lang="ja"
              title="Open in Words"
              onClick={() => navigate({ section: 'words', wordId: piece.match.word.id })}
            >
              {piece.match.word.word}
            </button>{' '}
            {piece.match.word.meaning}
          </p>
          {piece.match.steps.length > 0 && <p className="muted">{piece.match.steps.join(' → ')}</p>}
        </div>
      )}
      {piece.kind === 'grammar' && (
        <div>
          <p>{piece.grammar.meaning}</p>
          <p className="muted">{piece.grammar.note}</p>
        </div>
      )}
      {piece.kind === 'unknown' && <p className="muted">Not in the dictionary</p>}
    </li>
  );
}
