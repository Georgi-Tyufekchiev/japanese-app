import { useMemo, type ReactNode } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';
import { getPattern, patternsInLine, type GrammarPattern } from '@/utils/grammarPatterns';
import { sentenceCards } from '@/utils/sentenceCard';

import { patternName } from '../overlay/GrammarCard';
import { RubyText } from '../ui/RubyText';
import { Interlinear, roleClass } from './Interlinear';
import { navigate } from './nav';

/** A pattern of the line: its name and meaning, and folded under them its formation and what to keep in mind. */
function PatternBlock({ pattern, label, open, onToggle }: { pattern: GrammarPattern; label?: string; open?: boolean; onToggle?: (open: boolean) => void }) {
  return (
    <li className={`line-pattern${label ? ' line-pattern-main' : ''}`}>
      <details open={open ?? Boolean(label)} onToggle={(e) => onToggle?.(e.currentTarget.open)}>
        <summary>
          <span className="line-pattern-head">
            {label && <span className="pattern-chip-tag">{label}</span>}
            <span className="line-pattern-title" lang="ja">
              {patternName(pattern)}
            </span>
            <span className="pattern-chip-tag" style={{ color: `var(--jlpt-${pattern.level})` }}>
              N{pattern.level}
            </span>
            {pattern.mnn !== null && <span className="pattern-chip-tag">MNN {pattern.mnn}</span>}
          </span>
          <span className="line-pattern-meaning muted">
            <RubyText text={pattern.meaning} />
          </span>
        </summary>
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
      </details>
      <button className="arrow-link line-pattern-open" onClick={() => navigate({ section: 'grammar', patternId: pattern.id })}>
        Grammar page →
      </button>
    </li>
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
  before,
  song = false,
  pattern = null,
  patternLabel = 'This sentence’s pattern',
  onOpenWord,
  chosenPiece = null,
  onChoose,
  detail,
  openPatterns,
  onTogglePattern,
}: {
  breakdown: SentenceBreakdown;
  knowledge: ReadonlyMap<number, WordKnowledge>;
  english?: ReactNode;
  /** Shown over the sentence (the saved line's source row). */
  before?: ReactNode;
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
  /** The chosen piece's details, under the English. */
  detail?: ReactNode;
  /** Which patterns are unfolded, when the caller keeps them. */
  openPatterns?: readonly string[];
  onTogglePattern?: (id: string, open: boolean) => void;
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

  const block = (p: GrammarPattern, label?: string) => (
    <PatternBlock
      key={p.id}
      pattern={p}
      label={label}
      open={openPatterns?.includes(p.id)}
      onToggle={onTogglePattern && ((open) => onTogglePattern(p.id, open))}
    />
  );

  return (
    <>
      {before}
      {cards[0] && <p className="sentence-type">{cards.map((c) => c.type.label).join(' · ')}</p>}
      <Interlinear
        pieces={breakdown.pieces}
        knowledge={knowledge}
        selected={onChoose ? chosenPiece : undefined}
        onSelect={(index) => {
          if (onChoose) return onChoose(index);
          const piece = breakdown.pieces[index];
          if (piece.kind === 'word') onOpenWord(piece.match.word.id);
        }}
      />
      {english}
      {detail}

      <section>
        <h2 className="section-title">Grammar in this line</h2>
        {!chosen && patterns.length === 0 ? (
          <p className="muted">No pattern from the grammar list.</p>
        ) : (
          <ul className="line-patterns">
            {chosen && block(chosen, patternLabel)}
            {patterns.map((p) => block(p))}
          </ul>
        )}
      </section>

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
    </>
  );
}
