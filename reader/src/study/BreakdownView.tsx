import { useEffect, useMemo, useRef, useState } from 'react';

import { addToBreakdownHistory, breakDownText, getBreakdownHistory, type HistoryEntry, type SentenceBreakdown } from '@/services/db/breakdown';
import { saveLine } from '@/services/db/savedLines';
import { getWordKnowledge, setWordKnown } from '@/services/db/wordStates';
import type { WordKnowledge } from '@/types/kanji';

import { keptInContext } from '../ai/kept';
import { SpeakButton } from '../ui/SpeakButton';
import { TRY_SENTENCES } from './breakdownExamples';
import { navigate, useNavTarget } from './nav';
import { PieceDetail } from './PieceDetail';
import { ReadsAs } from './ReadsAs';
import { useSentenceRecords, type KnownEnglish } from './sentenceEnglish';
import { hasJapanese, ownBreakdown, sentenceParts } from './sentenceLayout';
import { sessionMemory, useKeptScroll } from './sessionMemory';
import { English, SentenceStudy } from './SentenceStudy';

/** One line of Japanese at a time, as a subtitle line is (docs/pc-reader.md 10.2: a line at most 500 characters). */
const MAX_LINE = 500;
const HISTORY_SHOWN = 10;

/**
 * A sentence, read on the PC (docs/pc-reader.md 4.9, 6.9): studied sentence by sentence (`SentenceStudy`) with the
 * chosen word's details beside it. ← → move between words.
 */
export function BreakdownView() {
  const [text, setText] = useState(() => sessionMemory.breakdown?.text ?? '');
  const [breakdown, setBreakdown] = useState<SentenceBreakdown | null>(null);
  const [knowledge, setKnowledge] = useState<Map<number, WordKnowledge>>(new Map());
  const [selected, setSelected] = useState(0);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [savedVersion, setSavedVersion] = useState(0);
  // Set once a sentence has been asked for (typed, from Ctrl+K or a link), so the latest one isn't opened over it.
  const asked = useRef(false);
  // A slower earlier answer must not replace a later one.
  const request = useRef(0);

  useEffect(() => {
    void getBreakdownHistory().then(setHistory, () => undefined);
  }, [breakdown]);

  const run = async (input: string = text, choose?: number) => {
    const line = input.trim().slice(0, MAX_LINE);
    if (!line) return;
    asked.current = true;
    const mine = ++request.current;
    setError(null);
    setUnreadable(false);
    if (!hasJapanese(line)) {
      setBreakdown(null);
      setPending(false);
      setUnreadable(true);
      return;
    }
    setPending(true);
    try {
      const result = await breakDownText(line);
      const ids = result.pieces.flatMap((p) => (p.kind === 'word' ? [p.match.word.id] : []));
      const known = await getWordKnowledge(ids);
      if (mine !== request.current) return;
      setKnowledge(known);
      setBreakdown(result);
      setSelected(choose !== undefined && result.pieces[choose] ? choose : Math.max(0, result.pieces.findIndex((p) => p.kind === 'word')));
      void addToBreakdownHistory(line);
    } catch (e) {
      if (mine === request.current) setError(`Couldn't break that down: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      if (mine === request.current) setPending(false);
    }
  };

  /** Another sentence starts at the top. */
  const open = (line: string) => {
    sessionMemory.scroll.breakdown = 0;
    setText(line);
    void run(line);
  };

  // A sentence pasted into Ctrl+K arrives here, broken down at once.
  useNavTarget('breakdown', (target) => open(target.text.slice(0, MAX_LINE)));

  // Back from another page: the same sentence and word.
  useEffect(() => {
    const kept = sessionMemory.breakdown;
    if (!asked.current && kept) void run(kept.text, kept.selected);
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The page opens on the latest sentence, broken down, rather than empty.
  useEffect(() => {
    if (asked.current || breakdown || history.length === 0) return;
    setText(history[0].text);
    void run(history[0].text);
    // Only when the history first arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history]);

  useEffect(() => {
    if (breakdown) sessionMemory.breakdown = { text: breakdown.text, selected };
  }, [breakdown, selected]);

  const texts = useMemo(() => {
    if (!breakdown) return [];
    const parts = sentenceParts(breakdown.pieces).map((p) => ownBreakdown(breakdown, p).text);
    return [...new Set([breakdown.text.trim(), ...parts])];
  }, [breakdown]);
  const records = useSentenceRecords(texts, savedVersion);
  useKeptScroll('breakdown', breakdown !== null && records.ready);

  const chosen = breakdown?.pieces[selected];
  const toggleKnown = async (wordId: number) => {
    const next = await setWordKnown(wordId, knowledge.get(wordId) !== 'known');
    setKnowledge((k) => new Map(k).set(wordId, next));
  };

  const savedKey = breakdown && records.saved.get(breakdown.text.trim());
  const whole: KnownEnglish | undefined = breakdown ? records.english.get(breakdown.text.trim()) : undefined;
  const save = async (line: string) => {
    // Prefer source English. A single card has no context; when this breakdown contains several sentences, each AI card
    // is for an individual sentence, so none of those answers belongs to the full line being saved.
    const oneSentence = breakdown !== null && sentenceParts(breakdown.pieces).length === 1;
    const english = whole ?? (oneSentence ? await keptInContext(line, null).then((k) => (k ? { translation: k.translation, translationBy: k.by } : null)) : null);
    await saveLine({
      text: line,
      translation: english?.translation.slice(0, 500) ?? '',
      translationBy: english?.translationBy ?? null,
      card: null,
      wordId: null,
      sourceKind: 'text',
      sourceRef: 'breakdown',
      sourceTitle: 'Breakdown',
      startMs: null,
      endMs: null,
    });
    setSavedVersion((v) => v + 1);
  };

  return (
    <div className="view breakdown">
      <header className="view-header">
        <h1>Breakdown</h1>
      </header>
      <div className="breakdown-bar">
        <textarea
          className="breakdown-input"
          lang="ja"
          rows={1}
          maxLength={MAX_LINE}
          value={text}
          aria-label="Japanese text"
          placeholder="Paste a sentence: もう食べられなかったって言ってたじゃん"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter that confirms the IME's conversion is not "run".
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              open(text);
            }
          }}
        />
        <button className="button" onClick={() => open(text)} disabled={!text.trim()}>
          Break down <kbd>Enter</kbd>
        </button>
      </div>
      {history.length > 0 && (
        <div className="recent-strip" aria-label="Recent sentences">
          <span className="section-title">Recent</span>
          {history.slice(0, HISTORY_SHOWN).map((entry) => (
            <button
              key={entry.id}
              className={`recent-chip${breakdown?.text === entry.text ? ' on' : ''}`}
              lang="ja"
              title={entry.text}
              onClick={() => open(entry.text)}
            >
              {entry.text}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {unreadable && (
        <p className="muted" role="status">
          No Japanese in that text.
        </p>
      )}
      {pending && (
        <p className="muted" role="status">
          Breaking it down…
        </p>
      )}

      {!breakdown ? (
        !pending && (
          <section className="try" aria-label="Try one of these">
            <h2 className="section-title">Try one of these</h2>
            <ul>
              {TRY_SENTENCES.map((sentence) => (
                <li key={sentence.id}>
                  <button className="try-sentence" onClick={() => open(sentence.japanese)}>
                    <span lang="ja">{sentence.japanese}</span>
                    <span className="muted">{sentence.english}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      ) : (
        <div className="breakdown-layout">
          <div className="breakdown-reading">
            <SentenceStudy
              breakdown={breakdown}
              knowledge={knowledge}
              chosenPiece={selected}
              onChoose={setSelected}
              onOpenWord={(wordId) => navigate({ section: 'words', wordId })}
              english={whole ? <English english={whole} /> : undefined}
              known={records.english}
              translate={records.ready}
              inContext
              afterEnglish={
                <div className="breakdown-meta muted">
                  <SpeakButton text={breakdown.text} label="Read the sentence aloud" />
                  <span>
                    <kbd>←</kbd> <kbd>→</kbd> words
                  </span>
                  <span>
                    <span className="key-new">new</span> <span className="key-learning">learning</span> <span className="key-known">known</span>
                  </span>
                  {records.ready &&
                    (savedKey ? (
                      <button className="link" onClick={() => navigate({ section: 'mined', lineKey: savedKey })}>
                        ✓ In Mined lines
                      </button>
                    ) : (
                      <button className="button quiet small" onClick={() => void save(breakdown.text.trim()).catch(() => setError("Couldn't save that line."))}>
                        Save line
                      </button>
                    ))}
                </div>
              }
            />
            <ReadsAs line={breakdown} />
          </div>

          <aside className="word-pane piece-pane" aria-label="The chosen word">
            {chosen && chosen.kind !== 'punctuation' ? (
              <PieceDetail
                piece={chosen}
                breakdown={breakdown}
                knowledge={chosen.kind === 'word' ? (knowledge.get(chosen.match.word.id) ?? 'new') : null}
                onToggleKnown={(id) => void toggleKnown(id)}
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
