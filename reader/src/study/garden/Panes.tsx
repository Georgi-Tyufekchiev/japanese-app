import { useState } from 'react';

import { GIFTS, STAGE_KANJI, STAGE_NAME, giftAt, giftLeg, stageForBox, type Gift, type Plant, type Season } from '@/utils/garden';
import { placeAt, TOTAL_LEGS } from '@/utils/roads';
import { TOKAIDO } from '@/utils/tokaido';

import { SceneDefs } from './art/Scenery';
import { Noren, Tanuki, Toro, VerandaGifts } from './art/Gifts';
import { TamaDefs, YukiFigure } from './art/Tama';
import { paletteVars } from './palette';
import { reachedOn } from '../journey/days';
import { printFor, printSource } from './prints';

/** What the side pane shows besides a plant: a postcard, the stamp book, the gifts list (docs/pc-garden.md 4.3). */
export type Panel = { kind: 'postcard'; station: number } | { kind: 'book' } | { kind: 'gifts' };

const dateLabel = (day: string | null) => (day ? new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'long' }) : null);

/** The print as a postcard: the front is Hiroshige's print, the back is Tama's message; click to turn it over. */
export function PostcardPane({
  station,
  today,
  plants,
  studyDays,
  full,
  onFull,
  onClose,
  onPlant,
}: {
  station: number;
  /** The newest postcard, brought home today and not seen yet: "ただいま！". */
  today: boolean;
  plants: Plant[];
  studyDays: string[];
  full: boolean;
  onFull: () => void;
  onClose: () => void;
  onPlant: (kanjiId: number) => void;
}) {
  const [back, setBack] = useState(false);
  const stop = TOKAIDO[station];
  const url = printFor(station);
  const source = printSource(station);
  const gift = giftAt('tokaido', station);
  const plant = plants.find((p) => p.literal === stop.kanji) ?? null;
  const reached = dateLabel(reachedOn(studyDays, station));
  return (
    <aside className={`card garden-pane garden-postcard-pane${full ? ' full' : ''}`} aria-label={`Postcard from ${stop.name}`}>
      <button className="link garden-pane-close" onClick={onClose} aria-label="Close">
        ✕
      </button>
      <div className={`garden-postcard${back ? ' turned' : ''}`}>
        <div className="garden-postcard-inner">
          <div className="garden-postcard-face front">
            {url ? <img src={url} alt={`${stop.printTitleEnglish}, Hiroshige`} /> : <p className="muted">No print.</p>}
            <p className="garden-postcard-caption">
              <span lang="ja">{stop.printTitle}</span> · {stop.printTitleEnglish}
            </p>
          </div>
          <div className="garden-postcard-face back">
            {today && (
              <p lang="ja" className="garden-postcard-hello">
                ただいま！
              </p>
            )}
            <div className="garden-postcard-stamp">
              <span className="garden-hanko" lang="ja">
                {stop.name}
              </span>
              <p>
                <strong lang="ja">{stop.name}</strong> <span lang="ja">({stop.reading})</span>
                <br />
                {station === 0 ? 'Home, where it starts' : station >= TOTAL_LEGS ? 'The end of the road' : `Station ${station} of 53`}
                {reached && <span className="muted"> · {reached}</span>}
              </p>
            </div>
            <p className="muted">{stop.note}</p>
            <p>
              <span lang="ja" className="garden-postcard-kanji">
                {stop.kanji}
              </span>{' '}
              {plant ? (
                <button className="link" onClick={() => onPlant(plant.kanjiId)}>
                  In your garden: <span lang="ja">{STAGE_KANJI[stageForBox(plant.box)]}</span> {STAGE_NAME[stageForBox(plant.box)]}
                </button>
              ) : (
                <span className="muted">Not in your garden yet.</span>
              )}
            </p>
            {gift && (
              <p>
                <span className="garden-badge">✦ {gift.english}</span> {gift.story}
              </p>
            )}
            {source && (
              <p className="muted garden-postcard-credit">
                {source.credit} ({source.licence}){' '}
                <a href={source.page} target="_blank" rel="noreferrer">
                  source
                </a>
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="garden-pane-actions">
        <button className="button outline" onClick={() => setBack((b) => !b)}>
          {back ? 'See the print' : 'Turn over'}
        </button>
        <button className="button outline" onClick={onFull} title="Full width (F)">
          {full ? 'Back to the garden' : 'Full width'} · <kbd>F</kbd>
        </button>
      </div>
    </aside>
  );
}

/** The stamp book (御朱印帳): a page per station, the hanko and a thumbnail on the ones reached. */
export function StampBookPane({
  legs,
  studyDays,
  onOpen,
  onClose,
}: {
  legs: number;
  studyDays: string[];
  onOpen: (station: number) => void;
  onClose: () => void;
}) {
  return (
    <aside className="card garden-pane garden-book-pane" aria-label="Stamp book">
      <button className="link garden-pane-close" onClick={onClose} aria-label="Close">
        ✕
      </button>
      <h2>
        <span lang="ja">御朱印帳</span> Stamp book
      </h2>
      <p className="muted">
        {legs + 1} / {TOKAIDO.length}
      </p>
      <ol className="garden-book">
        {TOKAIDO.map((stop) => {
          const reached = stop.index <= legs;
          const url = reached ? printFor(stop.index) : null;
          return (
            <li key={stop.index}>
              <button className={`garden-book-page${reached ? ' reached' : ''}`} disabled={!reached} onClick={() => onOpen(stop.index)}>
                <span className="garden-book-no">{stop.index}</span>
                {reached ? (
                  <span className="garden-hanko small" lang="ja">
                    {stop.name}
                  </span>
                ) : (
                  <span lang="ja" className="garden-book-blank">
                    {stop.name}
                  </span>
                )}
                {url && <img src={url} alt="" loading="lazy" />}
                {reached && stop.index >= 1 && <span className="muted garden-book-date">{dateLabel(reachedOn(studyDays, stop.index))}</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}

/** Where each gift is drawn in the picture, as a crop of its own place (the veranda, or the hill's yard). */
const GIFT_VIEW: Record<Gift, string> = {
  daruma: '108 326 32 32',
  sensu: '132 318 50 46',
  yosegi: '38 322 70 40',
  maneki: '70 316 34 40',
  yunomi: '142 360 34 28',
  chochin: '46 84 40 76',
  furin: '272 70 36 60',
  noren: '96 86 88 88',
  yuki: '-32 -62 64 68',
  toro: '-30 -76 60 80',
  tanuki: '-20 -50 40 52',
};

function GiftDrawing({ gift }: { gift: Gift }) {
  return (
    <svg className="garden-gift-art" viewBox={GIFT_VIEW[gift]} aria-hidden="true">
      <SceneDefs />
      <TamaDefs />
      {gift === 'noren' ? (
        <Noren />
      ) : gift === 'toro' ? (
        <Toro />
      ) : gift === 'tanuki' ? (
        <Tanuki />
      ) : gift === 'yuki' ? (
        <YukiFigure pose="sit" facing={1} barking={false} />
      ) : (
        <VerandaGifts gifts={new Set<Gift>([gift])} />
      )}
    </svg>
  );
}

/** Where a gift lives in the garden: the camera flies there. */
export const giftZone = (gift: Gift): 'veranda' | 'hill' => (gift === 'toro' || gift === 'tanuki' || gift === 'yuki' ? 'hill' : 'veranda');

/** Every gift with its story and where it lives; the ones still on the road are faint outlines with where they come from. */
export function GiftsPane({
  legs,
  season,
  onGo,
  onClose,
}: {
  legs: number;
  season: Season;
  onGo: (zone: 'veranda' | 'hill') => void;
  onClose: () => void;
}) {
  const earned = GIFTS.filter((g) => legs >= giftLeg(g)).length;
  return (
    <aside className="card garden-pane garden-gifts-pane" aria-label="Gifts" style={paletteVars(season) as React.CSSProperties}>
      <button className="link garden-pane-close" onClick={onClose} aria-label="Close">
        ✕
      </button>
      <h2>
        <span lang="ja">お土産</span> Gifts
      </h2>
      <p className="muted">
        {earned} / {GIFTS.length} brought home
      </p>
      <ul className="garden-gifts">
        {GIFTS.map((g) => {
          const have = legs >= giftLeg(g);
          const at = placeAt(giftLeg(g)).station;
          return (
            <li key={g.gift} className={have ? 'have' : 'waiting'}>
              <button disabled={!have} onClick={() => onGo(giftZone(g.gift))} title={have ? `Show me (${g.where})` : undefined}>
                <GiftDrawing gift={g.gift} />
                <span className="garden-gift-text">
                  <strong>
                    <span lang="ja">{g.name}</span> {g.english}
                  </strong>
                  {have ? (
                    <>
                      <span>{g.story}</span>
                      <span className="muted">Lives {g.where}.</span>
                    </>
                  ) : (
                    <span className="muted">
                      At <span lang="ja">{at.name}</span>, in {giftLeg(g) - legs} {giftLeg(g) - legs === 1 ? 'leg' : 'legs'}.
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
