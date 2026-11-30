import { useCallback, useEffect, useState } from 'react';

import { getCustomList, getWordsInList } from '@/services/db/queries';
import { getUiSettings, updateUiSettings } from '@/services/db/settings';
import { RATING_LABELS } from '@/services/srs/fsrs';
import { splitForm, WORD_GROUP_LABELS, wordGroup } from '@/utils/conjugation';
import { feedbackPhrase, sessionStamp, type Phrase } from '@/utils/encouragement';
import { fullForm, usuallyKana, wordBadges } from '@/utils/grammarNotes';
import { posLabels } from '@/utils/partOfSpeech';
import { buildReviewCards, politeVerb, type ReviewCard, type ReviewMode } from '@/utils/wordReview';

import { speakJapanese } from '../../speech';
import { PitchAccent } from '../../ui/PitchAccent';
import { Linker } from '../../ui/WordRuby';
import { RubyText } from '../../ui/RubyText';
import { SpeakButton } from '../../ui/SpeakButton';

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/**
 * A list's words reviewed on the keyboard (KanjiApp's app/drills/words.tsx): Meanings (what it means and how it is
 * read; verbs in the ます form until the dictionary form is met) or Forms (one basic form of a verb, adjective or noun).
 * Practice only and self-graded: Space shows the answer, 1 Forgot (it comes back at the end), 3 Fine.
 */
export function ListReview({
  listId,
  mode,
  count,
  onExit,
}: {
  listId: number;
  mode: ReviewMode;
  count: number;
  onExit: () => void;
}) {
  const [title, setTitle] = useState('');
  const [queue, setQueue] = useState<ReviewCard[] | null>(null);
  const [total, setTotal] = useState(0);
  const [display, setDisplay] = useState({ politeVerbs: true, furigana: true });
  const [error, setError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [firstTry, setFirstTry] = useState(0);
  const [againOnce, setAgainOnce] = useState<Set<number>>(new Set());
  const [missed, setMissed] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const [burst, setBurst] = useState<{ phrase: Phrase; passed: boolean; n: number } | null>(null);
  const [combo, setCombo] = useState(0);

  const start = useCallback(() => {
    setQueue(null);
    setRevealed(false);
    setFirstTry(0);
    setAgainOnce(new Set());
    setMissed([]);
    setDone(false);
    setCombo(0);
    setBurst(null);
    Promise.all([getCustomList(listId), getWordsInList(listId), getUiSettings()])
      .then(([list, words, ui]) => {
        const cards = buildReviewCards(words, mode).slice(0, count);
        setTitle(list?.name ?? 'List');
        setDisplay({ politeVerbs: ui.politeVerbs, furigana: ui.listFurigana });
        setTotal(cards.length);
        setQueue(cards);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [listId, mode, count]);
  useEffect(start, [start]);

  const card = queue && !done ? queue[0] : undefined;
  const polite = card && !card.form && display.politeVerbs ? politeVerb(card.word) : null;
  const spoken = card ? (card.form ? card.form.reading : (polite ?? card.word).reading) : '';

  const reveal = useCallback(() => {
    if (!card || revealed) return;
    setRevealed(true);
    void speakJapanese(spoken);
  }, [card, revealed, spoken]);

  const grade = useCallback(
    (gotIt: boolean) => {
      if (!card || !queue || !revealed) return;
      const first = !againOnce.has(card.word.id);
      if (gotIt && first) setFirstTry((n) => n + 1);
      if (!gotIt && first) {
        setAgainOnce((s) => new Set(s).add(card.word.id));
        setMissed((m) => [...m, card.form ? `${fullForm(card.word)} → ${card.form.label}` : fullForm(card.word)]);
      }
      setBurst((b) => ({ phrase: feedbackPhrase(gotIt, (b?.n ?? 0) + 1), passed: gotIt, n: (b?.n ?? 0) + 1 }));
      setCombo((c) => (gotIt ? c + 1 : 0));
      const rest = queue.slice(1);
      const next = gotIt ? rest : [...rest, card];
      setRevealed(false);
      setQueue(next);
      if (next.length === 0) setDone(true);
    },
    [card, queue, revealed, againOnce],
  );

  const toggleFurigana = useCallback(() => {
    setDisplay((d) => {
      void updateUiSettings({ listFurigana: !d.furigana });
      return { ...d, furigana: !d.furigana };
    });
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey || isTyping(event.target)) return;
      const k = event.key.toLowerCase();
      if (k === 'escape') return void (done ? onExit() : setDone(true));
      if (!card) return;
      if (k === ' ' || k === 'enter') {
        event.preventDefault();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        return reveal();
      }
      if (k === 'p') return void speakJapanese(spoken);
      if (k === 'f' && mode === 'meaning') return toggleFurigana();
      if (revealed && (k === '1' || k === '3')) grade(k === '3');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, revealed, reveal, grade, spoken, mode, toggleFurigana, done, onExit]);

  if (error) {
    return (
      <div className="view">
        <p className="error">{error}</p>
        <div>
          <button className="button" onClick={onExit}>
            Back
          </button>
        </div>
      </div>
    );
  }
  if (!queue) return <p className="muted">Picking words…</p>;

  if (done || !card) {
    const answered = firstTry + missed.length;
    const stamp = sessionStamp(firstTry, answered);
    return (
      <div className="view summary drill-summary">
        <header className="view-header">
          <p className="section-title">
            {title} · {mode === 'forms' ? 'forms' : 'meanings'}
          </p>
          <h1>{total === 0 ? 'Nothing to review here' : answered === 0 ? 'Stopped before the first word' : `${firstTry} / ${answered} on the first try`}</h1>
        </header>
        {stamp && (
          <p className="stamp" lang="ja" title={stamp.en}>
            {stamp.ja}
          </p>
        )}
        {total === 0 ? (
          <p className="muted">
            {mode === 'forms' ? 'No verbs, adjectives or nouns in this list.' : 'No words in this list yet.'}
          </p>
        ) : missed.length > 0 ? (
          <>
            <p className="muted">Worth another look:</p>
            <p className="drill-missed" lang="ja">
              {missed.join('　')}
            </p>
          </>
        ) : answered > 0 ? (
          <p className="muted">Every word on the first try.</p>
        ) : null}
        <div className="keep-going">
          {total > 0 && (
            <button className="button sage" onClick={start}>
              Another round
            </button>
          )}
          <button className={`button${total > 0 ? ' outline' : ''}`} onClick={onExit}>
            Done <kbd>Esc</kbd>
          </button>
        </div>
      </div>
    );
  }

  const { word, form } = card;
  const kana = usuallyKana(word.senses);
  const group = wordGroup(word.conjugation);
  const kind = group ? WORD_GROUP_LABELS[group] : posLabels(word.senses[0]?.pos ?? []).slice(0, 1).join('');
  const finished = total - new Set(queue.map((c) => c.word.id)).size;
  const headword = polite ?? word;
  const na = !polite ? <Linker conjugation={word.conjugation} /> : null;

  return (
    <div className="session drill drill-sage">
      <div className="session-header">
        <span className="muted">
          {title} · {mode === 'forms' ? 'forms' : 'meanings'} · {finished} / {total}
        </span>
        {combo >= 3 && <span className="combo">{combo} in a row</span>}
        {burst && (
          <span key={burst.n} className={`burst ${burst.passed ? 'pass' : 'miss'}`} lang="ja" title={burst.phrase.en}>
            {burst.phrase.ja}
          </span>
        )}
        {mode === 'meaning' && (
          <button className={`toggle-chip${display.furigana ? ' on' : ''}`} aria-pressed={display.furigana} onClick={toggleFurigana}>
            ふりがな <kbd>F</kbd>
          </button>
        )}
        <button className="link" onClick={() => setDone(true)}>
          End (Esc)
        </button>
      </div>
      <div className="drill-progress" aria-hidden="true">
        <span style={{ width: `${(finished / Math.max(1, total)) * 100}%` }} />
      </div>
      <div className="drill-body">
        <section className="card drill-prompt" lang="ja">
          {form ? (
            <>
              <p className="drill-word">
                {kana ? word.reading : word.word}
                <Linker conjugation={word.conjugation} />
              </p>
              {!kana && <p className="drill-meaning">{word.reading}</p>}
              <p className="review-ask">→ {form.label}</p>
              <p className="drill-meaning">{form.meaning}</p>
            </>
          ) : revealed || (display.furigana && !kana) ? (
            <p className="drill-word">
              {kana ? headword.reading : <RubyText segments={headword.furigana} />}
              {na}
            </p>
          ) : (
            <p className="drill-word">
              {kana ? headword.reading : 'written' in headword ? headword.written : headword.word}
              {na}
            </p>
          )}
          {!revealed && !form && (
            <p className="drill-meaning">{display.furigana && !kana ? 'What does it mean?' : 'What does it mean, and how is it read?'}</p>
          )}
        </section>
        <section className="drill-side">
          {revealed ? (
            <div className="card review-answer" lang="ja">
              {form ? (
                <>
                  <p className="review-form">
                    <FormText base={kana ? word.reading : word.word} form={kana ? form.reading : form.written} irregular={form.irregular === true} />
                    <SpeakButton text={form.reading} />
                  </p>
                  {!kana && form.reading !== form.written && <p className="muted">{form.reading}</p>}
                  {form.irregular && <p className="amber-text">irregular form</p>}
                </>
              ) : (
                <>
                  <p className="review-form">
                    {kana ? headword.reading : <RubyText segments={headword.furigana} />}
                    {na}
                    <SpeakButton text={headword.reading} />
                  </p>
                  {!polite && <PitchAccent reading={word.reading} accents={word.pitch} />}
                  <p className="review-meaning">{word.meaning}</p>
                  {kind && <p className="muted">{kind}</p>}
                  {wordBadges(word).length > 0 && (
                    <p className="badges">
                      {wordBadges(word).map((badge) => (
                        <span key={badge.label} className="badge">
                          ✦ {badge.label}
                        </span>
                      ))}
                    </p>
                  )}
                </>
              )}
            </div>
          ) : (
            <p className="drill-ask">Say it to yourself, then check.</p>
          )}
          <div className="drill-next">
            {revealed ? (
              <div className="rate-bar boxed">
                <button className="rate-cell rate-again" onClick={() => grade(false)}>
                  <span className="rate-cell-label">
                    <kbd>1</kbd> {RATING_LABELS.again}
                  </span>
                  <span className="rate-cell-detail">comes back at the end</span>
                </button>
                <button className="rate-cell rate-good" onClick={() => grade(true)}>
                  <span className="rate-cell-label">
                    <kbd>3</kbd> {RATING_LABELS.good}
                  </span>
                  <span className="rate-cell-detail">practice only</span>
                </button>
              </div>
            ) : (
              <button className="button sage" onClick={reveal}>
                Show <kbd>Space</kbd>
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/** A conjugated form with the unchanged stem plain and the ending coloured (amber when irregular), as the table. */
function FormText({ base, form, irregular }: { base: string; form: string; irregular: boolean }) {
  const { stem, ending } = splitForm(base, form);
  return (
    <span className="form-text">
      {stem}
      <span className={irregular ? 'ending irregular' : 'ending'}>{ending}</span>
    </span>
  );
}
