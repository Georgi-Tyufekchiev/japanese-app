import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { browser } from 'wxt/browser';

import { DAILY_GAMES } from '@/types/daily';
import { getDailyResults } from '@/services/db/daily';
import { localDateString } from '@/services/srs/dates';

import { solvedOn } from '../../src/daily/overview';
import { OPEN_STUDY_MESSAGE } from '../../src/daily/popup';
import { AnyPageSection } from '../../src/anypage/PopupSection';
import { startDatabase } from '../../src/db/client';
import '../../src/ui/theme.css';
import '../../src/ui/tokens.css';
import '../../src/ui/base.css';
import { applyStoredTheme } from '../../src/ui/theme';

applyStoredTheme();

const open = (hash: string) => {
  void browser.runtime.sendMessage({ type: OPEN_STUDY_MESSAGE, hash });
  window.close();
};

const BUTTON = {
  font: 'inherit',
  padding: '8px 12px',
  borderRadius: 8,
  border: '1px solid currentColor',
  background: 'transparent',
  color: 'inherit',
  cursor: 'pointer',
} as const;

/** The toolbar popup: today's daily puzzles at a glance, and Study (docs/daily-games.md 4). */
function Popup() {
  const [solved, setSolved] = useState<number | null>(null);
  useEffect(() => {
    (async () => {
      const status = await startDatabase();
      if (status.kind !== 'ready') return;
      const day = localDateString(new Date());
      setSolved(solvedOn(await getDailyResults(day, day), day));
    })().catch(() => undefined);
  }, []);
  return (
    <div style={{ display: 'grid', gap: 8, padding: 12, width: 260 }}>
      <button style={BUTTON} onClick={() => open('')}>
        Open Study
      </button>
      <button
        style={BUTTON}
        onClick={() => {
          window.open('/player.html', '_blank');
          window.close();
        }}
      >
        Watch a video file
      </button>
      <button
        style={BUTTON}
        onClick={() => {
          window.open('/text.html', '_blank');
          window.close();
        }}
      >
        Read a text
      </button>
      <button style={BUTTON} onClick={() => open('#/daily')}>
        Daily · {solved === null ? '…' : solved} of {DAILY_GAMES.length}
      </button>
      <AnyPageSection />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Popup />
  </StrictMode>,
);
