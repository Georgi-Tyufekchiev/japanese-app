import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { tamaNote, type Phrase } from '@/utils/encouragement';
import type { CatState } from '@/utils/journey';

import { TamaFigure, YukiFigure, type FigurePose } from './art/Tama';
import type { ScrollLayout } from './layout';
import { hillSpot, slotAt, tamaSpot, type TamaSpot } from './tamaLife';
import { useMover, type Mover } from './useMover';

const TAMA_SPEED = 46;
const YUKI_SPEED = 80;

export interface TamaScene {
  /** Tama asleep or sitting in the basket, drawn by the veranda. */
  basketFigure: ReactNode;
  /** The folded note, while Tama is on the road. */
  awayNote: boolean;
  /** Tama and Yuki out in the garden, drawn over the plants. */
  freeFigures: ReactNode;
  /** A speech bubble to show after a pet: where (art units) and what. */
  bubble: { x: number; y: number; note: Phrase } | null;
}

const slide = (m: Mover): React.CSSProperties => ({
  transform: `translate(${m.x}px, ${m.y}px)`,
  transition: m.walking ? `transform ${m.ms}ms linear` : 'none',
});

/**
 * Tama's and Yuki's life in the scroll (docs/pc-garden.md 4.1): where Tama is comes from `tamaSpot` (date and time
 * slot), who walks where comes from `useMover`; a click pets Tama (purr, a note, `onTama`), a double click rolls over.
 */
export function useTamaScene({
  cat,
  layout,
  date,
  hasYuki,
  onTama,
  night,
  rain,
  onPurr,
}: {
  cat: CatState;
  layout: ScrollLayout;
  date: string;
  hasYuki: boolean;
  onTama: () => void;
  night: boolean;
  rain: boolean;
  onPurr: () => void;
}): TamaScene {
  const [slot, setSlot] = useState(() => slotAt(new Date()));
  useEffect(() => {
    const id = setInterval(() => setSlot(slotAt(new Date())), 30_000);
    return () => clearInterval(id);
  }, []);

  const spot: TamaSpot | null = useMemo(() => tamaSpot(cat, layout, date, slot, { night, rain }), [cat, layout, date, slot, night, rain]);
  const tama = useMover(spot && { x: spot.x, y: spot.y, facing: spot.facing }, TAMA_SPEED);
  const yukiGoal = !hasYuki
    ? null
    : spot && !spot.inBasket
      ? { x: spot.x - spot.facing * 38, y: spot.y + 3, facing: spot.facing }
      : { ...hillSpot(layout), facing: -1 as const };
  const yuki = useMover(yukiGoal, YUKI_SPEED, 700);

  const [purring, setPurring] = useState(false);
  const [bubble, setBubble] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [barking, setBarking] = useState(false);
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  const pet = () => {
    setPurring(true);
    setBubble(true);
    later(() => setPurring(false), 3200);
    later(() => setBubble(false), 6000);
    onPurr();
    onTama();
  };
  const roll = () => {
    setRolling(true);
    later(() => setRolling(false), 1000);
  };
  const bark = () => {
    setBarking(true);
    later(() => setBarking(false), 1400);
  };

  const walking = tama?.walking ?? false;
  const settledPose: FigurePose = purring || rolling ? 'sit' : (spot?.pose ?? 'sit');
  const figure =
    tama && spot ? (
      <TamaFigure
        pose={walking ? 'walk' : settledPose}
        facing={tama.facing}
        happy={purring || spot.postcard}
        postcard={spot.postcard && !walking}
        purring={purring}
        rolling={rolling && !walking}
        onPet={pet}
        onRoll={roll}
      />
    ) : null;

  const inBasket = !!spot?.inBasket && !walking;
  return {
    basketFigure: inBasket ? figure : null,
    awayNote: cat.kind === 'away',
    freeFigures: (
      <>
        {yuki && (
          <g style={slide(yuki)} className="garden-mover">
            <YukiFigure pose={yuki.walking ? 'walk' : 'sit'} facing={yuki.facing} barking={barking} onClick={bark} />
          </g>
        )}
        {tama && figure && !inBasket && (
          <g style={slide(tama)} className="garden-mover">
            {figure}
          </g>
        )}
      </>
    ),
    bubble: bubble && tama && !walking ? { x: tama.x, y: tama.y - 74, note: tamaNote(cat.kind, date) } : null,
  };
}
