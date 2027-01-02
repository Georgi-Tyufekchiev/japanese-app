import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import type { WordKnowledge } from '@/types/kanji';
import { getPattern, patternsInLine, type GrammarPattern } from '@/utils/grammarPatterns';
import { isAiTranslation } from '@/utils/savedLines';
import type { Piece } from '@/utils/sentence';
import { sentenceCards, type PhraseRole, type SentenceCard } from '@/utils/sentenceCard';

import { contextAt, type LineContext } from '../ai/context';
import { LineTranslation } from '../ai/LineTranslation';
import { useAiEnabled } from '../ai/useAiEnabled';
import { patternName } from '../overlay/GrammarCard';
import { glossIn } from '../ui/lineGloss';
import { RubyText } from '../ui/RubyText';
import { navigate } from './nav';
import { otherEnglish, type KnownEnglish } from './sentenceEnglish';
import type { Origin } from './trail';
import { groupUnits, lineUnits, notesBeyond, ownBreakdown, phraseRanges, sentenceParts, type SentencePart, type Unit } from './sentenceLayout';

/** The sentence card's roles that carry the sentence get a colour; the rest stay quiet (as on the phone). */
function roleClass(role: PhraseRole): string {
  if (role === 'predicate') return 'role-core';
  if (role === 'topic' || role === 'subject' || role === 'object') return 'role-main';
  if (role === 'describes' || role === 'of') return 'role-describes';
  return '';
}

/** The text the English is of, and the context its card would ask the AI with: where another version is looked for. */
interface Compared {
  text: string;
  context: LineContext | null;
}

/** English held for a sentence, the AI's marked ✦, a borrowed one saying whose it is. */
export function English({ english, compare }: { english: KnownEnglish; compare?: Compared }) {
  const ai = isAiTranslation(english.translationBy);
  return (
    <>
      <p className="sentence-english-known" title={ai ? '✦ AI translation; may be wrong' : undefined}>
        {ai && <span className="ai-mark">✦ </span>}
        {english.translation}
        {english.from && <span className="muted"> · {english.from}</span>}
      </p>
      {compare && <Compare english={english} {...compare} />}
    </>
  );
}

/** "Compare", closed, when another version of this English is held. Nothing to edit. */
function Compare({ english, text, context }: Compared & { english: KnownEnglish }) {
  const ai = useAiEnabled();
  // By value: callers build these anew on every render. The answer shows only under what it was read for.
  const key = JSON.stringify([text, context, english.translation, english.translationBy, ai]);
  const [found, setFound] = useState<{ key: string; other: KnownEnglish | null } | null>(null);
  useEffect(() => {
    let active = true;
    const [of, about, translation, translationBy, on] = JSON.parse(key) as [string, LineContext | null, string, string | null, boolean];
    void otherEnglish(of, about, { translation, translationBy }, on).then((other) => active && setFound({ key, other }));
    return () => {
      active = false;
    };
  }, [key]);
  return found?.key === key && found.other ? <Comparison key={key} other={found.other} /> : null;
}

export function Comparison({ other }: { other: KnownEnglish }) {
  return (
    <details className="english-compare">
      <summary className="muted">Compare</summary>
      <English english={other} />
    </details>
  );
}

/** What goes under an opened pattern row (Mined: its practice), and which rows are open. */
export interface RowExtra {
  open: ReadonlySet<string>;
  onToggle: (patternId: string, open: boolean) => void;
  render: (pattern: GrammarPattern) => ReactNode;
}

/** A pattern the sentence uses, on one line: the row opens its formation and points, → its page in Grammar. */
function PatternRow({ pattern, label, origin, extra }: { pattern: GrammarPattern; label?: string; origin?: Origin; extra?: RowExtra }) {
  const opened = extra?.open.has(pattern.id) ?? false;
  return (
    <li className={`line-pattern${label ? ' line-pattern-main' : ''}`}>
      <details open={label !== undefined || opened} onToggle={extra && ((e) => extra.onToggle(pattern.id, e.currentTarget.open))}>
        <summary>
          <span className="line-pattern-chevron" aria-hidden="true">
            ▾
          </span>
          {label && <span className="pattern-chip-tag">{label}</span>}
          <span className="line-pattern-title" lang="ja">
            {patternName(pattern)}
          </span>
          <span className="line-pattern-meaning">
            <RubyText text={pattern.meaning} />
          </span>
          <span className="pattern-chip-tag" style={{ color: `var(--jlpt-${pattern.level})` }}>
            N{pattern.level}
          </span>
          {pattern.mnn !== null && <span className="pattern-chip-tag">MNN {pattern.mnn}</span>}
        </summary>
        <div className="line-pattern-body">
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
          {/* Only the opened row reads examples. */}
          {opened && extra?.render(pattern)}
        </div>
      </details>
      <button
        className="line-pattern-open"
        title="Open in Grammar"
        aria-label={`Open ${patternName(pattern)} in Grammar`}
        onClick={() => navigate({ section: 'grammar', patternId: pattern.id, from: origin })}
      >
        Grammar →
      </button>
    </li>
  );
}

interface SentenceProps {
  breakdown: SentenceBreakdown;
  knowledge: ReadonlyMap<number, WordKnowledge>;
  onOpenWord: (id: number) => void;
  /** The piece shown in the word's details: with `onChoose`, a click chooses it here instead of opening it in Words. */
  chosenPiece?: number | null;
  onChoose?: (index: number) => void;
}

/** One word, its furigana and few words of English, with the punctuation that must not wrap away from it. */
function TokenUnit({ unit, marked, joined = false, breakdown, knowledge, onOpenWord, chosenPiece, onChoose }: SentenceProps & { unit: Unit; marked: boolean; joined?: boolean }) {
  const punctuation = (text: string) =>
    text && (
      <span className="token punctuation">
        <span className="token-text">{text}</span>
        {!joined && (
          <span className="token-gloss" aria-hidden="true">
            {'\u00a0'}
          </span>
        )}
      </span>
    );
  const index = unit.index;
  const piece = index === null ? null : breakdown.pieces[index];
  const chosen = onChoose !== undefined && index === chosenPiece;
  return (
    <span className="token-unit">
      {punctuation(unit.before)}
      {piece && piece.kind !== 'punctuation' && index !== null && (
        <button
          className={`token token-${piece.kind}${piece.kind === 'word' ? ` known-${knowledge.get(piece.match.word.id) ?? 'new'}` : ''}${marked ? ' in-phrase' : ''}${chosen ? ' chosen' : ''}`}
          data-piece={index}
          disabled={onChoose ? false : piece.kind !== 'word'}
          aria-pressed={onChoose ? chosen : undefined}
          title={onChoose ? undefined : piece.kind === 'word' ? 'Open the word' : undefined}
          onClick={() => (onChoose ? onChoose(index) : piece.kind === 'word' && onOpenWord(piece.match.word.id))}
        >
          <RubyText segments={piece.furigana} className="token-text" />
          {/* In a set phrase one English stands under the whole of it. */}
          {!joined && (
            <span className="token-gloss" lang="en" title={glossIn(breakdown, index)}>
              {glossIn(breakdown, index)}
            </span>
          )}
        </button>
      )}
      {punctuation(unit.after)}
    </span>
  );
}

function Phrases({
  card,
  ranges,
  pieces,
  chosenPiece,
  onChoose,
}: {
  card: SentenceCard;
  ranges: number[][];
  pieces: readonly Piece[];
  chosenPiece: number | null;
  onChoose?: (index: number) => void;
}) {
  return (
    <div className="phrases">
      {card.phrases.map((phrase, n) => {
        const inside = (
          <>
            <span className="phrase-label">{phrase.label}</span>
            <span className="phrase-text" lang="ja">
              {phrase.text}
            </span>
            {phrase.english && <span className="phrase-english">{phrase.english}</span>}
            {phrase.dependsOn != null && (
              <span className="phrase-attaches" lang="ja" title="The phrase this one belongs to">
                → {card.phrases[phrase.dependsOn]?.head?.text ?? card.phrases[phrase.dependsOn]?.text}
              </span>
            )}
          </>
        );
        const on = chosenPiece !== null && ranges[n].includes(chosenPiece);
        const className = `phrase ${roleClass(phrase.role)}${on ? ' on' : ''}`;
        // The head word where there is one, else the phrase's first piece.
        const head = ranges[n].find((i) => pieces[i] === phrase.head) ?? ranges[n][0];
        return onChoose ? (
          <button key={n} className={className} aria-pressed={on} onClick={() => onChoose(head)}>
            {inside}
          </button>
        ) : (
          <span key={n} className={className}>
            {inside}
          </span>
        );
      })}
    </div>
  );
}

const isTyping = (target: EventTarget | null) => Boolean((target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable]'));

/** ← → move between the words; a focused word's focus goes with the choice. */
function useWordKeys(root: RefObject<HTMLDivElement | null>, breakdown: SentenceBreakdown, chosenPiece: number | null, onChoose?: (index: number) => void) {
  useEffect(() => {
    if (!onChoose) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing || isTyping(event.target)) return;
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      const content = breakdown.pieces.flatMap((p, i) => (p.kind === 'punctuation' ? [] : [i]));
      const at = chosenPiece === null ? -1 : content.indexOf(chosenPiece);
      const next = content[Math.min(content.length - 1, Math.max(0, at + (event.key === 'ArrowRight' ? 1 : -1)))];
      if (next === undefined) return;
      event.preventDefault();
      if (next !== chosenPiece) onChoose(next);
      const token = root.current?.querySelector<HTMLElement>(`[data-piece="${next}"]`);
      if (document.activeElement?.hasAttribute('data-piece')) token?.focus();
      token?.scrollIntoView({ block: 'nearest' });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [root, breakdown, chosenPiece, onChoose]);
}

/**
 * A broken-down text studied, the same on Breakdown, a mined line and Narabekae's reveal. Sentence by sentence, in
 * reading order: the words with furigana and a few words of English, the English, the grammar it uses (each one click
 * from Study's Grammar page), how it is built, the notes. `pattern` is a grammar pattern id to show first and by name
 * (Narabekae's: found by id, since the reader's breakdown may not find what the pool's did).
 */
export function SentenceStudy({
  breakdown,
  knowledge,
  english,
  known,
  translate = false,
  inContext = false,
  afterEnglish,
  song = false,
  pattern = null,
  patternLabel = 'This sentence’s pattern',
  onOpenWord,
  chosenPiece = null,
  onChoose,
  detail,
  origin,
  rowExtra,
}: SentenceProps & {
  rowExtra?: RowExtra;
  /** The page this is on, passed to Grammar so it can offer the way back. */
  origin?: Origin;
  /** English for the whole text: shown once. Without it each sentence has its own, from `known` or `translate`. */
  english?: ReactNode;
  known?: ReadonlyMap<string, KnownEnglish>;
  /** Offer the AI's Translate button (✦, on a click only) for a sentence with no English. */
  translate?: boolean;
  /** Give the AI the sentences around the one it translates. */
  inContext?: boolean;
  /** Shown once, after the first English (the source row, the keys). */
  afterEnglish?: ReactNode;
  song?: boolean;
  pattern?: string | null;
  patternLabel?: string;
  /** The chosen piece's details, under its sentence. */
  detail?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  useWordKeys(root, breakdown, chosenPiece, onChoose);
  const chosen = pattern ? getPattern(pattern) : undefined;
  const sentences = useMemo(() => {
    const cards = sentenceCards(breakdown.pieces, { song, phrases: breakdown.phrases });
    return sentenceParts(breakdown.pieces).map((part: SentencePart, n) => {
      const card = cards[n];
      const pieces = breakdown.pieces.slice(part.start, part.end);
      // The least basic first (N3 before N5, later lessons before early ones), so を and です come last.
      const patterns = patternsInLine(pieces).sort((a, b) => a.level - b.level || (b.mnn ?? 99) - (a.mnn ?? 99));
      // The AI is asked about this sentence alone, and the answer is kept under its text.
      const own = ownBreakdown(breakdown, part);
      return { part, card, text: own.text, patterns, own, ranges: phraseRanges(breakdown.pieces, part, card.phrases), units: lineUnits(breakdown.pieces, part.from, part.to) };
    });
  }, [breakdown, song]);
  const several = sentences.length > 1;
  const texts = sentences.map((s) => s.text);
  const whole = english !== undefined;
  const above = whole && (
    <>
      {english}
      {afterEnglish}
    </>
  );

  return (
    <div className="sentence-study" ref={root}>
      {several && above}
      {sentences.map(({ part, card, text, patterns, own, ranges, units }, n) => {
        const shown = patterns.filter((p) => p.id !== chosen?.id);
        const notes = notesBeyond(card.notes, patterns.map((p) => p.meaning));
        const marked = ranges.find((r) => chosenPiece !== null && r.includes(chosenPiece)) ?? [];
        const here = chosenPiece !== null && chosenPiece >= part.from && chosenPiece < part.to;
        const token = (unit: Unit, u: number, joined: boolean) => (
          <TokenUnit
            key={u}
            unit={unit}
            joined={joined}
            marked={unit.index !== null && marked.includes(unit.index)}
            breakdown={breakdown}
            knowledge={knowledge}
            onOpenWord={onOpenWord}
            chosenPiece={chosenPiece}
            onChoose={onChoose}
          />
        );
        const held = known?.get(text);
        const context = inContext && several ? contextAt(texts, n, null) : null;
        return (
          <section key={part.start} className="sentence" aria-label={several ? `Sentence ${n + 1}` : undefined}>
            <p className="sentence-type">{card.type.label}</p>
            <p className="interlinear" lang="ja">
              {groupUnits(units, breakdown.setPhrases).map((group, g) =>
                group.phrase ? (
                  <span key={g} className="set-phrase">
                    <span className="set-phrase-words">{group.units.map((unit, u) => token(unit, u, true))}</span>
                    <span className="set-phrase-english" lang="en">
                      {group.phrase.meaning}
                    </span>
                  </span>
                ) : (
                  token(group.units[0], g, false)
                ),
              )}
            </p>
            {here && detail}
            {!several && above}
            {!whole && (held ? <English english={held} compare={{ text: own.text, context }} /> : translate && <LineTranslation line={own} context={context} />)}
            {!whole && n === 0 && afterEnglish}

            {((chosen && n === 0) || shown.length > 0) && (
              <>
                <h2 className="section-title">Grammar</h2>
                <ul className="line-patterns">
                  {chosen && n === 0 && <PatternRow pattern={chosen} label={patternLabel} origin={origin} extra={rowExtra} />}
                  {shown.map((p) => (
                    <PatternRow key={p.id} pattern={p} origin={origin} extra={rowExtra} />
                  ))}
                </ul>
              </>
            )}

            <h2 className="section-title">How it&apos;s built</h2>
            <Phrases card={card} ranges={ranges} pieces={breakdown.pieces} chosenPiece={chosenPiece} onChoose={onChoose} />

            {notes.length > 0 && (
              <>
                <h2 className="section-title">Notes</h2>
                <ul className="notes">
                  {notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </>
            )}
          </section>
        );
      })}
    </div>
  );
}
