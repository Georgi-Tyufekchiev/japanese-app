import { useEffect, useMemo, useState } from 'react';

import { getGarden, type GardenData } from '@/services/db/garden';
import { leitnerName } from '@/types/kanji';
import {
  SEASON_LABEL,
  STAGE_KANJI,
  STAGE_NAME,
  bedLabel,
  groveKanji,
  isGraduated,
  seasonFor,
  stageForBox,
  type Plant,
} from '@/utils/garden';

import { navigate } from '../nav';
import { WritingSession, type WritingStart } from '../review/WritingSession';
import { useLoad } from '../useLoad';
import { scrollLayout } from './layout';
import { bedChoices, boardColumns, plantsInBed, stepBed, type BedChoice } from './listBoard';
import { describePlant } from './plantText';
import { Scroll } from './Scroll';

const loadGarden = () => getGarden(new Date());

const bedName = (bed: BedChoice) => (bed === 'all' ? 'All' : bedLabel(bed));

type Mode = 'scroll' | 'list';
const MODE_KEY = 'onigi.garden.mode';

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
  const [bed, setBed] = useState<BedChoice>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  // The watering can (docs/pc-garden.md 3.2): in hand or not, and the kanji picked for its round.
  const [carrying, setCarrying] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [round, setRound] = useState<WritingStart | null>(null);
  const plants = garden.state === 'ready' ? garden.value.plants : null;
  const layout = useMemo(() => scrollLayout(plants ?? []), [plants]);

  const setMode = (next: Mode) => {
    setModeState(next);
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
      } else if (mode === 'list' && (event.key === '[' || event.key === ']')) {
        setBed((current) => stepBed(choices, current, event.key === ']' ? 1 : -1));
      } else if (event.key === 'w' || event.key === 'W') {
        startWatering();
      } else if (event.key === 'c' || event.key === 'C') {
        setCarrying((held) => !held);
      } else if (event.key === 'Escape') {
        if (carrying || picked.length > 0) putCanBack();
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
  }, [plants, selectedId, mode, round, carrying, picked]);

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
  const pane = selected && (
    <SidePane
      plant={selected}
      onClose={() => setSelectedId(null)}
      onWrite={() => setRound({ kind: 'chosen', literals: [selected.literal], practice: !selected.thirsty })}
    />
  );

  return (
    <div className="view garden">
      <GardenBar data={data} mode={mode} onMode={setMode} carrying={carrying} picked={picked.length} onCan={() => setCarrying((held) => !held)} onPour={pour} />
      {mode === 'scroll' ? (
        <div className={`garden-body${selected ? ' with-pane' : ''}`}>
          <Scroll
            layout={layout}
            season={seasonFor(data.today)}
            seeds={data.seeds}
            treeSign={treeGlyph ? { glyph: treeGlyph, count: treeCount } : null}
            selectedId={selectedId}
            picked={pickedSet}
            carrying={carrying}
            onSelect={choose}
            onOpen={(literal) => navigate({ section: 'kanji', literal })}
          />
          {pane}
        </div>
      ) : data.plants.length === 0 ? (
        <section className="card garden-empty">
          <p lang="ja" className="garden-empty-glyph">
            種
          </p>
          <p>Nothing is planted yet. Start a kanji and its first pot appears here.</p>
          <a className="button" href="#/kanji">
            Open Kanji
          </a>
        </section>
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
          <div className={`garden-body${selected ? ' with-pane' : ''}`}>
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
  mode,
  onMode,
  carrying,
  picked,
  onCan,
  onPour,
}: {
  data: GardenData;
  mode: Mode;
  onMode: (mode: Mode) => void;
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
      </p>
      <button className="button outline" onClick={() => onMode(mode === 'list' ? 'scroll' : 'list')} title="Switch view (L)">
        {mode === 'list' ? 'Garden' : 'List'} · <kbd>L</kbd>
      </button>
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
