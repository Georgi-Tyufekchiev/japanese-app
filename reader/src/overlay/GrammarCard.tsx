import { useEffect } from 'react';

import { findPattern, GRAMMAR_PATTERNS, patternPlace, type GrammarPattern } from '@/utils/grammarPatterns';
import type { Piece } from '@/utils/sentence';

import { RubyText } from '../ui/RubyText';
import { recordGrammarOpen } from './grammarTally';

/** The grammar patterns a line uses, in the list's order. */
export const linePatterns = (pieces: readonly Piece[]): GrammarPattern[] => GRAMMAR_PATTERNS.filter((p) => findPattern(p, pieces).length > 0);

/** A pattern's short name: 〜てから (the title before its English). */
export const patternName = (pattern: GrammarPattern): string => pattern.title.split(' — ')[0];

/**
 * A grammar point as a refresher (the learner has had it in class): where it sits (≈ N level, Minna no Nihongo
 * lesson), the meaning and how it is built. `compact` (over a video, in the transcript and lyrics) stops there, a
 * quick look while watching; without it the points to keep in mind and the example follow (Study). `onBack` returns
 * to what was there before.
 */
export function GrammarCard({ pattern, onBack, compact = false }: { pattern: GrammarPattern; onBack?: () => void; compact?: boolean }) {
  // Study's "From your videos" counts the refreshers opened over a video, as the word popup counts a lookup.
  useEffect(() => {
    if (compact) void recordGrammarOpen(pattern.id);
  }, [compact, pattern.id]);
  return (
    <div className="grammar-card" lang="en">
      <div className="grammar-card-top">
        {onBack && (
          <button className="grammar-card-back" onClick={onBack} aria-label="Back">
            ←
          </button>
        )}
        <span className="grammar-card-title" lang="ja">
          {pattern.title}
        </span>
      </div>
      <p className="grammar-card-place">{patternPlace(pattern)}</p>
      <p className="grammar-card-meaning">{pattern.meaning}</p>
      <p className="grammar-card-formation" lang="ja">
        {pattern.formation}
      </p>
      {!compact && (
        <>
          <ul className="grammar-card-points">
            {pattern.points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
          <p className="grammar-card-example" lang="ja">
            <RubyText text={pattern.example.ja} />
          </p>
          <p className="grammar-card-english">{pattern.example.en}</p>
        </>
      )}
    </div>
  );
}

/**
 * The quiet "Grammar: 〜てから · 〜ない" row under a word's card or in a line's card: each name opens the refresher.
 * Nothing shows when the line uses no pattern of the list.
 */
export function GrammarRow({ patterns, onOpen }: { patterns: readonly GrammarPattern[]; onOpen: (pattern: GrammarPattern) => void }) {
  if (patterns.length === 0) return null;
  return (
    <p className="grammar-row" lang="en">
      <span className="grammar-row-label">Grammar</span>
      {patterns.map((p) => (
        <button key={p.id} className="grammar-row-link" title={p.meaning} onClick={() => onOpen(p)} lang="ja">
          {patternName(p)}
        </button>
      ))}
    </p>
  );
}
