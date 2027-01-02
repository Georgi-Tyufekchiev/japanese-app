/**
 * "Try another example": up to three sentences with the pattern, the meaning asked before it is shown (round.ts). In
 * place on a pattern's page and under a pattern in Mined lines. Nothing is graded, logged or stored.
 */
import { useEffect, useRef, useState, type Ref } from 'react';

import { breakDownText } from '@/services/db/breakdown';
import type { GrammarPattern } from '@/utils/grammarPatterns';
import type { Piece } from '@/utils/sentence';

import { RubyText } from '../../ui/RubyText';
import { useKeysPanel } from '../KeysPanel';
import { navigate } from '../nav';
import { keepPractice, readPractice, trail, type Origin } from '../trail';
import { ExampleAudio, MarkedSentence, spokenText } from './ExampleList';
import { originId, plainExample, wantedPattern, type Example } from './familiar';
import { PILOT_PATTERNS, promptFor } from './prompts';
import {
  chooseItems,
  currentItem,
  ownText,
  practiceLabel,
  roundReducer,
  roundSummary,
  startRound,
  type Item,
  type Round,
  type RoundAction,
} from './round';
import { useFamiliar, type FamiliarState } from './useFamiliar';
import './practice.css';

/** A round with what it was started from, as the trail keeps it. */
interface Kept {
  from: string;
  round: Round;
}

const keep = (from: string, round: Round | null) => keepPractice(round ? ({ from, round } satisfies Kept) : undefined);

/**
 * The round to come back to: this pattern's, and not one started from another line (a rail click drops the line on
 * Grammar, so no line there takes any).
 */
export function keptRound(from: string, patternId: string): Round | null {
  const value = readPractice() as Kept | undefined;
  if (!value || value.round.patternId !== patternId) return null;
  return value.from === from || (from === '' && trail.store.getState().section === 'grammar') ? value.round : null;
}

/** The line and pattern of the round a Mined visit was left in. */
export function keptLineRound(): { line: string; pattern: string } | null {
  const value = readPractice() as Kept | undefined;
  return value ? { line: value.from, pattern: value.round.patternId } : null;
}

/** The pattern's own example, broken down and marked; null when the breakdown doesn't find the pattern in it. */
export async function ownExample(pattern: GrammarPattern): Promise<Example | null> {
  const breakdown = await breakDownText(ownText(pattern));
  const highlight = wantedPattern(pattern).match(breakdown);
  return highlight.length > 0 ? plainExample({ breakdown, highlight, english: pattern.example.en }, '') : null;
}

const AiSentence = () => (
  <span className="ai-mark" role="img" aria-label="Written by AI">
    ✦{' '}
  </span>
);

/** The question: the sentence, its sound, the prompt. Nothing here, seen or read out, says what it means. */
export function Question({ item, patternId, onReveal, cardRef }: { item: Item; patternId: string; onReveal: () => void; cardRef?: Ref<HTMLDivElement> }) {
  const { example } = item;
  return (
    <div className="practice-face" ref={cardRef} tabIndex={-1} role="group" aria-label="Question">
      <p className="practice-sentence" lang="ja">
        {item.own && <AiSentence />}
        <MarkedSentence example={example} />
        <ExampleAudio keys={example.keys} text={spokenText(example)} label="Listen" />
      </p>
      <p className="practice-prompt">{promptFor(patternId, example.breakdown.pieces, example.highlight)}</p>
      <div className="practice-actions">
        <button className="button" onClick={onReveal}>
          Reveal
        </button>
      </div>
    </div>
  );
}

/** The words the breakdown undid into a form, as built: 撮る → 撮ってもいい. */
export function builtForms(pieces: readonly Piece[], highlight: readonly number[]) {
  if (highlight.length === 0) return [];
  return [Math.min(...highlight) - 1, ...highlight].flatMap((i) => {
    const piece = pieces[i];
    return piece?.kind === 'word' && piece.match.steps.length > 0 ? [piece] : [];
  });
}

export function Answer({
  item,
  pattern,
  onAct,
  onOpenWord,
  cardRef,
}: {
  item: Item;
  pattern: GrammarPattern;
  onAct: (action: 'got' | 'again' | 'skip') => void;
  onOpenWord: (wordId: number) => void;
  cardRef?: Ref<HTMLDivElement>;
}) {
  const { example } = item;
  const marked = new Set(example.highlight);
  return (
    <div className="practice-face" ref={cardRef} tabIndex={-1} role="group" aria-label="Answer">
      <p className="practice-sentence" lang="ja">
        {item.own && <AiSentence />}
        {example.breakdown.pieces.map((piece, i) =>
          piece.kind === 'word' ? (
            <button key={piece.start} className={`practice-word${marked.has(i) ? ' pattern-mark' : ''}`} data-focus={`practice-word:${i}`} onClick={() => onOpenWord(piece.match.word.id)}>
              <RubyText segments={piece.furigana} />
            </button>
          ) : piece.kind === 'punctuation' ? (
            <span key={piece.start}>{piece.text}</span>
          ) : (
            <RubyText key={piece.start} segments={piece.furigana} className={marked.has(i) ? 'pattern-mark' : undefined} />
          ),
        )}
        <ExampleAudio keys={example.keys} text={spokenText(example)} label="Listen again" />
      </p>
      <p className="practice-english">
        {item.own && <AiSentence />}
        {example.english}
      </p>
      {example.source && <p className="muted">{example.source}</p>}
      <div className="practice-reason">
        {builtForms(example.breakdown.pieces, example.highlight).map((piece) => (
          <p key={piece.start}>
            <span lang="ja">
              <RubyText segments={piece.match.word.furigana} /> → <RubyText segments={piece.furigana} />
            </span>
            <span className="muted"> {piece.match.steps.join(' · ')}</span>
          </p>
        ))}
        <p className="grammar-formation" lang="ja">
          <RubyText text={pattern.formation} />
        </p>
        <p>
          <RubyText text={pattern.meaning} />
        </p>
        <p className="muted">
          <RubyText text={pattern.note} />
        </p>
      </div>
      <div className="practice-actions">
        <button className="button sage" onClick={() => onAct('got')}>
          Got it <kbd>3</kbd>
        </button>
        <button className="button outline practice-again" onClick={() => onAct('again')}>
          Again <kbd>1</kbd>
        </button>
        <button className="button quiet" onClick={() => onAct('skip')}>
          Skip
        </button>
      </div>
    </div>
  );
}

/** A key's meaning in an open round, or null: the keys of any round (pc-reader.md 7.5). */
export function roundKey(key: string, revealed: boolean, onButton: boolean): 'reveal' | 'again' | 'got' | 'leave' | null {
  if (key === 'Escape') return 'leave';
  // Space on a button or link presses it.
  if (key === ' ') return revealed || onButton ? null : 'reveal';
  if (key === '1') return revealed ? 'again' : null;
  if (key === '3') return revealed ? 'got' : null;
  return null;
}

interface Props {
  pattern: GrammarPattern;
  origin?: Origin;
  /** The pattern's examples, as the page read them. */
  found: FamiliarState['found'];
  /** The learner opened or closed a round: the page puts away what says the answer. */
  onOpenChange?: (open: boolean) => void;
  /** This was just drawn because of that, in another place: focus the question, or the button once it is there. */
  takeFocus?: boolean;
}

export function PatternPractice(props: Props) {
  if (!PILOT_PATTERNS.includes(props.pattern.id)) return null;
  return <Practice key={`${props.pattern.id}\n${originId(props.origin)}`} {...props} />;
}

/** The practice under a pattern of a mined line, which lists no examples: it reads them itself. */
export function LinePractice(props: Omit<Props, 'found'>) {
  return PILOT_PATTERNS.includes(props.pattern.id) ? <ReadPractice {...props} /> : null;
}

function ReadPractice(props: Omit<Props, 'found'>) {
  return <PatternPractice {...props} found={useFamiliar(props.pattern, props.origin).found} />;
}

function Practice({ pattern, origin, found: familiar, onOpenChange, takeFocus = false }: Props) {
  const from = originId(origin);
  const [round, setRound] = useState<Round | null>(() => keptRound(from, pattern.id));
  // Undefined until it is broken down.
  const [own, setOwn] = useState<Example | null>();
  const card = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  // Focus moves only after the learner did something here, never when a round comes back with Back.
  const moved = useRef(takeFocus);

  useEffect(() => {
    let active = true;
    ownExample(pattern).then(
      (example) => active && setOwn(example),
      () => active && setOwn(null),
    );
    return () => {
      active = false;
    };
  }, [pattern]);

  const change = (next: Round | null) => {
    moved.current = true;
    keep(from, next);
    setRound(next);
    if ((next === null) !== (round === null)) onOpenChange?.(next !== null);
  };
  const act = (action: RoundAction) => round && change(roundReducer(round, action));

  // Every render: the button is only there once the examples are read.
  useEffect(() => {
    if (!moved.current) return;
    const target = round ? card.current : opener.current;
    if (!target) return;
    moved.current = false;
    target.focus();
  });

  useEffect(() => {
    if (!round) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey || useKeysPanel.getState().shown) return;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      const done = currentItem(round) === null;
      const meant = roundKey(event.key, round.revealed || done, target?.closest('button, a, summary') != null);
      if (!meant || (done && meant !== 'leave')) return;
      event.preventDefault();
      act({ type: meant });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // Without examples there is no action; the lesson on the page stays.
  const choose = (done: readonly Example[]) => (familiar && familiar !== 'failed' && own !== undefined ? chooseItems(pattern, familiar, own, done) : []);
  const items = choose([]);
  if (!round) {
    const label = practiceLabel(items);
    return label ? (
      <div className="practice">
        <button className="button quiet" ref={opener} data-focus="practice-open" onClick={() => change(startRound(pattern.id, items))}>
          {label}
        </button>
      </div>
    ) : null;
  }

  const item = currentItem(round);
  const others = item ? [] : choose(round.items.map((i) => i.example));
  return (
    <section className="practice open" aria-label="Practice">
      <header className="practice-head">
        <span className="muted">{item ? `${round.at + 1} of ${round.queue.length}` : ''}</span>
        <button className="link" onClick={() => act({ type: 'leave' })}>
          Close <kbd>Esc</kbd>
        </button>
      </header>
      {item && !round.revealed && <Question key={`q${round.at}`} cardRef={card} item={item} patternId={pattern.id} onReveal={() => act({ type: 'reveal' })} />}
      {item && round.revealed && (
        <Answer
          key={`a${round.at}`}
          cardRef={card}
          item={item}
          pattern={pattern}
          onAct={(type) => act({ type })}
          onOpenWord={(wordId) => navigate({ section: 'words', wordId, from: origin })}
        />
      )}
      {!item && (
        <div className="practice-face" ref={card} tabIndex={-1} role="group" aria-label="Round over">
          <p className="practice-prompt">{roundSummary(round)}</p>
          {others.length > 0 && (
            <div className="practice-actions">
              <button className="button" onClick={() => act({ type: 'retry', items: others })}>
                Once more
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
