import { useEffect, useState } from 'react';

import type { WorkerStatus } from '../db/protocol';
import { boot } from './boot';
import { watchDataChanges } from './dataChanges';
import { BreakdownView } from './BreakdownView';
import { DailyView } from '../daily/DailyView';
import { ActionNotice, CommandPalette, openSearch } from './CommandPalette';
import { DataView } from './DataView';
import { GrammarView } from './grammar/GrammarView';
import { KanjiHover } from './KanjiHover';
import { KeysPanel, useKeysPanel } from './KeysPanel';
import { JourneyHome } from './journey/JourneyHome';
import { KanjiView } from './kanji/KanjiView';
import { ListsView } from './lists/ListsView';
import { MinedView } from './MinedView';
import { PracticeView } from './review/PracticeView';
import { RAIL, SECTIONS, useSection, type SectionId } from './sections';
import { SettingsView } from './SettingsView';
import { StatsView } from './StatsView';
import { TodayView } from './TodayView';
import { WordsView } from './words/WordsView';
import { OnigiMark } from '../ui/OnigiMark';
import { ThemeSwitch } from '../ui/ThemeSwitch';

type Start = { kind: 'opening' } | WorkerStatus;

/** Study: a left rail of sections and the main pane (docs/pc-reader.md 7.4). */
export function App() {
  const [start, setStart] = useState<Start>({ kind: 'opening' });
  const [section, setSection] = useSection();

  // A link sync or the overlay changed the data: open pages load again (dataChanges.ts).
  useEffect(() => watchDataChanges(), []);

  useEffect(() => {
    boot().then(setStart, (error: unknown) =>
      setStart({ kind: 'failed', message: error instanceof Error ? error.message : String(error) }),
    );
  }, []);

  return (
    <div className="shell">
      <nav className="rail" aria-label="Sections">
        <p className="brand">
          <OnigiMark />
          Onigi Reader
        </p>
        <button type="button" className="rail-search" disabled={start.kind !== 'ready'} aria-keyshortcuts="Control+K" onClick={openSearch}>
          Search <kbd aria-hidden="true">Ctrl K</kbd>
        </button>
        {RAIL.map((group) => (
          <div key={group.id} className={`rail-group${group.quiet ? ' quiet' : ''}`} role={group.label ? 'group' : undefined} aria-label={group.label}>
            {group.label && (
              <p className="eyebrow" aria-hidden="true">
                {group.label}
              </p>
            )}
            {group.items.map((item) => {
              if (item.kind === 'page') {
                return (
                  <button key={item.id} className="rail-item" title={item.title} onClick={() => window.open(item.href, '_blank')}>
                    <span className="rail-glyph" lang="ja">
                      {item.glyph}
                    </span>
                    {item.label}
                    <svg className="rail-external" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="(opens a tab)">
                      <path d="M5 11l6-6M6 4.5h5.5V10" />
                    </svg>
                  </button>
                );
              }
              const s = SECTIONS.find((candidate) => candidate.id === item.id)!;
              return (
                <button
                  key={s.id}
                  className={`rail-item${s.id === section ? ' active' : ''}`}
                  aria-current={s.id === section ? 'page' : undefined}
                  onClick={() => setSection(s.id)}
                >
                  <span className="rail-glyph" lang="ja">
                    {s.glyph}
                  </span>
                  {s.label}
                </button>
              );
            })}
          </div>
        ))}
        <div className="rail-foot">
          <button className="rail-keys link" title="Every keyboard shortcut (?)" onClick={() => useKeysPanel.getState().toggle()}>
            Keys <kbd>?</kbd>
          </button>
          <ThemeSwitch />
        </div>
      </nav>
      <main className="main">
        <Main start={start} section={section} />
      </main>
      {start.kind === 'ready' && <CommandPalette />}
      <ActionNotice />
      {start.kind === 'ready' && <KanjiHover />}
      <KeysPanel />
    </div>
  );
}

function Main({ start, section }: { start: Start; section: SectionId }) {
  switch (start.kind) {
    case 'opening':
      return <p className="muted">Opening the dictionary…</p>;
    case 'busy':
      return (
        <div className="view">
          <h1>Already open</h1>
          <p>Open in another tab: use that one, or close it and reload.</p>
        </div>
      );
    case 'failed':
      return (
        <div className="view">
          <h1>Onigi Reader couldn't start</h1>
          <p className="error">{start.message}</p>
        </div>
      );
    case 'ready':
      switch (section) {
        case 'today':
          return <TodayView />;
        case 'practice':
          return <PracticeView />;
        case 'words':
          return <WordsView />;
        case 'kanji':
          return <KanjiView />;
        case 'grammar':
          return <GrammarView />;
        case 'lists':
          return <ListsView />;
        case 'mined':
          return <MinedView />;
        case 'breakdown':
          return <BreakdownView />;
        case 'journey':
          return <JourneyHome />;
        case 'data':
          return <DataView />;
        case 'settings':
          return <SettingsView />;
        case 'stats':
          return <StatsView />;
        case 'daily':
          return <DailyView />;
      }
  }
}
