import { useEffect, useMemo, useRef, useState } from 'react';

import { getNakamaPuzzle } from '@/services/db/dailyPools';
import type { DailyLevel } from '@/types/daily';
import { NAKAMA_MISTAKES } from '@/utils/daily/nakama';
import {
  mistakesLeft,
  nakamaFinished,
  nakamaSubmit,
  nakamaWon,
  newNakamaPlay,
  parseNakamaResult,
  remainingWords,
  shownGroups,
  toNakamaResult,
  type NakamaOutcome,
  type NakamaPlay,
} from '@/utils/daily/nakamaPlay';
import { nakamaShare } from '@/utils/daily/share';

import { GameWords } from './GameWords';
import { ShareButton } from './ShareButton';
import { useSavedPlay } from './useSavedPlay';

const MESSAGES: Record<NakamaOutcome, string> = {
  correct: 'Yes!',
  oneAway: 'One away…',
  wrong: 'Not a group.',
  repeat: 'You already tried that set.',
  ignored: '',
};

/** 仲間 Nakama (docs/daily-games.md 3.1): sixteen words, four hidden groups of four, four mistakes allowed. */
export function NakamaScreen({
  day,
  level,
  openId,
  onOpenWord,
}: {
  day: string;
  level: DailyLevel;
  openId: number | null;
  onOpenWord: (id: number | null) => void;
}) {
  const state = useSavedPlay<NakamaPlay>({
    game: 'nakama',
    day,
    level,
    parse: parseNakamaResult,
    create: async () => newNakamaPlay(await getNakamaPuzzle(day, level)),
    toResult: toNakamaResult,
  });
  if (state.kind === 'loading') return <p className="muted">Laying out the board…</p>;
  if (state.kind === 'failed') return <p className="error">{state.message}</p>;
  if (state.kind === 'none') return <p className="muted">No Nakama board at this level today.</p>;
  return <Board play={state.play} update={state.update} openId={openId} onOpenWord={onOpenWord} />;
}

/** The remaining word ids in a new random order. */
const shuffled = (ids: readonly number[]): number[] => {
  const out = [...ids];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

function Board({
  play,
  update,
  openId,
  onOpenWord,
}: {
  play: NakamaPlay;
  update: (next: NakamaPlay) => void;
  openId: number | null;
  onOpenWord: (id: number | null) => void;
}) {
  const tiles = useMemo(() => new Map(play.puzzle.tiles.map((t) => [t.wordId, t])), [play.puzzle]);
  const [order, setOrder] = useState<number[]>(() => play.puzzle.tiles.map((t) => t.wordId));
  const [selected, setSelected] = useState<number[]>([]);
  const [message, setMessage] = useState('');
  const over = nakamaFinished(play);
  const left = remainingWords(play);
  const shown = order.filter((id) => left.includes(id));
  const latest = useRef({ play, selected });
  latest.current = { play, selected };

  const toggle = (id: number) => {
    if (over) return;
    setMessage('');
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length < 4 ? [...s, id] : s));
  };
  const submit = () => {
    const { play: current, selected: picked } = latest.current;
    if (picked.length !== 4) return;
    const { play: next, outcome } = nakamaSubmit(current, picked);
    setMessage(MESSAGES[outcome]);
    if (outcome === 'ignored' || outcome === 'repeat') return;
    update(next);
    setSelected([]);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const onOtherButton = event.target instanceof HTMLButtonElement && !event.target.classList.contains('nakama-tile');
      if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !onOtherButton) {
        event.preventDefault();
        submit();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // `submit` reads the latest state through the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const wordIds = play.puzzle.tiles.map((t) => t.wordId);
  const marks = useMemo(
    () => Object.fromEntries(play.puzzle.groups.flatMap((g) => g.members.map((id) => [id, g.text]))),
    [play.puzzle],
  );

  return (
    <div className="daily-game nakama">
      <section className="card nakama-board" aria-label="Board">
        {shownGroups(play).map(({ index, group, revealed }) => (
          <div key={index} className={`nakama-group g${index}${revealed ? ' revealed' : ''}`}>
            <strong>{group.text}</strong>
            <span lang="ja">{group.members.map((id) => tiles.get(id)?.text).join('　')}</span>
            {over && group.note && <span className="muted nakama-note">{group.note}</span>}
          </div>
        ))}
        {!over && (
          <div className="nakama-grid" lang="ja">
            {shown.map((id) => {
              const tile = tiles.get(id)!;
              return (
                <button
                  key={id}
                  className={`nakama-tile${selected.includes(id) ? ' on' : ''}`}
                  aria-pressed={selected.includes(id)}
                  title={tile.gloss}
                  onClick={() => toggle(id)}
                >
                  {tile.text}
                </button>
              );
            })}
          </div>
        )}
        {!over && (
          <>
            <p className="nakama-status muted" role="status">
              {message || 'Pick four words that belong together.'}
            </p>
            <div className="nakama-lives" aria-label={`${mistakesLeft(play)} mistakes left`}>
              {Array.from({ length: NAKAMA_MISTAKES }, (_, i) => (
                <span key={i} className={`life${i < mistakesLeft(play) ? ' on' : ''}`} />
              ))}
            </div>
            <div className="daily-actions">
              <button className="button" disabled={selected.length !== 4} onClick={submit}>
                Submit <kbd>Enter</kbd>
              </button>
              <button className="button outline" onClick={() => setOrder((o) => shuffled(o))}>
                Shuffle
              </button>
              <button className="button outline" disabled={selected.length === 0} onClick={() => setSelected([])}>
                Deselect all
              </button>
            </div>
          </>
        )}
      </section>

      {over && (
        <>
          <section className="card daily-result">
            <h2 className="section-title">
              {nakamaWon(play) ? `Found them all with ${play.mistakes} ${play.mistakes === 1 ? 'mistake' : 'mistakes'}` : 'Not this time'}
            </h2>
            <ShareButton text={nakamaShare(play)} />
          </section>
          <GameWords title="The words" wordIds={wordIds} marks={marks} openId={openId} onOpenWord={onOpenWord} />
        </>
      )}
    </div>
  );
}
