import { useEffect, useState } from 'react';

import { getGarden, type GardenData } from '@/services/db/garden';
import { leitnerName } from '@/types/kanji';
import { SEASON_LABEL, STAGE_KANJI, STAGE_NAME, bedLabel, seasonFor, stageForBox, type Plant } from '@/utils/garden';

import { navigate } from '../nav';
import { useLoad } from '../useLoad';
import { bedChoices, boardColumns, plantsInBed, stepBed, type BedChoice } from './listBoard';

const loadGarden = () => getGarden(new Date());

const bedName = (bed: BedChoice) => (bed === 'all' ? 'All' : bedLabel(bed));

/** What a screen reader and the hover title say about a plant: "学, a bud, Confident, thirsty". */
function describe(plant: Plant): string {
  const parts = [plant.literal, STAGE_NAME[stageForBox(plant.box)], leitnerName(plant.box)];
  if (plant.thirsty) parts.push('thirsty');
  if (plant.tricky) parts.push('tricky kanji');
  return parts.join(', ');
}

const startsTyping = (event: KeyboardEvent) => {
  const target = event.target as HTMLElement | null;
  return !!target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
};

/**
 * The garden (docs/pc-garden.md). This is its List view: every plant in a column per stage, for the learner who
 * wants to work, not play. The picture scroll comes in the next build step; the header and side pane stay.
 */
export function GardenView() {
  const garden = useLoad(loadGarden);
  const [bed, setBed] = useState<BedChoice>('all');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const plants = garden.state === 'ready' ? garden.value.plants : null;

  useEffect(() => {
    if (!plants) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || startsTyping(event)) return;
      const choices = bedChoices(plants);
      if (event.key === '[' || event.key === ']') {
        setBed((current) => stepBed(choices, current, event.key === ']' ? 1 : -1));
      } else if (event.key === 'w' || event.key === 'W') {
        startWatering();
      } else if (event.key === 'Escape') {
        setSelectedId(null);
      } else if (event.key === 'Enter' && selectedId !== null) {
        const selected = plants.find((p) => p.kanjiId === selectedId);
        if (selected) navigate({ section: 'kanji', literal: selected.literal });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [plants, selectedId]);

  if (garden.state === 'loading') return <p className="muted">Looking at the garden…</p>;
  if (garden.state === 'failed') return <p className="error">{garden.message}</p>;
  const data = garden.value;

  // A bed that stopped existing (a merge changed the data) falls back to All.
  const choices = bedChoices(data.plants);
  const activeBed = choices.includes(bed) ? bed : 'all';
  const shown = plantsInBed(data.plants, activeBed);
  const columns = boardColumns(shown);
  const selected = data.plants.find((p) => p.kanjiId === selectedId) ?? null;

  return (
    <div className="view garden">
      <GardenBar data={data} />
      {data.plants.length === 0 ? (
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
                        onSelect={() => setSelectedId(plant.kanjiId)}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
            {selected && <SidePane plant={selected} onClose={() => setSelectedId(null)} />}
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
function GardenBar({ data }: { data: GardenData }) {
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

function PlantChip({ plant, selected, onSelect }: { plant: Plant; selected: boolean; onSelect: () => void }) {
  const label = describe(plant);
  return (
    <button
      className={`garden-chip${selected ? ' selected' : ''}${plant.thirsty ? ' thirsty' : ''}`}
      style={{ ['--chip-box' as string]: `var(--box-${plant.box})` }}
      aria-pressed={selected}
      aria-label={label}
      title={label}
      onClick={onSelect}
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

function SidePane({ plant, onClose }: { plant: Plant; onClose: () => void }) {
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
      <button className="button" onClick={() => navigate({ section: 'kanji', literal: plant.literal })}>
        Open in Kanji · <kbd>Enter</kbd>
      </button>
    </aside>
  );
}
