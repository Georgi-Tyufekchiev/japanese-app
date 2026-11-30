import { useMemo, type ReactNode } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';
import { getPattern, patternsInLine, type GrammarPattern } from '@/utils/grammarPatterns';
import { sentenceCards, type PhraseRole } from '@/utils/sentenceCard';

import { patternName } from '../overlay/GrammarCard';
import { gloss } from '../ui/gloss';
import { RubyText } from '../ui/RubyText';
import { navigate } from './nav';

function roleClass(role: PhraseRole): string {
  if (role === 'predicate') return 'role-core';
  if (role === 'topic' || role === 'subject' || role === 'object') return 'role-main';
  if (role === 'describes' || role === 'of') return 'role-describes';
  return '';
}

function PatternBlock({ pattern, label }: { pattern: GrammarPattern; label?: string }) {
  return (
    <div className={`line-pattern${label ? ' line-pattern-main' : ''}`}>
      <div className="line-pattern-head">
        {label && <span className="pattern-chip-tag">{label}</span>}
        <span className="line-pattern-title" lang="ja">
          {patternName(pattern)}
        </span>
        <span className="pattern-chip-tag" style={{ color: `var(--jlpt-${pattern.level})` }}>
          N{pattern.level}
        </span>
        {pattern.mnn !== null && <span className="pattern-chip-tag">MNN {pattern.mnn}</span>}
        <button className="link line-pattern-open" onClick={() => navigate({ section: 'grammar', patternId: pattern.id })}>
          Grammar page →
        </button>
      </div>
      <p>
        <RubyText text={pattern.meaning} />
      </p>
      <p className="line-pattern-formation" lang="ja">
        <RubyText text={pattern.formation} />
      </p>
      <ul className="line-pattern-points">
        {pattern.points.map((point) => (
          <li key={point}>
            <RubyText text={point} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * A broken-down sentence studied: its words with furigana and a few words of English (a click opens the word), the
 * English, how it is built, and the grammar it uses as refreshers, each one click from Study's Grammar page. Used by
 * the saved lines (Words → Saved lines) and by Narabekae's reveal. `pattern` is a grammar pattern id to show first
 * and by name (Narabekae's: found by id, since the reader's breakdown may not find what the pool's did).
 */
export function SentenceStudy({
  breakdown,
  knowledge,
  english,
  afterEnglish,
  song = false,
  pattern = null,
  patternLabel = 'This sentence’s pattern',
  onOpenWord,
  chosenPiece = null,
  onChoose,
  detail,
}: {
  breakdown: SentenceBreakdown;
  knowledge: ReadonlyMap<number, WordKnowledge>;
  english?: ReactNode;
  /** Shown between the English and "How it is built" (the saved line's source row). */
  afterEnglish?: ReactNode;
  song?: boolean;
  pattern?: string | null;
  patternLabel?: string;
  onOpenWord: (id: number) => void;
  /**
   * The piece shown in `detail` (Mined's pane): with `onChoose`, a click on a piece (a word or grammar) chooses it here
   * instead of opening the word in Words, as in Breakdown.
   */
  chosenPiece?: number | null;
  onChoose?: (index: number) => void;
  /** The chosen piece's details, under the line. */
  detail?: ReactNode;
}) {
  const cards = useMemo(() => sentenceCards(breakdown.pieces, { song, phrases: breakdown.phrases }), [breakdown, song]);
  const chosen = pattern ? getPattern(pattern) : undefined;
  // The least basic first (N3 before N5, later lessons before early ones), so を and です come last.
  const patterns = useMemo(
    () =>
      patternsInLine(breakdown.pieces)
        .filter((p) => p.id !== chosen?.id)
        .sort((a, b) => a.level - b.level || (b.mnn ?? 99) - (a.mnn ?? 99)),
    [breakdown, chosen],
  );

  return (
    <>
      {cards[0] && <p className="sentence-type">{cards.map((c) => c.type.label).join(' · ')}</p>}
      <p className="interlinear" lang="ja">
        {breakdown.pieces.map((piece, index) =>
          piece.kind === 'punctuation' ? (
            <span key={index} className="token punctuation">
              <span className="token-text">{piece.text}</span>
            </span>
          ) : (
            <button
              key={index}
              className={`token token-${piece.kind}${piece.kind === 'word' ? ` known-${knowledge.get(piece.match.word.id) ?? 'new'}` : ''}${onChoose && index === chosenPiece ? ' chosen' : ''}`}
              disabled={onChoose ? false : piece.kind !== 'word'}
              aria-pressed={onChoose ? index === chosenPiece : undefined}
              title={onChoose ? undefined : piece.kind === 'word' ? 'Open the word' : undefined}
              onClick={() => (onChoose ? onChoose(index) : piece.kind === 'word' && onOpenWord(piece.match.word.id))}
            >
              <RubyText segments={piece.furigana} className="token-text" />
              <span className="token-gloss" lang="en">
                {gloss(piece)}
              </span>
            </button>
          ),
        )}
      </p>
      {detail}
      {english}
      {afterEnglish}

      {cards.map((card, n) => (
        <section key={n}>
          <h2 className="section-title">How it&apos;s built</h2>
          <div className="phrases">
            {card.phrases.map((phrase) => (
              <span key={`${phrase.first}:${phrase.text}`} className={`phrase ${roleClass(phrase.role)}`}>
                <span className="phrase-label">{phrase.label}</span>
                <span className="phrase-text" lang="ja">
                  {phrase.text}
                </span>
                {phrase.english && <span className="phrase-english">{phrase.english}</span>}
              </span>
            ))}
          </div>
          {card.notes.length > 0 && (
            <ul className="notes">
              {card.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          )}
        </section>
      ))}

      <section>
        <h2 className="section-title">Grammar in this line</h2>
        {chosen && <PatternBlock pattern={chosen} label={patternLabel} />}
        {!chosen && patterns.length === 0 ? (
          <p className="muted">No pattern from the grammar list.</p>
        ) : (
          patterns.length > 0 && (
            <div className="line-patterns">
              {patterns.map((p) => (
                <PatternBlock key={p.id} pattern={p} />
              ))}
            </div>
          )
        )}
      </section>
    </>
  );
}
