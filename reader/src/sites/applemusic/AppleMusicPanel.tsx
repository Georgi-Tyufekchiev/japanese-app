import { useEffect } from 'react';

import { LyricsPanel } from '../../lyrics/LyricsPanel';
import { useLyrics } from '../../lyrics/store';
import { setSongsPanel, useSongsUi } from '../../lyrics/ui';

const HIDE_ID = 'onigi-reader-hide-lyrics';

/** Apple's own lyrics pane is hidden while ours is shown (docs/pc-reader.md 4.6.1: ours takes its place). */
function hideApplesPane(hide: boolean): void {
  const existing = document.getElementById(HIDE_ID);
  if (!hide) return existing?.remove();
  if (existing) return;
  const style = document.createElement('style');
  style.id = HIDE_ID;
  style.textContent = '[data-testid="lyrics-sidebar"] { display: none !important; }';
  document.head.append(style);
}

const MESSAGE: Record<string, string> = {
  waiting: 'Looking for lyrics…',
  none: 'No synced lyrics found for this song.',
};

/**
 * The lyrics column on music.apple.com: the shared lyrics panel when there are lyrics, otherwise a short note on why
 * not; a small tab brings it back after ×. Nothing at all while no song is playing.
 */
export function AppleMusicPanel() {
  const open = useSongsUi((s) => s.open);
  const status = useSongsUi((s) => s.status);
  const song = useLyrics((s) => s.song);
  const shown = open && status.kind === 'shown' && !!song;
  useEffect(() => {
    hideApplesPane(shown);
    return () => hideApplesPane(false);
  }, [shown]);

  if (status.kind === 'idle') return null;
  if (!open)
    return (
      <button className="lyrics-tab" lang="en" title="Show the lyrics" onClick={() => setSongsPanel(true)}>
        鬼 Lyrics
      </button>
    );
  if (shown) return <LyricsPanel onClose={() => setSongsPanel(false)} />;
  const text = status.kind === 'notice' || status.kind === 'error' ? status.message : (MESSAGE[status.kind] ?? '');
  return (
    <section className="onigi-panel lyrics-note" lang="en">
      <header className="panel-head">
        <span className="panel-mark">鬼</span>
        <span className="panel-title">Lyrics</span>
        <button className="panel-close" title="Close" aria-label="Close the lyrics" onClick={() => setSongsPanel(false)}>
          ×
        </button>
      </header>
      <p className="panel-hint">{text}</p>
    </section>
  );
}
