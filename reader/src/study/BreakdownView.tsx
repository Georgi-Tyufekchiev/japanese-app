import { useEffect, useMemo, useRef, useState } from 'react';

import { addToBreakdownHistory, breakDownText, getBreakdownHistory, type HistoryEntry, type SentenceBreakdown } from '@/services/db/breakdown';
import { getWordKnowledge, setWordKnown } from '@/services/db/wordStates';
import type { WordKnowledge } from '@/types/kanji';
import { findPattern, GRAMMAR_PATTERNS } from '@/utils/grammarPatterns';
import { stripRuby } from '@/utils/ruby';
import { sentenceCards, type PhraseRole } from '@/utils/sentenceCard';

import { gloss } from '../ui/gloss';
import { RubyText } from '../ui/RubyText';
import { SpeakButton } from '../ui/SpeakButton';
import { TRY_SENTENCES } from './breakdownExamples';
import { navigate, useNavTarget } from './nav';
import { PieceDetail } from './PieceDetail';
import { ReadsAs } from './ReadsAs';
import { PageHeader } from '../ui/PageHeader';

/** One line of Japanese at a time, as a subtitle line is (docs/pc-reader.md 10.2: a line at most 500 characters). */
const MAX_LINE = 500;
const HISTORY_SHOWN = 10;

/** The sentence card's roles that carry the sentence get a colour; the rest stay quiet (as on the phone). */
function roleClass(role: PhraseRole): string {
  if (role === 'predicate') return 'role-core';
  if (role === 'topic' || role === 'subject' || role === 'object') return 'role-main';
  if (role === 'describes' || role === 'of') return 'role-describes';
  return '';
}

/**
 * A sentence, read on the PC (docs/pc-reader.md 4.9, 6.9): written large as an interlinear gloss (furigana above each
 * word, a few words of English under it, an underline in its known-word colour), the sentence card's code-made parts
 * under it (type, how it is built, notes), and the chosen word's details beside it. ← → move between words.
 */
export function BreakdownView() {
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ breakdown: SentenceBreakdown } | null>(null);
  const [knowledge, setKnowledge] = useState<Map<number, WordKnowledge>>(new Map());
  const [selected, setSelected] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  // Set once a sentence has been asked for (typed, from Ctrl+K or a link), so the latest one isn't opened over it.
  const asked = useRef(false);

  useEffect(() => {
    void getBreakdownHistory().then(setHistory, () => undefined);
  }, [result]);

  const run = async (input: string = text) => {
    const line = input.trim().slice(0, MAX_LINE);
    if (!line) return;
    asked.current = true;
    setError(null);
    try {
      const breakdown = await breakDownText(line);
      const ids = breakdown.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : []));
      setKnowledge(await getWordKnowledge(ids));
      setResult({ breakdown });
      setSelected(Math.max(0, breakdown.pieces.findIndex((p) => p.kind === 'word')));
      void addToBreakdownHistory(line);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // A sentence pasted into Ctrl+K arrives here, broken down at once.
  useNavTarget('breakdown', (target) => {
    setText(target.text.slice(0, MAX_LINE));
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

  const pieces = useMemo(() => result?.breakdown.pieces ?? [], [result]);
  // The grammar patterns this sentence uses, each a link to its page in Grammar.
  const patterns = useMemo(() => (pieces.length > 0 ? GRAMMAR_PATTERNS.filter((p) => findPattern(p, pieces).length > 0) : []), [pieces]);
  const content = useMemo(() => pieces.map((p, i) => ({ p, i })).filter(({ p }) => p.kind !== 'punctuation'), [pieces]);
  const phrases = result?.breakdown.phrases;
  const cards = useMemo(() => sentenceCards(pieces, { phrases }), [pieces, phrases]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (!result || event.altKey || event.ctrlKey || target?.closest('textarea, input, select')) return;
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      const at = content.findIndex(({ i }) => i === selected);
      const next = content[Math.min(content.length - 1, Math.max(0, at + (event.key === 'ArrowRight' ? 1 : -1)))];
      if (next) setSelected(next.i);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [result, content, selected]);

  const chosen = pieces[selected];
  const toggleKnown = async (wordId: number) => {
    const next = await setWordKnown(wordId, knowledge.get(wordId) !== 'known');
    setKnowledge((k) => new Map(k).set(wordId, next));
  };

  return (
    <div className="view breakdown">
      <PageHeader title="Breakdown" />
      <div className="breakdown-bar">
        <textarea
          className="breakdown-input"
          lang="ja"
          rows={1}
          maxLength={MAX_LINE}
          value={text}
          placeholder="Paste a sentence: もう食べられなかったって言ってたじゃん"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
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
        <div className="recent-strip" aria-label="Recent sentences">
          <span className="section-title">Recent</span>
          {history.slice(0, HISTORY_SHOWN).map((entry) => (
            <button
              key={entry.id}
              className={`recent-chip${result?.breakdown.text === entry.text ? ' on' : ''}`}
              lang="ja"
              title={entry.text}
              onClick={() => {
                setText(entry.text);
                void run(entry.text);
              }}
            >
              {entry.text}
            </button>
          ))}
        </div>
      )}
      {error && <p className="error">{error}</p>}

      {!result ? (
        <section className="try" aria-label="Try one of these">
          <h2 className="section-title">Try one of these</h2>
          <ul>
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
        <div className="breakdown-layout">
          <div className="breakdown-reading">
            {cards[0] && <p className="sentence-type">{cards.map((c) => c.type.label).join(' · ')}</p>}
            <p className="interlinear" lang="ja">
              {pieces.map((piece, index) =>
                piece.kind === 'punctuation' ? (
                  <span key={index} className="token punctuation">
                    <span className="token-text">{piece.text}</span>
                  </span>
                ) : (
                  <button
                    key={index}
                    className={`token token-${piece.kind}${piece.kind === 'word' ? ` known-${knowledge.get(piece.match.word.id) ?? 'new'}` : ''}${index === selected ? ' chosen' : ''}`}
                    onClick={() => setSelected(index)}
                  >
                    <RubyText segments={piece.furigana} className="token-text" />
                    <span className="token-gloss" lang="en">
                      {gloss(piece)}
                    </span>
                  </button>
                ),
              )}
            </p>
            <p className="muted breakdown-meta">
              <SpeakButton text={result.breakdown.text} label="Read the sentence aloud" /> <kbd>←</kbd> <kbd>→</kbd> words · underlines: <span className="key-new">new</span>,{' '}
              <span className="key-learning">learning</span>, <span className="key-known">known</span>
            </p>

            <ReadsAs text={result.breakdown.text} />

            {patterns.length > 0 && (
              <section className="card sentence-grammar">
                <h2 className="section-title">Grammar in this sentence</h2>
                <div className="grammar-links">
                  {patterns.map((p) => (
                    <button key={p.id} className="grammar-link" onClick={() => navigate({ section: 'grammar', patternId: p.id })}>
                      <span lang="ja">{stripRuby(p.title)}</span>
                      <span className="muted">
                        <RubyText text={p.meaning} />
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {cards.map((card, n) => (
              <section key={n} className="card sentence-card">
                <h2 className="section-title">How it's built</h2>
                <div className="phrases">
                  {card.phrases.map((phrase) => (
                    <button
                      key={`${phrase.first}:${phrase.text}`}
                      className={`phrase ${roleClass(phrase.role)}`}
                      onClick={() => setSelected(phrase.head ? pieces.indexOf(phrase.head) : phrase.first)}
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

          <aside className="word-pane piece-pane">
            {chosen && chosen.kind !== 'punctuation' ? (
              <PieceDetail
                piece={chosen}
                breakdown={result.breakdown}
                knowledge={chosen.kind === 'word' ? (knowledge.get(chosen.match.word.id) ?? 'new') : null}
                onToggleKnown={toggleKnown}
              />
            ) : (
              <p className="muted">Choose a word.</p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
