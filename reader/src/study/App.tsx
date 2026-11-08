import { useEffect, useState } from 'react';

import type { WorkerStatus } from '../db/protocol';
import { boot } from './boot';
import { BreakdownView } from './BreakdownView';
import { DailyView } from '../daily/DailyView';
import { CommandPalette } from './CommandPalette';
import { DataView } from './DataView';
import { GardenView } from './garden/GardenView';
import { GrammarView } from './grammar/GrammarView';
import { KanjiHover } from './KanjiHover';
import { KeysPanel, useKeysPanel } from './KeysPanel';
import { KanjiView } from './kanji/KanjiView';
import { ListsView } from './lists/ListsView';
import { ReviewView } from './review/ReviewView';
import { SECTIONS, useSection, type SectionId } from './sections';
import { SettingsView } from './SettingsView';
import { ShopProvider } from './shop/ShopProvider';
import { TopBar } from './shop/TopBar';
import { StatsView } from './StatsView';
import { TodayView } from './TodayView';
import { WordsView } from './words/WordsView';
import { ThemeSwitch } from '../ui/ThemeSwitch';

type Start = { kind: 'opening' } | WorkerStatus;

/** Study: a left rail of sections and the main pane (docs/pc-reader.md 7.4). */
export function App() {
  const [start, setStart] = useState<Start>({ kind: 'opening' });
  const [section, setSection] = useSection();

  useEffect(() => {
    boot().then(setStart, (error: unknown) =>
      setStart({ kind: 'failed', message: error instanceof Error ? error.message : String(error) }),
    );
  }, []);

  return (
    <div className="shell">
      <nav className="rail" aria-label="Sections">
        <p className="brand">Onigi Reader</p>
        <p className="rail-hint muted">
          <kbd>Ctrl</kbd> <kbd>K</kbd> search
        </p>
        {SECTIONS.map((s, index) => (
          <button
            key={s.id}
            className={`rail-item${s.id === section ? ' active' : ''}`}
            aria-current={s.id === section ? 'page' : undefined}
            title={index < 10 ? `Alt+${(index + 1) % 10}` : undefined}
            onClick={() => setSection(s.id)}
          >
            <span className="rail-glyph" lang="ja">
              {s.glyph}
            </span>
            {s.label}
          </button>
        ))}
        <div className="rail-foot">
          <button className="rail-keys link" title="Watch a video file from this computer with the reader's line over it" onClick={() => window.open('/player.html', '_blank')}>
            Local video
          </button>
          <button className="rail-keys link" title="Paste Japanese text or open a .txt file: underlined by what you know, with the share you know" onClick={() => window.open('/text.html', '_blank')}>
            Text reader
          </button>
          <button className="rail-keys link" title="Every keyboard shortcut (?)" onClick={() => useKeysPanel.getState().toggle()}>
            Keys <kbd>?</kbd>
          </button>
          <ThemeSwitch />
        </div>
      </nav>
      <main className="main">
        {start.kind === 'ready' ? (
          <ShopProvider>
            <TopBar />
            <Main start={start} section={section} />
          </ShopProvider>
        ) : (
          <Main start={start} section={section} />
        )}
      </main>
      {start.kind === 'ready' && <CommandPalette />}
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
          <p>Onigi Reader is open in another tab, which holds your data. Use that tab, or close it and reload this one.</p>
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
        case 'review':
          return <ReviewView />;
        case 'words':
          return <WordsView />;
        case 'kanji':
          return <KanjiView />;
        case 'grammar':
          return <GrammarView />;
        case 'lists':
          return <ListsView />;
        case 'breakdown':
          return <BreakdownView />;
        case 'garden':
          return <GardenView />;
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
