import { useEffect, useState } from 'react';

import { TOKAIDO } from '@/utils/tokaido';

import { printFor } from './prints';
import { SPREADS, legsToGo, spreadOf, spreadStations, turn } from './book';
import { dayLabel, reachedOn } from './days';
import type { BookTreat } from '@/utils/teahouse';
import { stampLook } from './stamps';

/**
 * The stamp book (御朱印帳, docs/pc-garden.md 12.2): a two-page spread, four stations to a spread, each cell with the
 * print, the hanko, the day and the kanji. A station not reached is blank paper with its name and how far off it is.
 * `→` turns forward, `←` back (a short 3D turn; none with Reduce Motion). A click on a reached cell opens its postcard.
 */
export function BookView({
  legs,
  studyDays,
  tea = [],
  onOpen,
  onTurn,
  onClose,
}: {
  legs: number;
  studyDays: string[];
  /** The treats Tama has had at a teahouse (docs/daily-games.md 6), by station. */
  tea?: BookTreat[];
  onOpen: (station: number) => void;
  onTurn?: () => void;
  onClose: () => void;
}) {
  const [spread, setSpread] = useState(() => spreadOf(legs));
  // Which way the last turn went, so the page that arrives folds in from the spine; null until the first turn.
  const [turning, setTurning] = useState<'forward' | 'back' | null>(null);

  const go = (direction: 1 | -1) => {
    const next = turn(spread, direction);
    if (next === spread) return;
    setSpread(next);
    setTurning(direction === 1 ? 'forward' : 'back');
    onTurn?.();
  };
  const turnTo = (next: number) => {
    if (next === spread) return;
    setSpread(next);
    setTurning(next > spread ? 'forward' : 'back');
    onTurn?.();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
      if (event.key === 'ArrowRight') go(1);
      else if (event.key === 'ArrowLeft') go(-1);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const { left, right } = spreadStations(spread);
  const shown = [...left, ...right];
  const reachedCount = Math.min(legs + 1, TOKAIDO.length);

  const page = (stations: number[], side: 'left' | 'right') => (
    <ol className={`book-page ${side}${turning && ((turning === 'forward') === (side === 'right')) ? ` arriving ${turning}` : ''}`} key={`${spread}-${side}`}>
      {stations.map((station) => (
        <li key={station}>
          <Cell station={station} legs={legs} studyDays={studyDays} treat={tea.find((t) => t.leg === station)} onOpen={onOpen} />
        </li>
      ))}
    </ol>
  );

  return (
    <section className="book-wrap" aria-label="Stamp book">
      <header className="book-head">
        <h2>
          <span lang="ja">御朱印帳</span> Stamp book
        </h2>
        <span className="muted">
          {reachedCount} of {TOKAIDO.length} stamped
        </span>
        <button className="link book-close" onClick={onClose} aria-label="Close the stamp book">
          ✕
        </button>
      </header>
      <div className="book">
        <button className="book-turn back" onClick={() => go(-1)} disabled={spread === 0} aria-label="Previous page">
          ‹
        </button>
        <div className="book-spread">
          {page(left, 'left')}
          {page(right, 'right')}
        </div>
        <button className="book-turn forward" onClick={() => go(1)} disabled={spread === SPREADS - 1} aria-label="Next page">
          ›
        </button>
      </div>
      <p className="muted book-caption">
        Stations {shown[0]}-{shown[shown.length - 1]} · spread {spread + 1} of {SPREADS}{' '}
        <button className="link" disabled={spread === 0} onClick={() => turnTo(0)}>
          First page
        </button>{' '}
        <button className="link" disabled={spread === spreadOf(legs)} onClick={() => turnTo(spreadOf(legs))}>
          Where you are
        </button>
      </p>
    </section>
  );
}

/** One station on a page: the print, the hanko, the kanji, the day; or blank paper with the name. */
function Cell({ station, legs, studyDays, treat, onOpen }: { station: number; legs: number; studyDays: string[]; treat?: BookTreat; onOpen: (station: number) => void }) {
  const stop = TOKAIDO[station];
  if (station > legs) {
    const away = legsToGo(station, legs);
    return (
      <div className="book-cell blank" aria-label={`${stop.name}, ${away} ${away === 1 ? 'leg' : 'legs'} ahead`}>
        <span className="book-no">{station}</span>
        <span lang="ja" className="book-blank-name">
          {stop.name}
        </span>
        <span className="muted book-blank-away">in {away} {away === 1 ? 'leg' : 'legs'}</span>
      </div>
    );
  }
  const url = printFor(station);
  const look = stampLook(station);
  const day = station >= 1 ? dayLabel(reachedOn(studyDays, station)) : null;
  return (
    <button className="book-cell" onClick={() => onOpen(station)} aria-label={`Open the postcard from ${stop.name}`}>
      <span className="book-no">{station}</span>
      {url ? <img src={url} alt="" loading="lazy" /> : <span className="book-noprint muted">No print</span>}
      <span className="book-hanko" lang="ja" style={{ transform: `rotate(${look.tilt.toFixed(1)}deg)`, opacity: look.ink }}>
        {stop.name}
      </span>
      <span className="book-info">
        <span lang="ja" className="book-kanji">
          {stop.kanji}
        </span>
        <span lang="ja" className="book-name">
          {stop.name} <span className="muted">({stop.reading})</span>
        </span>
        <span className="muted book-day">{station === 0 ? 'Home, where it starts' : day ?? ''}</span>
        {treat && (
          <span className="book-treat" lang="ja" title={`${treat.treat.english}: ${treat.treat.story}`}>
            茶屋 {treat.treat.name}
            {treat.teas > 1 ? ` ×${treat.teas}` : ''}
          </span>
        )}
      </span>
    </button>
  );
}
