import { useEffect, useMemo, useState, type CSSProperties } from 'react';

import { getDailyResults } from '@/services/db/daily';
import { getJourney, markPostcardSeen } from '@/services/db/journey';
import { getStudyDays } from '@/services/db/today';
import { giftLeg, giftsFor, nextGift } from '@/utils/gifts';
import { catState, legsWalked, stationLabel, tamaLine, tamaStatus, type CatState } from '@/utils/journey';
import { placeAt, TOTAL_LEGS } from '@/utils/roads';
import { seasonFor, SEASON_LABEL, type Season } from '@/utils/seasons';
import { TOKAIDO } from '@/utils/tokaido';
import { solvedDays, teaBook, teaLegs, teaVisits } from '@/utils/teahouse';

import { PageHeader } from '../../ui/PageHeader';
import { isDark, useTheme } from '../../ui/theme';
import { useDataStore } from '../dataStore';
import { navigate, useNavTarget, type NavTarget } from '../nav';
import { useLoad } from '../useLoad';
import { TamaDefs, TamaFigure, YukiFigure } from './art/Tama';
import { BookView } from './BookView';
import { dayLabel, reachedOn } from './days';
import { JourneyView } from './JourneyView';
import { TIME_LABEL, TIME_NAME, timeOfDay, weatherFor, type TimeOfDay, type Weather } from './life';
import { paletteVars } from './palette';
import { GiftsPane, PostcardPane, type Panel } from './Panes';
import { stepStation } from './route';
import { loadSound, saveSound, useJourneySound } from './sound';
import { SoundIcon } from './SoundIcon';

/** Study days, the teahouse stops (docs/daily-games.md 6) and the journey itself: all derived, nothing stored. */
async function loadJourney() {
  const [journey, days, dailies] = await Promise.all([
    getJourney(new Date()),
    getStudyDays(),
    getDailyResults(),
  ]);
  // The Nth study day (a review or a practice answer) set Tama off for station N: the road's dates (docs/journey.md).
  const studyDays = [...days].reverse();
  return { ...journey, studyDays, tea: teaVisits(solvedDays(dailies), studyDays) };
}

const startsTyping = (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null;
  return !!target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
};

/**
 * Tama's journey (docs/journey.md): the whole Tōkaidō on one map with Tama where the road has got to, the stamp book,
 * the postcards and the souvenirs. Tama's card shows Tama with Yuki beside, until the Japanese house is built.
 */
export function JourneyHome() {
  const loaded = useLoad(loadJourney);
  // The station the map has selected; null is where the journey stands.
  const [journeyAt, setJourneyAt] = useState<number | null>(null);
  // Tama's card is open at first, so Tama and Yuki are what you see beside the road.
  const [tamaOpen, setTamaOpen] = useState(true);
  // The postcard or the souvenirs in the side pane, the stamp book over the map, and the postcard at full width.
  const [panel, setPanel] = useState<Panel | null>(null);
  const [full, setFull] = useState(false);
  const journey = loaded.state === 'ready' ? loaded.value.journey : null;
  const legs = journey ? legsWalked(journey.studyDaysBefore) : 0;
  const cat = useMemo(() => (journey ? catState(journey) : null), [journey]);
  const gifts = useMemo(() => new Set(giftsFor(legs)), [legs]);
  // Time of day from the PC's clock (dark mode is night), the day's weather from the date.
  const dark = isDark(useTheme((s) => s.choice));
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => clearInterval(id);
  }, []);
  const time = timeOfDay(hour, dark);
  const today = loaded.state === 'ready' ? loaded.value.today : new Date().toISOString().slice(0, 10);
  const weather = weatherFor(today);
  // Sound is off until the learner turns it on (the button, or M), and remembered on this PC.
  const [sound, setSoundState] = useState(loadSound);
  const setSound = (on: boolean) => {
    setSoundState(on);
    saveSound(on);
  };
  const audio = useJourneySound({ on: sound, weather, time, season: seasonFor(today), hasChime: gifts.has('furin') });

  /** Opens a panel in place of whatever else is in the side pane; the newest postcard, when Tama is back, is now seen. */
  const openPanel = (next: Panel | null) => {
    setTamaOpen(false);
    setFull(false);
    setPanel(next);
    if (next?.kind === 'postcard') setJourneyAt(next.station);
    if (next?.kind === 'postcard' && cat?.kind === 'back' && next.station === legs) {
      markPostcardSeen(next.station).then((changed) => changed && useDataStore.getState().changed());
    }
  };

  // A request from Today or Ctrl+K can arrive before the journey has loaded (legs and Tama's state are not known yet): it waits
  // here, and is carried out once they are, so 'the newest postcard' is the right one and is marked seen.
  const [pending, setPending] = useState<Extract<NavTarget, { section: 'journey' }> | null>(null);
  useNavTarget('journey', setPending);
  useEffect(() => {
    if (!pending || loaded.state !== 'ready') return;
    setPending(null);
    if (pending.place === 'road') {
      setPanel(null);
      setJourneyAt(null);
    }
    if (pending.panel === 'postcard') openPanel({ kind: 'postcard', station: legs });
    else if (pending.panel) openPanel({ kind: pending.panel });
    // openPanel is a fresh closure each render; only a new request, or the data arriving, matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending, loaded.state]);

  useEffect(() => {
    if (loaded.state !== 'ready') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || startsTyping(event)) return;
      if (event.key === 'r' || event.key === 'R') {
        // Back to where Tama is, with the book and the panes put away.
        setPanel(null);
        setFull(false);
        setJourneyAt(null);
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        // West is left on the map, so ← goes on toward 京都.
        setJourneyAt(stepStation(journeyAt ?? legs, event.key === 'ArrowLeft' ? 1 : -1));
      } else if (event.key === 'Home') {
        setJourneyAt(0);
      } else if (event.key === 'End') {
        setJourneyAt(legs);
      } else if (event.key === 'Enter') {
        openPanel({ kind: 'postcard', station: journeyAt ?? legs });
      } else if (event.key === 'm' || event.key === 'M') {
        setSound(!sound);
      } else if (event.key === 'b' || event.key === 'B') {
        openPanel(panel?.kind === 'book' ? null : { kind: 'book' });
      } else if (event.key === 't' || event.key === 'T') {
        openPanel(panel?.kind === 'gifts' ? null : { kind: 'gifts' });
      } else if ((event.key === 'f' || event.key === 'F') && panel?.kind === 'postcard') {
        setFull((f) => !f);
      } else if (event.key === 'Escape') {
        if (full) setFull(false);
        else if (panel) setPanel(null);
        else if (tamaOpen) setTamaOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // The state read inside the handler is in the list above; re-attach when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded.state, legs, journeyAt, panel, full, tamaOpen, sound, cat]);

  if (loaded.state === 'loading') return <p className="muted">Looking for Tama…</p>;
  if (loaded.state === 'failed') return <p className="error">{loaded.message}</p>;
  const data = loaded.value;
  const state = cat!;
  const season = seasonFor(data.today);
  // Back from a trip, a click on Tama opens the postcard Tama brought; otherwise Tama's card.
  const tapTama = () => {
    if (state.kind === 'back') return openPanel({ kind: 'postcard', station: legs });
    setPanel(null);
    setTamaOpen(true);
  };
  const pane =
    panel?.kind === 'postcard' ? (
      <PostcardPane
        key={panel.station}
        station={panel.station}
        today={state.kind === 'back' && panel.station === legs}
        studyDays={data.studyDays}
        full={full}
        onFull={() => setFull((f) => !f)}
        onClose={() => openPanel(null)}
        onKanji={(literal) => navigate({ section: 'kanji', literal })}
        onStamp={audio.stamp}
      />
    ) : panel?.kind === 'gifts' ? (
      <GiftsPane legs={legs} season={season} onClose={() => openPanel(null)} />
    ) : tamaOpen ? (
      <TamaPane
        cat={state}
        left={data.journey.leftToday}
        legs={legs}
        yuki={gifts.has('yuki')}
        season={season}
        onPurr={audio.purr}
        onClose={() => setTamaOpen(false)}
      />
    ) : null;

  return (
    <div className={`view garden${full && panel?.kind === 'postcard' ? ' pane-full' : ''}`}>
      <JourneyBar legs={legs} season={season} time={time} weather={weather} panel={panel} onPanel={openPanel} sound={sound} onSound={() => setSound(!sound)} />
      {panel?.kind === 'book' ? (
        <div className="garden-body">
          <BookView legs={legs} studyDays={data.studyDays} tea={teaBook(data.tea)} onOpen={(station) => openPanel({ kind: 'postcard', station })} onTurn={audio.page} onClose={() => openPanel(null)} />
        </div>
      ) : (
        <div className="garden-body with-pane">
          <JourneyView
            legs={legs}
            selected={Math.min(journeyAt ?? legs, TOTAL_LEGS)}
            season={season}
            time={time}
            weather={weather}
            cat={state}
            gifts={gifts}
            studyDays={data.studyDays}
            teaLegs={teaLegs(data.tea)}
            onSelect={setJourneyAt}
            onOpen={(station) => openPanel({ kind: 'postcard', station })}
            onTama={tapTama}
          />
          <div className="garden-inspector">
            <StationHead station={Math.min(journeyAt ?? legs, TOTAL_LEGS)} legs={legs} studyDays={data.studyDays} />
            {pane}
          </div>
        </div>
      )}
    </div>
  );
}

/** The page's head: where Tama is, the season and the hour; the sound, the stamp book and the souvenirs. */
function JourneyBar({
  legs,
  season,
  time,
  weather,
  panel,
  onPanel,
  sound,
  onSound,
}: {
  legs: number;
  season: Season;
  time: TimeOfDay;
  weather: Weather;
  panel: Panel | null;
  onPanel: (panel: Panel | null) => void;
  sound: boolean;
  onSound: () => void;
}) {
  const here = placeAt(legs);
  return (
    <PageHeader
      title="Journey"
      aside={
        <>
          <p className="muted garden-figures">
            <span>
              <span lang="ja">{here.station.name}</span> · {here.road.english}
            </span>
            <span lang="ja">{SEASON_LABEL[season]}</span>
            <span>
              <span lang="ja">{TIME_LABEL[time]}</span> {TIME_NAME[time]}
              {weather !== 'fair' && (
                <>
                  {' · '}
                  <span lang="ja">{weather === 'rain' ? '雨' : '風'}</span> {weather === 'rain' ? 'Rain' : 'Windy'}
                </>
              )}
            </span>
          </p>
          <div className="garden-actions">
            <button
              className={`button outline garden-sound${sound ? ' on' : ''}`}
              aria-label="Sound"
              aria-pressed={sound}
              onClick={onSound}
              title={sound ? 'Sound on (M)' : 'Sound off (M)'}
            >
              <SoundIcon on={sound} />
            </button>
            <button
              className={`button outline${panel?.kind === 'book' ? ' on' : ''}`}
              aria-pressed={panel?.kind === 'book'}
              onClick={() => onPanel(panel?.kind === 'book' ? null : { kind: 'book' })}
              title="The stamp book of postcards (B)"
            >
              Stamp book <span lang="ja">御朱印</span> <kbd>B</kbd>
            </button>
            <button
              className={`button outline${panel?.kind === 'gifts' ? ' on' : ''}`}
              aria-pressed={panel?.kind === 'gifts'}
              onClick={() => onPanel(panel?.kind === 'gifts' ? null : { kind: 'gifts' })}
              title="The souvenirs Tama brought home (T)"
            >
              Souvenirs <span lang="ja">お土産</span> <kbd>T</kbd>
            </button>
          </div>
        </>
      }
    />
  );
}

/** The station the map has in hand. */
function StationHead({ station, legs, studyDays }: { station: number; legs: number; studyDays: string[] }) {
  const stop = TOKAIDO[station];
  const date = dayLabel(reachedOn(studyDays, station));
  return (
    <section className="journey-caption" aria-live="polite">
      <h2>
        <span lang="ja" className="journey-caption-name">
          {stop.name}
        </span>{' '}
        <span lang="ja" className="muted">
          ({stop.reading})
        </span>
      </h2>
      <p className="muted">
        {station === 0 ? 'Home, where it starts' : station >= TOTAL_LEGS ? 'The end of the road' : `Station ${station} of ${TOTAL_LEGS - 1}`}
        <br />
        {station <= legs ? (date ? `Reached ${date}` : 'Home') : `${station - legs} ${station - legs === 1 ? 'leg' : 'legs'} ahead`}
      </p>
    </section>
  );
}

/** Tama's card: Tama and Yuki together, what Tama is up to, where, and the next souvenir. */
function TamaPane({
  cat,
  left,
  legs,
  yuki,
  season,
  onPurr,
  onClose,
}: {
  cat: CatState;
  left: number;
  legs: number;
  yuki: boolean;
  season: Season;
  onPurr: () => void;
  onClose: () => void;
}) {
  const status = tamaStatus(cat, left);
  const place = placeAt(legs);
  const next = nextGift(legs);
  const nextAt = next ? placeAt(giftLeg(next)).station : null;
  const [purring, setPurring] = useState(false);
  const [barking, setBarking] = useState(false);
  const flash = (set: (on: boolean) => void) => {
    set(true);
    window.setTimeout(() => set(false), 1400);
  };
  // Asleep or resting Tama curls up; waiting or back, Tama sits up. On the road Tama is on the map, not here.
  const away = cat.kind === 'away';
  const pose = cat.kind === 'home' || cat.kind === 'rest' ? 'curled' : 'sit';
  return (
    <aside className="garden-pane garden-tama-pane" aria-label="Tama">
      <button className="link garden-pane-close" onClick={onClose} aria-label="Close">
        ✕
      </button>
      <svg className="garden-tama-home" viewBox="-60 -72 120 80" role="img" aria-label={yuki ? 'Tama and Yuki' : 'Tama'} style={paletteVars(season) as CSSProperties}>
        <TamaDefs />
        {!away && (
          <g transform={`translate(${yuki ? -24 : 0} 0)`}>
            <TamaFigure
              pose={pose}
              facing={1}
              happy={cat.kind === 'back'}
              postcard={cat.kind === 'back'}
              purring={purring}
              rolling={false}
              onPet={() => {
                onPurr();
                flash(setPurring);
              }}
              onRoll={() => {}}
            />
          </g>
        )}
        {yuki && (
          <g transform={`translate(${away ? 0 : 28} 0)`}>
            <YukiFigure pose="sit" facing={-1} barking={barking} onClick={() => flash(setBarking)} />
          </g>
        )}
      </svg>
      <h2>{status.title}</h2>
      <p>{tamaLine(cat, left)}</p>
      <p className="muted">
        {place.leg === 0 ? 'Not on the road yet' : `Last at ${stationLabel(place.station)}`} · {place.road.english}
      </p>
      {next && nextAt && (
        <p className="muted">
          Next souvenir: <span lang="ja">{next.name}</span> {next.english}, from <span lang="ja">{nextAt.name}</span> in{' '}
          {giftLeg(next) - legs} {giftLeg(next) - legs === 1 ? 'leg' : 'legs'}.
        </p>
      )}
    </aside>
  );
}
