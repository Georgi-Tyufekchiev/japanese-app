import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { addToBreakdownHistory, breakDownText, getBreakdownHistory, type HistoryEntry } from '@/services/db/breakdown';
import { getWordKnowledge, setWordKnown } from '@/services/db/wordStates';
import { findPattern, GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';
import { sentenceCards } from '@/utils/sentenceCard';

import { PageHeader } from '../ui/PageHeader';
import { RubyText } from '../ui/RubyText';
import { SpeakButton } from '../ui/SpeakButton';
import { TRY_SENTENCES } from './breakdownExamples';
import { Interlinear, roleClass } from './Interlinear';
import { navigate, useNavTarget } from './nav';
import { PieceDetail } from './PieceDetail';
import { ReadsAs } from './ReadsAs';
import { setBreakdown, useKeptScroll, useReading } from './readingState';

/** One line of Japanese at a time, as a subtitle line is (docs/pc-reader.md 10.2: a line at most 500 characters). */
const MAX_LINE = 500;
const HISTORY_SHOWN = 10;

const wordIds = (pieces: readonly { kind: string; match?: { word: { id: number } } }[]) =>
  pieces.flatMap((p) => (p.kind === 'word' && p.match ? [p.match.word.id] : []));

/**
 * A sentence, read on the PC (docs/pc-reader.md 4.9, 6.9): written large as an interlinear gloss (furigana above each
 * word, a few words of English under it, an underline in its known-word colour), the chosen word's details beside it,
 * then its grammar and the sentence card's code-made parts. ← → move between words. Coming back finds it as it was.
 */
export function BreakdownView() {
  const { input: text, result, selected } = useReading((s) => s.breakdown);
  const setText = (input: string) => setBreakdown({ input });
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Set once a sentence has been asked for (typed, from Ctrl+K, a link or the last visit), so the latest one isn't opened over it.
  const asked = useRef(result !== null);
  const view = useRef<HTMLDivElement>(null);
  const main = useRef<HTMLElement | null>(null);

  useEffect(() => {
    void getBreakdownHistory().then(setHistory, () => undefined);
  }, [result?.breakdown]);

  // Words may have been marked elsewhere since the last visit.
  useEffect(() => {
    const kept = useReading.getState().breakdown.result;
    if (!kept) return;
    void getWordKnowledge(wordIds(kept.breakdown.pieces)).then((knowledge) => {
      if (useReading.getState().breakdown.result?.breakdown === kept.breakdown) setBreakdown({ result: { breakdown: kept.breakdown, knowledge } });
    });
  }, []);

  // The pane that scrolls; before useKeptScroll's own layout effect.
  useLayoutEffect(() => {
    main.current = view.current?.closest<HTMLElement>('.main') ?? null;
  }, []);
  useKeptScroll(
    main,
    result !== null,
    () => useReading.getState().breakdown.scroll,
    (scroll) => setBreakdown({ scroll }),
  );

  const run = async (input: string = text) => {
    const line = input.trim().slice(0, MAX_LINE);
    if (!line) return;
    asked.current = true;
    setError(null);
    try {
      const breakdown = await breakDownText(line);
      const knowledge = await getWordKnowledge(wordIds(breakdown.pieces));
      setBreakdown({ result: { breakdown, knowledge }, selected: Math.max(0, breakdown.pieces.findIndex((p) => p.kind === 'word')) });
      void addToBreakdownHistory(line);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // A sentence pasted into Ctrl+K arrives here, broken down at once.
  useNavTarget('breakdown', (target) => {
    asked.current = true;
    setBreakdown({ input: target.text.slice(0, MAX_LINE), scroll: 0 });
    if (main.current) main.current.scrollTop = 0;
    void run(target.text);
  });

  // The page opens on the latest sentence, broken down, rather than empty.
  useEffect(() => {
    if (asked.current || result || history.length === 0) return;
    setText(history[0].text);
    void run(history[0].text);
    // Only when the history first arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history]);

  const pieces = useMemo(() => result?.breakdown.pieces ?? [], [result?.breakdown]);
  // The grammar patterns this sentence uses, each a link to its page in Grammar.
  const patterns = useMemo(() => (pieces.length > 0 ? GRAMMAR_PATTERNS.filter((p) => findPattern(p, pieces).length > 0) : []), [pieces]);
  const content = useMemo(() => pieces.flatMap((p, i) => (p.kind === 'punctuation' ? [] : [i])), [pieces]);
  const phrases = result?.breakdown.phrases;
  const cards = useMemo(() => sentenceCards(pieces, { phrases }), [pieces, phrases]);
  const at = content.indexOf(selected);
  const select = (index: number) => setBreakdown({ selected: index });
  const step = (by: -1 | 1) => {
    const next = content[Math.min(content.length - 1, Math.max(0, at + by))];
    if (next !== undefined) select(next);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (!result || event.altKey || event.ctrlKey || target?.closest('textarea, input, select')) return;
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      step(event.key === 'ArrowRight' ? 1 : -1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const chosen = pieces[selected];
  const toggleKnown = async (wordId: number) => {
    if (!result) return;
    const next = await setWordKnown(wordId, result.knowledge.get(wordId) !== 'known');
    const now = useReading.getState().breakdown.result;
    if (now) setBreakdown({ result: { ...now, knowledge: new Map(now.knowledge).set(wordId, next) } });
  };

  return (
    <div className="view breakdown" ref={view}>
      <PageHeader title="Breakdown" />
      <div className="breakdown-bar">
        <textarea
          className="breakdown-input"
          lang="ja"
          rows={1}
          maxLength={MAX_LINE}
          aria-label="Sentence"
          value={text}
          placeholder="Paste a sentence: もう食べられなかったって言ってたじゃん"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void run();
            }
          }}
        />
        <button className="button" onClick={() => void run()} disabled={!text.trim()}>
          Break down <kbd>Enter</kbd>
        </button>
      </div>
      {history.length > 0 && (
        <div className="recent-strip" role="group" aria-label="Recent sentences">
          <span className="recent-label muted">Recent</span>
          <ScrollRow>
            {history.slice(0, HISTORY_SHOWN).map((entry) => (
              <button
                key={entry.id}
                className="pill recent-chip"
                aria-pressed={result?.breakdown.text === entry.text}
                lang="ja"
                title={entry.text}
                onClick={() => {
                  setText(entry.text);
                  void run(entry.text);
                }}
              >
                <span>{entry.text}</span>
              </button>
            ))}
          </ScrollRow>
        </div>
      )}
      {error && <p className="error">{error}</p>}

      {!result ? (
        <section className="try" aria-label="Try one of these">
          <h2 className="section-title">Try one of these</h2>
          <ul className="row-list">
            {TRY_SENTENCES.map((sentence) => (
              <li key={sentence.id}>
                <button
                  className="try-sentence"
                  onClick={() => {
                    setText(sentence.japanese);
                    void run(sentence.japanese);
                  }}
                >
                  <span lang="ja">{sentence.japanese}</span>
                  <span className="muted">{sentence.english}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <div className="split breakdown-split">
          <div className="bd-sentence">
            <div className="bd-head">
              {cards[0] && <p className="sentence-type">{cards.map((c) => c.type.label).join(' · ')}</p>}
              <SpeakButton text={result.breakdown.text} label="Read the sentence aloud" shown="Listen" />
            </div>
            <Interlinear pieces={pieces} knowledge={result.knowledge} selected={selected} onSelect={select} />
            <p className="muted underline-key">
              Underlines: <span className="key-new">new</span> <span className="key-learning">learning</span> <span className="key-known">known</span>
            </p>
            <ReadsAs text={result.breakdown.text} />
          </div>

          <aside className="side bd-inspector" aria-label="The chosen word">
            {content.length > 1 && (
              <div className="bd-steps">
                <StepButton label="Previous word" keys="←" path="M10 3 5 8l5 5" disabled={at <= 0} onClick={() => step(-1)} />
                <StepButton label="Next word" keys="→" path="m6 3 5 5-5 5" disabled={at >= content.length - 1} onClick={() => step(1)} />
              </div>
            )}
            <div className="piece-pane" aria-live="polite">
              {chosen && chosen.kind !== 'punctuation' ? (
                <PieceDetail
                  key={selected}
                  piece={chosen}
                  breakdown={result.breakdown}
                  knowledge={chosen.kind === 'word' ? (result.knowledge.get(chosen.match.word.id) ?? 'new') : null}
                  onToggleKnown={toggleKnown}
                />
              ) : (
                <p className="muted">Choose a word.</p>
              )}
            </div>
          </aside>

          <div className="bd-more">
            {patterns.length > 0 && (
              <section className="sentence-grammar">
                <h2 className="section-title">Grammar in this sentence</h2>
                <ul className="row-list">
                  {patterns.map((p) => (
                    <li key={p.id}>
                      <button className="grammar-link" onClick={() => navigate({ section: 'grammar', patternId: p.id })}>
                        <span className="grammar-link-title" lang="ja">
                          {stripRuby(p.title)}
                        </span>
                        <span className="muted">
                          <RubyText text={p.meaning} />
                        </span>
                        <span className="arrow-link">Grammar →</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {cards.map((card, n) => (
              <section key={n} className="sentence-card">
                <h2 className="section-title">How it's built</h2>
                <div className="phrases">
                  {card.phrases.map((phrase) => (
                    <button
                      key={`${phrase.first}:${phrase.text}`}
                      className={`phrase ${roleClass(phrase.role)}`}
                      onClick={() => select(phrase.head ? pieces.indexOf(phrase.head) : phrase.first)}
                    >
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
                    </button>
                  ))}
                </div>
                {card.notes.length > 0 && (
                  <>
                    <h2 className="section-title">Notes</h2>
                    <ul className="notes">
                      {card.notes.map((note) => (
                        <li key={note}>{note}</li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** One line that scrolls sideways, by the wheel too; a side fades while there is more beyond it. */
function ScrollRow({ children }: { children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const measure = () => {
    const el = row.current;
    if (!el) return;
    const left = el.scrollLeft > 1;
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setMore((m) => (m.left === left && m.right === right ? m : { left, right }));
  };
  useEffect(measure);
  useEffect(() => {
    const el = row.current!;
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    // Not React's onWheel, which can't keep the page from scrolling too.
    const onWheel = (event: WheelEvent) => {
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const before = el.scrollLeft;
      el.scrollLeft += event.deltaY;
      if (el.scrollLeft !== before) event.preventDefault();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      resized.disconnect();
      el.removeEventListener('wheel', onWheel);
    };
  }, []);
  return (
    <div
      ref={row}
      className={`recent-chips${more.left ? ' more-left' : ''}${more.right ? ' more-right' : ''}`}
      onScroll={measure}
      // Chrome leaves a partly visible button where it is on focus.
      onFocus={(event) => event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' })}
    >
      {children}
    </div>
  );
}

function StepButton({ label, keys, path, disabled, onClick }: { label: string; keys: string; path: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className="button small quiet bd-step" aria-label={label} title={`${label} (${keys})`} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={path} />
      </svg>
    </button>
  );
}
