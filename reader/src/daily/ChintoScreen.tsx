import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

import { getChintoPuzzle } from '@/services/db/dailyPools';
import type { DailyLevel } from '@/types/daily';
import { CHINTO_SECONDS, type ChintoPuzzle } from '@/utils/daily/chinto';
import {
  chintoAbandon,
  chintoAnswer,
  chintoCurrent,
  chintoFinished,
  chintoPick,
  chintoScore,
  chintoSkip,
  chintoWordIds,
  newChintoPlay,
  parseChintoResult,
  sameChintoPrompts,
  toChintoResult,
  type ChintoPlay,
} from '@/utils/daily/chintoPlay';
import { chintoShare } from '@/utils/daily/share';

import { GameWords } from './GameWords';
import { ShareButton } from './ShareButton';
import { useSavedPlay } from './useSavedPlay';

/** 珍答 Chintō (docs/daily-games.md 3.4): seven prompts, 25 seconds each (Relaxed: no timer); the rarer, the more it scores. */
export function ChintoScreen({
  day,
  level,
  relaxed,
  onRelaxed,
  openId,
  onOpenWord,
}: {
  day: string;
  level: DailyLevel;
  relaxed: boolean;
  onRelaxed: (relaxed: boolean) => void;
  openId: number | null;
  onOpenWord: (id: number | null) => void;
}) {
  const state = useSavedPlay<ChintoPlay>({
    game: 'chinto',
    day,
    level,
    parse: parseChintoResult,
    create: async () => newChintoPlay(await getChintoPuzzle(day, level), relaxed),
    toResult: toChintoResult,
  });
  if (state.kind === 'loading') return <p className="muted">Choosing the prompts…</p>;
  if (state.kind === 'failed') return <p className="error">{state.message}</p>;
  if (state.kind === 'none') return <p className="muted">No Chintō prompts at this level today.</p>;
  return (
    <Round play={state.play} update={state.update} day={day} level={level} relaxed={relaxed} onRelaxed={onRelaxed} openId={openId} onOpenWord={onOpenWord} />
  );
}

function Round({
  play,
  update,
  day,
  level,
  relaxed,
  onRelaxed,
  openId,
  onOpenWord,
}: {
  play: ChintoPlay;
  update: (next: ChintoPlay) => void;
  day: string;
  level: DailyLevel;
  relaxed: boolean;
  onRelaxed: (relaxed: boolean) => void;
  openId: number | null;
  onOpenWord: (id: number | null) => void;
}) {
  const cur = chintoCurrent(play);
  const over = chintoFinished(play);
  const [puzzle, setPuzzle] = useState<ChintoPuzzle | null>(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [left, setLeft] = useState(CHINTO_SECONDS);
  const startedAt = useRef(Date.now());
  const latest = useRef(play);
  latest.current = play;
  const input = useRef<HTMLInputElement>(null);

  // A game still going needs the prompts' valid answers: regenerated from the dictionary, which gives the same prompts for
  // the same day. If they differ (the dictionary was rebuilt meanwhile) what is left counts as passed.
  useEffect(() => {
    if (over || puzzle) return;
    let active = true;
    getChintoPuzzle(day, level).then((p) => {
      if (!active) return;
      if (sameChintoPrompts(latest.current, p)) setPuzzle(p);
      else update(chintoAbandon(latest.current));
    }, () => undefined);
    return () => {
      active = false;
    };
  }, [over, puzzle, day, level, update]);

  useEffect(() => {
    startedAt.current = Date.now();
    setLeft(CHINTO_SECONDS);
    setText('');
    input.current?.focus();
  }, [cur]);

  useEffect(() => {
    if (relaxed || cur === null || !puzzle) return;
    const timer = setInterval(() => {
      const remaining = CHINTO_SECONDS - (Date.now() - startedAt.current) / 1000;
      setLeft(Math.max(0, remaining));
      if (remaining <= 0) {
        setNote('Time is up.');
        update(chintoSkip(latest.current, cur, 'timeout'));
      }
    }, 200);
    return () => clearInterval(timer);
  }, [relaxed, cur, puzzle, update]);

  const submit = () => {
    if (cur === null || !puzzle) return;
    const { play: next, outcome } = chintoAnswer(play, puzzle.prompts[cur], cur, text);
    if (outcome === 'ignored') return;
    if (outcome === 'miss') {
      update(next);
      setNote('No valid answer matches that. Try another, or pass.');
      return;
    }
    setNote(`${next.rounds[cur].chosen?.text}: ${next.rounds[cur].chosen?.score} points`);
    update(next);
  };

  const wordIds = useMemo(() => chintoWordIds(play), [play]);
  const marks = useMemo(() => {
    const out: Record<number, string> = {};
    play.rounds.forEach((r, i) => {
      out[play.prompts[i].common.wordId] ??= `most common · ${play.prompts[i].common.score}`;
      out[play.prompts[i].rarest.wordId] ??= `rarest · ${play.prompts[i].rarest.score}`;
      if (r.chosen) out[r.chosen.wordId] = `yours · ${r.chosen.score}`;
    });
    return out;
  }, [play]);

  return (
    <div className="daily-game chinto">
      {!over && cur !== null && (
        <section className="card chinto-card">
          <div className="chinto-head">
            <span className="muted">
              Prompt {cur + 1} of {play.prompts.length} · {chintoScore(play)} points
            </span>
            <label className="chinto-relaxed">
              <input type="checkbox" checked={relaxed} onChange={(e) => onRelaxed(e.target.checked)} /> Relaxed (no timer)
            </label>
          </div>
          <p className="chinto-prompt">Name {play.prompts[cur].text}</p>
          {!relaxed && (
            <div className="chinto-timer" role="timer" aria-label={`${Math.ceil(left)} seconds left`}>
              <span style={{ '--left': Math.min(1, Math.max(0, left / CHINTO_SECONDS)) } as CSSProperties} />
            </div>
          )}
          <form
            className="daily-input"
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <input
              ref={input}
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              lang="ja"
              placeholder="a word, spelled or read (kanshin, 感心)"
              aria-label="Your answer"
              autoComplete="off"
              disabled={!puzzle}
            />
            <button className="button" type="submit" disabled={!puzzle}>
              Answer
            </button>
            <button type="button" className="button outline" disabled={!puzzle} onClick={() => update(chintoSkip(play, cur, 'passed'))}>
              Pass
            </button>
          </form>
          <p className="muted" role="status">
            {note || 'The rarer a valid answer, the more it scores.'}
          </p>
          <p className="chinto-dots" aria-hidden="true">
            {play.rounds.map((r, i) => (
              <span key={i} className={`dot ${r.status}${i === cur ? ' now' : ''}`} />
            ))}
          </p>
        </section>
      )}

      {over && (
        <>
          <section className="card daily-result">
            <h2 className="section-title">{chintoScore(play)} points</h2>
            <ul className="chinto-rounds">
              {play.rounds.map((r, i) => (
                <li key={i}>
                  <p className="muted">{play.prompts[i].text}</p>
                  <p lang="ja">
                    {r.chosen ? (
                      <>
                        <strong>{r.chosen.text}</strong> <span className="muted">{r.chosen.reading} · {r.chosen.gloss}</span>{' '}
                        <span className="score-badge">{r.chosen.score}</span>
                      </>
                    ) : (
                      <span className="muted">{r.status === 'timeout' ? 'time ran out' : 'passed'}</span>
                    )}
                  </p>
                  {r.alternatives.length > 0 && r.chosen && (
                    <p className="muted did-you-mean">
                      Did you mean…{' '}
                      {r.alternatives.map((a) => (
                        <button key={a.wordId} className="link" lang="ja" onClick={() => update(chintoPick(play, i, a.wordId))}>
                          {a.text} ({a.score})
                        </button>
                      ))}
                    </p>
                  )}
                  <p className="muted" lang="ja">
                    most common {play.prompts[i].common.text} ({play.prompts[i].common.score}) · rarest {play.prompts[i].rarest.text} (
                    {play.prompts[i].rarest.score}) · {play.prompts[i].total} answers at this level
                  </p>
                </li>
              ))}
            </ul>
            <ShareButton text={chintoShare(play)} />
          </section>
          <GameWords title="The words" wordIds={wordIds} marks={marks} openId={openId} onOpenWord={onOpenWord} />
        </>
      )}
    </div>
  );
}
