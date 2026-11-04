import { useEffect, useMemo, useState } from 'react';

import { getDatabase } from '@/services/db/connection';
import { getGarden, markPostcardSeen, type GardenData } from '@/services/db/garden';
import { countKnownWords } from '@/services/db/wordStates';
import { leitnerName } from '@/types/kanji';
import {
  SEASON_LABEL,
  STAGE_KANJI,
  STAGE_NAME,
  bedLabel,
  giftLeg,
  giftsFor,
  groveKanji,
  grovePlants,
  isGraduated,
  nextGift,
  seasonFor,
  stageForBox,
  type BedKey,
  type Plant,
} from '@/utils/garden';
import { catState, legsWalked, stationLabel, tamaLine, tamaStatus, type CatState } from '@/utils/journey';
import { placeAt, TOTAL_LEGS } from '@/utils/roads';
import { JourneyView } from '../journey/JourneyView';
import { stepStation } from '../journey/route';

import { isDark, useTheme } from '../../ui/theme';
import { navigate, useNavTarget } from '../nav';
import { WritingSession, type WritingStart } from '../review/WritingSession';
import { useDataStore } from '../dataStore';
import { ShopPane } from '../shop/ShopPane';
import { useArranging, usePreview, useShopPane } from '../shop/shopUi';
import { useLoad } from '../useLoad';
import { koiCount } from './koi';
import { loadSound, saveSound, useGardenSound } from './sound';
import {
  TIME_LABEL,
  TIME_NAME,
  changesSince,
  noChanges,
  parseSnapshot,
  snapshotOf,
  timeOfDay,
  weatherFor,
  type Changes,
  type TimeOfDay,
  type Weather,
} from './life';
import { scrollLayout } from './layout';
import { GiftsPane, PostcardPane, type Panel } from './Panes';
import { BookView } from '../journey/BookView';
import { getDailyResults } from '@/services/db/daily';
import { solvedDays, teaBook, teaLegs, teaVisits, trayOn } from '@/utils/teahouse';
import { bedChoices, boardColumns, plantsInBed, stepBed, type BedChoice } from './listBoard';
import { describePlant } from './plantText';
import { Scroll } from './Scroll';

/** The garden and the learner's known words (one koi per hundred, docs/pc-garden.md 3.4). */
async function loadGarden() {
  const [garden, known, days, dailies] = await Promise.all([
    getGarden(new Date()),
    countKnownWords(),
    getDatabase().getAllAsync<{ day: string }>("SELECT DISTINCT date(reviewed_at, 'localtime') AS day FROM review_log ORDER BY day"),
    getDailyResults(),
  ]);
  // The Nth study day set Tama off for station N: the road's dates (docs/pc-garden.md 4.2).
  const studyDays = days.map((d) => d.day);
  // Tama's teahouse stops (docs/daily-games.md 6): derived from the solved dailies and the study days, nothing stored.
  return { ...garden, known, studyDays, tea: teaVisits(solvedDays(dailies), studyDays) };
}

const bedName = (bed: BedChoice) => (bed === 'all' ? 'All' : bedLabel(bed));

type Mode = 'scroll' | 'list' | 'journey';
const MODE_KEY = 'onigi.garden.mode';
const VISIT_KEY = 'onigi.garden.visit';
const SNAPSHOT_KEY = 'onigi.garden.snapshot';

// Which view the learner prefers is a per-PC convenience; if storage is blocked the scroll is the default.
function loadMode(): Mode {
  try {
    return localStorage.getItem(MODE_KEY) === 'list' ? 'list' : 'scroll';
  } catch {
    return 'scroll';
  }
}

const startsTyping = (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null;
  return !!target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
};

/**
 * The garden (docs/pc-garden.md): the picture scroll to walk through, or the List view, every plant in a column per
 * stage, for the learner who wants to work, not play (`L`). Header, beds and side pane are shared.
 */
export function GardenView() {
  const garden = useLoad(loadGarden);
  const [mode, setModeState] = useState<Mode>(loadMode);
  // The station the Journey view has selected; null is where the journey stands (docs/pc-garden-journey.md 2).
  const [journeyAt, setJourneyAt] = useState<number | null>(null);
  const [bed, setBed] = useState<BedChoice>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // The watering can (docs/pc-garden.md 3.2): in hand or not, and the kanji picked for its round.
  const [carrying, setCarrying] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [round, setRound] = useState<WritingStart | null>(null);
  // Tama's card in the side pane, and a request to look at a zone (the gate, from Today or from the card).
  const [tamaOpen, setTamaOpen] = useState(false);
  const [focus, setFocus] = useState<{ zone: 'veranda' | 'pond' | 'hill' | 'gate' | 'stall'; n: number } | null>(null);
  // The postcard, the stamp book or the gifts list in the side pane (docs/pc-garden.md 4.3), and the postcard at full width.
  const [panel, setPanel] = useState<Panel | null>(null);
  const [full, setFull] = useState(false);
  // The shop in the side pane (docs/pc-shop.md 1): opened from the coin badge, Ctrl+K or `S`.
  const shopOpen = useShopPane((s) => s.open);
  const setShopOpen = useShopPane((s) => s.set);
  const plants = garden.state === 'ready' ? garden.value.plants : null;
  const journey = garden.state === 'ready' ? garden.value.journey : null;
  const today = garden.state === 'ready' ? garden.value.today : null;
  const journeyLegs = journey ? legsWalked(journey.studyDaysBefore) : 0;
  const koi = koiCount(garden.state === 'ready' ? garden.value.known : 0);
  const layout = useMemo(() => scrollLayout(plants ?? [], koi), [plants, koi]);
  // The grove: the graduated kanji are the tree's leaves; the grove pane lists them and lights a leaf as its cell is hovered.
  const treeIds = useMemo(() => (plants ?? []).filter(isGraduated).map((p) => p.kanjiId), [plants]);
  // Time of day from the PC's clock (dark mode is night), the day's weather from the date (docs/pc-garden.md 3.6).
  const dark = isDark(useTheme((s) => s.choice));
  const [hour, setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60_000);
    return () => clearInterval(id);
  }, []);
  // A garden item being tried can be seen in each season and by day or night (docs/pc-shop.md 3).
  const tryingItem = usePreview((s) => s.trying);
  const previewNight = usePreview((s) => s.night);
  const previewSeason = usePreview((s) => s.season);
  const arranging = useArranging((s) => s.itemId);
  const realTime = timeOfDay(hour, dark);
  const time = tryingItem?.fits && previewNight !== null ? (previewNight ? 'night' : 'day') : realTime;
  const weather = garden.state === 'ready' ? weatherFor(garden.value.today) : 'fair';
  // Sound is off until the learner turns it on (🔈, or M), and remembered on this PC.
  const [sound, setSoundState] = useState(loadSound);
  const setSound = (on: boolean) => {
    setSoundState(on);
    saveSound(on);
  };
  const audio = useGardenSound({ on: sound, weather, time, season: seasonFor(garden.state === 'ready' ? garden.value.today : new Date().toISOString().slice(0, 10)), hasChime: !!journey && giftsFor(legsWalked(journey.studyDaysBefore)).includes('furin') });
  // What grew, was watered or graduated since this PC last showed the garden: animated once, then the snapshot moves on.
  const [changes, setChanges] = useState<Changes>(noChanges);
  useEffect(() => {
    if (!plants) return;
    let before = null;
    try {
      before = parseSnapshot(localStorage.getItem(SNAPSHOT_KEY));
      localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshotOf(plants)));
    } catch {
      // Without storage nothing is animated; nothing depends on it.
    }
    const found = changesSince(before, plants);
    if (found.added.size + found.grew.size + found.watered.size + found.graduated.size === 0) return;
    setChanges(found);
    const id = setTimeout(() => setChanges(noChanges()), 3000);
    return () => clearTimeout(id);
  }, [plants]);
  const [grove, setGrove] = useState(false);
  const [glowId, setGlowId] = useState<number | null>(null);
  const cat = useMemo(() => (journey ? catState(journey) : null), [journey]);
  const gifts = useMemo(() => new Set(journey ? giftsFor(legsWalked(journey.studyDaysBefore)) : []), [journey]);

  // Opening the shop shows the stall (docs/pc-shop.md 1); from the Journey view, the garden comes first (previews and arranging need the scroll).
  useEffect(() => {
    if (!shopOpen) return;
    setFocus({ zone: 'stall', n: Date.now() });
    setModeState((now) => (now === 'journey' ? 'scroll' : now));
    setPanel((now) => (now?.kind === 'book' ? null : now));
  }, [shopOpen]);

  useNavTarget('garden', (target) => {
    if (target.place === 'road') openJourney();
    else if (target.place) setFocus({ zone: target.place, n: Date.now() });
    if (target.panel) openPanel({ kind: target.panel });
  });

  /** Opens a panel in place of whatever else is in the side pane; the newest postcard, when Tama is back, is now seen. */
  const openPanel = (next: Panel | null) => {
    setSelectedId(null);
    setTamaOpen(false);
    setGrove(false);
    setFull(false);
    if (next) setShopOpen(false);
    setPanel(next);
    if (next?.kind === 'postcard') setJourneyAt(next.station);
    if (next?.kind === 'postcard' && cat?.kind === 'back' && journey && next.station === legsWalked(journey.studyDaysBefore)) {
      markPostcardSeen(next.station).then((changed) => changed && useDataStore.getState().changed());
    }
  };

  // The first visit of the day with Tama back and waiting: the camera starts at the gate.
  const waiting = cat?.kind === 'back';
  useEffect(() => {
    if (!today || !waiting) return;
    try {
      if (localStorage.getItem(VISIT_KEY) === today) return;
      localStorage.setItem(VISIT_KEY, today);
    } catch {
      // Without storage the camera starts at the gate each time Tama is back; nothing depends on it.
    }
    setFocus((current) => current ?? { zone: 'gate', n: Date.now() });
  }, [today, waiting]);

  // The Journey view is a visit, not a preference: the next launch opens the scroll or the list as before.
  /** The road map (R, Ctrl+K "road", the milestone): a trial of clothes or an arrangement ends first, as a review ends it. */
  const openJourney = () => {
    usePreview.getState().end();
    useArranging.getState().end();
    setJourneyAt(null);
    setMode('journey');
  };

  const setMode = (next: Mode) => {
    setModeState(next);
    if (next === 'journey') return;
    try {
      localStorage.setItem(MODE_KEY, next);
    } catch {
      // Not remembered; nothing depends on it.
    }
  };

  const putCanBack = () => {
    setCarrying(false);
    setPicked([]);
  };

  /** Pick or put back a plant for the can; picking with Shift or Ctrl takes the can up as well. */
  const pick = (kanjiId: number) => setPicked((now) => (now.includes(kanjiId) ? now.filter((id) => id !== kanjiId) : [...now, kanjiId]));

  /** A writing round of exactly the picked kanji; graded unless one of them isn't due, then practice. */
  const pour = () => {
    if (!plants || picked.length === 0) return;
    const chosen = plants.filter((p) => picked.includes(p.kanjiId));
    setRound({ kind: 'chosen', literals: chosen.map((p) => p.literal), practice: chosen.some((p) => !p.thirsty) });
  };

  const choose = (kanjiId: number, additive: boolean) => {
    if (carrying || additive) {
      setCarrying(true);
      pick(kanjiId);
    } else {
      setTamaOpen(false);
      setGrove(false);
      setPanel(null);
      setSelectedId(kanjiId);
    }
  };

  useEffect(() => {
    if (!plants || round) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || startsTyping(event)) return;
      const choices = bedChoices(plants);
      if (event.key === 'l' || event.key === 'L') {
        setMode(mode === 'list' ? 'scroll' : 'list');
      } else if (event.key === 'r' || event.key === 'R') {
        if (mode === 'journey') setMode('scroll');
        else openJourney();
      } else if (mode === 'journey' && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        // West is left on the map, so ← goes on toward 京都.
        setJourneyAt(stepStation(journeyAt ?? journeyLegs, event.key === 'ArrowLeft' ? 1 : -1));
      } else if (mode === 'journey' && event.key === 'Home') {
        setJourneyAt(0);
      } else if (mode === 'journey' && event.key === 'End') {
        setJourneyAt(journeyLegs);
      } else if (mode === 'journey' && event.key === 'Enter') {
        openPanel({ kind: 'postcard', station: journeyAt ?? journeyLegs });
      } else if (mode === 'list' && (event.key === '[' || event.key === ']')) {
        setBed((current) => stepBed(choices, current, event.key === ']' ? 1 : -1));
      } else if (event.key === 'w' || event.key === 'W') {
        startWatering();
      } else if (event.key === 'c' || event.key === 'C') {
        setCarrying((held) => !held);
      } else if (event.key === 'm' || event.key === 'M') {
        setSound(!sound);
      } else if (event.key === 'b' || event.key === 'B') {
        openPanel(panel?.kind === 'book' ? null : { kind: 'book' });
      } else if (event.key === 't' || event.key === 'T') {
        openPanel(panel?.kind === 'gifts' ? null : { kind: 'gifts' });
      } else if ((event.key === 'f' || event.key === 'F') && panel?.kind === 'postcard') {
        setFull((f) => !f);
      } else if (event.key === 's' || event.key === 'S') {
        setShopOpen(!shopOpen);
      } else if (event.key === 'Escape') {
        if (arranging) useArranging.getState().end();
        else if (shopOpen) setShopOpen(false);
        else if (carrying || picked.length > 0) putCanBack();
        else if (full) setFull(false);
        else if (panel) setPanel(null);
        else if (tamaOpen) setTamaOpen(false);
        else if (grove) setGrove(false);
        else if (mode === 'journey') setMode('scroll');
        else setSelectedId(null);
      } else if (event.key === 'Enter' && picked.length > 0) {
        pour();
      } else if (event.key === 'Enter' && selectedId !== null) {
        const selected = plants.find((p) => p.kanjiId === selectedId);
        if (selected) navigate({ section: 'kanji', literal: selected.literal });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // The state read inside the handler is in the list above; re-attach when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plants, selectedId, mode, journeyAt, round, carrying, picked, tamaOpen, grove, panel, full, sound, shopOpen, arranging]);

  // Back in the garden after the round: the camera is kept per PC, the garden reloads with the new reviews.
  if (round) {
    return (
      <WritingSession
        start={round}
        onExit={() => {
          setRound(null);
          putCanBack();
        }}
      />
    );
  }
  if (garden.state === 'loading') return <p className="muted">Looking at the garden…</p>;
  if (garden.state === 'failed') return <p className="error">{garden.message}</p>;
  const data = garden.value;

  // A bed that stopped existing (a merge changed the data) falls back to All.
  const choices = bedChoices(data.plants);
  const activeBed = choices.includes(bed) ? bed : 'all';
  const shown = plantsInBed(data.plants, activeBed);
  const columns = boardColumns(shown);
  const selected = data.plants.find((p) => p.kanjiId === selectedId) ?? null;

  const treeCount = data.plants.filter(isGraduated).length;
  const treeGlyph = groveKanji(treeCount);
  const pickedSet = new Set(picked);
  const legs = legsWalked(data.journey.studyDaysBefore);
  // Back from a trip, a click on Tama opens the postcard Tama brought; otherwise Tama's card.
  const tapTama = () => {
    if (cat?.kind === 'back') return openPanel({ kind: 'postcard', station: legs });
    setSelectedId(null);
    setGrove(false);
    setPanel(null);
    setTamaOpen(true);
  };
  const pane = shopOpen ? (
    <ShopPane onClose={() => setShopOpen(false)} layout={layout} />
  ) : panel?.kind === 'postcard' ? (
    <PostcardPane
      key={panel.station}
      station={panel.station}
      today={cat?.kind === 'back' && panel.station === legs}
      plants={data.plants}
      studyDays={data.studyDays}
      full={full}
      onFull={() => setFull((f) => !f)}
      onClose={() => openPanel(null)}
      onPlant={(kanjiId) => choose(kanjiId, false)}
      onStamp={audio.stamp}
    />
  ) : panel?.kind === 'gifts' ? (
    <GiftsPane
      legs={legs}
      season={seasonFor(data.today)}
      onGo={(zone) => {
        setMode('scroll');
        setFocus({ zone, n: Date.now() });
      }}
      onClose={() => openPanel(null)}
    />
  ) : tamaOpen && cat ? (
    <TamaPane
      cat={cat}
      left={data.journey.leftToday}
      thirsty={data.plants.filter((p) => p.thirsty).length}
      legs={legsWalked(data.journey.studyDaysBefore)}
      onClose={() => setTamaOpen(false)}
      onGate={() => {
        setMode('scroll');
        setFocus({ zone: 'gate', n: Date.now() });
      }}
    />
  ) : grove ? (
    <GrovePane
      plants={grovePlants(data.plants)}
      glowId={glowId}
      onGlow={setGlowId}
      onClose={() => {
        setGrove(false);
        setGlowId(null);
      }}
      onPick={(kanjiId) => choose(kanjiId, false)}
    />
  ) : (
    selected && (
      <SidePane
        plant={selected}
        onClose={() => setSelectedId(null)}
        onWrite={() => setRound({ kind: 'chosen', literals: [selected.literal], practice: !selected.thirsty })}
      />
    )
  );

  return (
    <div className="view garden">
      <GardenBar data={data} time={time} weather={weather} panel={panel} onPanel={openPanel} sound={sound} onSound={() => setSound(!sound)} mode={mode} onMode={setMode} onJourney={openJourney} carrying={carrying} picked={picked.length} onCan={() => setCarrying((held) => !held)} onPour={pour} />
      {panel?.kind === 'book' ? (
        <div className="garden-body">
          <BookView legs={legs} studyDays={data.studyDays} tea={teaBook(data.tea)} onOpen={(station) => openPanel({ kind: 'postcard', station })} onTurn={audio.page} onClose={() => openPanel(null)} />
        </div>
      ) : mode === 'scroll' ? (
        <div className={`garden-body${pane ? ' with-pane' : ''}${full && !shopOpen && panel?.kind === 'postcard' ? ' pane-full' : ''}`}>
          <Scroll
            layout={layout}
            season={tryingItem?.fits && previewSeason ? previewSeason : seasonFor(data.today)}
            seeds={data.seeds}
            treeSign={treeGlyph ? { glyph: treeGlyph, count: treeCount } : null}
            selectedId={selectedId}
            picked={pickedSet}
            carrying={carrying}
            cat={cat!}
            gifts={gifts}
            tray={trayOn(data.tea, data.today)}
            date={data.today}
            focus={focus}
            audio={audio}
            onJourney={openJourney}
            onTama={tapTama}
            time={time}
            weather={weather}
            changes={changes}
            treeIds={treeIds}
            koi={koi}
            glowId={glowId}
            onGlow={setGlowId}
            onGrove={() => {
              setSelectedId(null);
              setTamaOpen(false);
              setPanel(null);
              setGrove(true);
            }}
            onSelect={choose}
            onOpen={(literal) => navigate({ section: 'kanji', literal })}
          />
          {pane}
        </div>
      ) : mode === 'journey' ? (
        <div className={`garden-body${pane ? ' with-pane' : ''}`}>
          <JourneyView
            legs={legs}
            selected={Math.min(journeyAt ?? legs, TOTAL_LEGS)}
            season={seasonFor(data.today)}
            time={time}
            weather={weather}
            cat={cat!}
            gifts={gifts}
            studyDays={data.studyDays}
            teaLegs={teaLegs(data.tea)}
            onSelect={setJourneyAt}
            onOpen={(station) => openPanel({ kind: 'postcard', station })}
            onTama={tapTama}
          />
          {pane}
        </div>
      ) : data.plants.length === 0 ? (
        <div className={`garden-body${pane ? ' with-pane' : ''}`}>
          <section className="card garden-empty">
            <p lang="ja" className="garden-empty-glyph">
              種
            </p>
            <p>Nothing is planted yet. Start a kanji and its first pot appears here.</p>
            <a className="button" href="#/kanji">
              Open Kanji
            </a>
          </section>
          {pane}
        </div>
      ) : (
        <>
          <div className="garden-beds" role="group" aria-label="Beds">
            {choices.map((choice) => {
              const inBed = plantsInBed(data.plants, choice);
              const thirsty = inBed.filter((p) => p.thirsty).length;
              return (
                <button
                  key={choice}
                  className={`chip${choice === activeBed ? ' on' : ''}`}
                  aria-pressed={choice === activeBed}
                  onClick={() => setBed(choice)}
                >
                  {bedName(choice)} <span className="muted">{inBed.length}</span>
                  {thirsty > 0 && <span className="garden-thirsty-count"> · {thirsty}</span>}
                </button>
              );
            })}
            <span className="muted garden-beds-keys">
              <kbd>[</kbd> <kbd>]</kbd> change bed
            </span>
          </div>
          <div className={`garden-body${pane ? ' with-pane' : ''}`}>
            <div className="garden-board">
              {columns.map((column) => (
                <section key={column.key} className={`garden-column garden-column-${column.key}`}>
                  <header>
                    <span lang="ja" className="garden-column-glyph">
                      {column.glyph}
                    </span>
                    <span className="garden-column-title">{column.title}</span>
                    <span className="muted garden-column-count">{column.plants.length}</span>
                  </header>
                  <div className="garden-chips">
                    {column.plants.map((plant) => (
                      <PlantChip
                        key={plant.kanjiId}
                        plant={plant}
                        selected={plant.kanjiId === selectedId}
                        picked={pickedSet.has(plant.kanjiId)}
                        onSelect={(additive) => choose(plant.kanjiId, additive)}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
            {pane}
          </div>
        </>
      )}
    </div>
  );
}

/** Watering is reviewing: the same place Today's "Review →" goes (docs/pc-garden.md 3.2). */
function startWatering() {
  window.location.hash = '/review';
}

/** One line of figures and the Water button (docs/pc-garden.md 2). */
function GardenBar({
  data,
  panel,
  onPanel,
  sound,
  onSound,
  time,
  weather,
  mode,
  onMode,
  onJourney,
  carrying,
  picked,
  onCan,
  onPour,
}: {
  data: GardenData;
  panel: Panel | null;
  onPanel: (panel: Panel | null) => void;
  sound: boolean;
  onSound: () => void;
  time: TimeOfDay;
  weather: Weather;
  mode: Mode;
  onMode: (mode: Mode) => void;
  onJourney: () => void;
  carrying: boolean;
  picked: number;
  onCan: () => void;
  onPour: () => void;
}) {
  const thirsty = data.plants.filter((p) => p.thirsty).length;
  const inTree = data.plants.filter((p) => p.box === 5 && !p.thirsty).length;
  return (
    <header className="garden-bar">
      <h1>
        <span lang="ja">庭</span> Garden
      </h1>
      <p className="muted garden-figures">
        <span>{data.plants.length} plants</span>
        <span className={thirsty > 0 ? 'garden-thirsty-count' : undefined}>{thirsty} thirsty</span>
        <span>{inTree} in the tree</span>
        <span lang="ja">{SEASON_LABEL[seasonFor(data.today)]}</span>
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
      <button className={`button outline${sound ? ' on' : ''}`} aria-pressed={sound} onClick={onSound} title={sound ? 'Sound on (M)' : 'Sound off (M)'}>
        {sound ? '🔈' : '🔇'}
      </button>
      <button className={`button outline${panel?.kind === 'book' ? ' on' : ''}`} onClick={() => onPanel(panel?.kind === 'book' ? null : { kind: 'book' })} title="The stamp book of postcards (B)">
        <span lang="ja">御朱印</span> · <kbd>B</kbd>
      </button>
      <button className={`button outline${panel?.kind === 'gifts' ? ' on' : ''}`} onClick={() => onPanel(panel?.kind === 'gifts' ? null : { kind: 'gifts' })} title="The gifts Tama brought home (T)">
        <span lang="ja">お土産</span> · <kbd>T</kbd>
      </button>
      <span className="garden-views" role="group" aria-label="View">
        <button className={`button outline${mode === 'scroll' ? ' on' : ''}`} aria-pressed={mode === 'scroll'} onClick={() => onMode('scroll')} title="The garden">
          Garden
        </button>
        <button className={`button outline${mode === 'list' ? ' on' : ''}`} aria-pressed={mode === 'list'} onClick={() => onMode('list')} title="Every plant in a column per stage (L)">
          List · <kbd>L</kbd>
        </button>
        <button className={`button outline${mode === 'journey' ? ' on' : ''}`} aria-pressed={mode === 'journey'} onClick={() => onJourney()} title="The whole Tōkaidō on one map (R)">
          Journey · <kbd>R</kbd>
        </button>
      </span>
      <span className="garden-can">
        <button
          className={`button outline${carrying ? ' on' : ''}`}
          aria-pressed={carrying}
          onClick={onCan}
          title="Pick up the watering can, then click the plants to water (C). Esc puts it back."
        >
          <span lang="ja">如雨露</span> Can · <kbd>C</kbd>
        </button>
        {picked > 0 && (
          <button className="button indigo" onClick={onPour} title="Write the picked kanji (Enter)">
            Write <span className="garden-can-count">{picked}</span> · <kbd>Enter</kbd>
          </button>
        )}
      </span>
      {thirsty > 0 ? (
        <a className="button indigo" href="#/review" title="Start today’s reviews (W)">
          Water {thirsty} · <kbd>W</kbd>
        </a>
      ) : (
        <span className="muted">All watered (=^･ω･^=)</span>
      )}
    </header>
  );
}

function PlantChip({
  plant,
  selected,
  picked,
  onSelect,
}: {
  plant: Plant;
  selected: boolean;
  picked: boolean;
  onSelect: (additive: boolean) => void;
}) {
  const label = describePlant(plant);
  return (
    <button
      className={`garden-chip${selected ? ' selected' : ''}${picked ? ' picked' : ''}${plant.thirsty ? ' thirsty' : ''}`}
      style={{ ['--chip-box' as string]: `var(--box-${plant.box})` }}
      aria-pressed={selected || picked}
      aria-label={label}
      title={label}
      onClick={(e) => onSelect(e.shiftKey || e.ctrlKey || e.metaKey)}
      onDoubleClick={() => navigate({ section: 'kanji', literal: plant.literal })}
    >
      <span lang="ja" className="garden-chip-kanji">
        {plant.literal}
      </span>
      {plant.thirsty && (
        <svg className="garden-drop" viewBox="0 0 10 14" aria-hidden="true">
          <path d="M5 0 C7.5 4 9 6 9 8.5 C9 11 7.2 13 5 13 C2.8 13 1 11 1 8.5 C1 6 2.5 4 5 0 Z" />
        </svg>
      )}
      {plant.tricky && <span className="garden-stake" aria-hidden="true" />}
    </button>
  );
}

function SidePane({ plant, onClose, onWrite }: { plant: Plant; onClose: () => void; onWrite: () => void }) {
  const stage = stageForBox(plant.box);
  return (
    <aside className="card garden-pane" aria-label={`${plant.literal} in the garden`}>
      <button className="link garden-pane-close" onClick={onClose} aria-label="Close">
        ✕
      </button>
      <p lang="ja" className="garden-pane-kanji">
        {plant.literal}
      </p>
      <p className="garden-pane-stage">
        <span lang="ja">{STAGE_KANJI[stage]}</span> {STAGE_NAME[stage]}
      </p>
      <p>
        <span className="garden-box-badge" style={{ ['--chip-box' as string]: `var(--box-${plant.box})` }}>
          {leitnerName(plant.box)}
        </span>
      </p>
      <p className={plant.thirsty ? 'garden-thirsty-count' : 'muted'}>
        {plant.thirsty ? 'Thirsty: its writing review is due.' : 'Watered: its next writing review is not due yet.'}
      </p>
      {plant.tricky && <p className="muted">A tricky kanji: it has a bamboo stake to lean on.</p>}
      <button className="button indigo" onClick={onWrite}>
        {plant.thirsty ? 'Write it now' : 'Practise writing it'}
      </button>
      <button className="button outline" onClick={() => navigate({ section: 'kanji', literal: plant.literal })}>
        Open in Kanji · <kbd>Enter</kbd>
      </button>
    </aside>
  );
}

/** Tama's card (docs/pc-garden.md 4.1): what Tama is up to, where, the next gift, and the way to the gate. */
function TamaPane({
  cat,
  left,
  thirsty,
  legs,
  onClose,
  onGate,
}: {
  cat: CatState;
  left: number;
  thirsty: number;
  legs: number;
  onClose: () => void;
  onGate: () => void;
}) {
  const status = tamaStatus(cat, left);
  const place = placeAt(legs);
  const next = nextGift(legs);
  const nextAt = next ? placeAt(giftLeg(next)).station : null;
  return (
    <aside className="card garden-pane garden-tama-pane" aria-label="Tama">
      <button className="link garden-pane-close" onClick={onClose} aria-label="Close">
        ✕
      </button>
      <h2>{status.title}</h2>
      <p>{tamaLine(cat, left, thirsty)}</p>
      <p className="muted">
        {place.leg === 0 ? 'Not on the road yet' : `Last at ${stationLabel(place.station)}`} · {place.road.english}
      </p>
      {next && nextAt && (
        <p className="muted">
          Next gift: <span lang="ja">{next.name}</span> {next.english}, from <span lang="ja">{nextAt.name}</span> in{' '}
          {giftLeg(next) - legs} {giftLeg(next) - legs === 1 ? 'leg' : 'legs'}.
        </p>
      )}
      <button className="button outline" onClick={onGate}>
        To the gate <span lang="ja">門</span>
      </button>
    </aside>
  );
}

/** The grove (docs/pc-garden.md 3.5): every graduated kanji by JLPT level; a hovered cell lights its leaf on the tree. */
function GrovePane({
  plants,
  glowId,
  onGlow,
  onClose,
  onPick,
}: {
  plants: Plant[];
  glowId: number | null;
  onGlow: (kanjiId: number | null) => void;
  onClose: () => void;
  onPick: (kanjiId: number) => void;
}) {
  const levels = [...new Set(plants.map((p) => p.jlpt))];
  return (
    <aside className="card garden-pane garden-grove-pane" aria-label="The grove">
      <button className="link garden-pane-close" onClick={onClose} aria-label="Close">
        ✕
      </button>
      <h2>
        <span lang="ja">{groveKanji(plants.length) ?? '木'}</span> {plants.length} in the tree
      </h2>
      {plants.length === 0 && <p className="muted">The first kanji you master will grow a leaf here.</p>}
      {levels.map((level) => (
        <section key={level ?? 'other'} className="garden-grove-level">
          <h3>{bedLabel(level !== null && level >= 1 && level <= 5 ? (level as BedKey) : 'other')}</h3>
          <div className="garden-grove-grid">
            {plants
              .filter((p) => p.jlpt === level)
              .map((p) => (
                <button
                  key={p.kanjiId}
                  lang="ja"
                  className={`garden-grove-cell${p.kanjiId === glowId ? ' lit' : ''}`}
                  onClick={() => onPick(p.kanjiId)}
                  onPointerEnter={() => onGlow(p.kanjiId)}
                  onPointerLeave={() => onGlow(null)}
                  onFocus={() => onGlow(p.kanjiId)}
                  onBlur={() => onGlow(null)}
                  aria-label={`${p.literal}, in the tree`}
                >
                  {p.literal}
                </button>
              ))}
          </div>
        </section>
      ))}
    </aside>
  );
}
