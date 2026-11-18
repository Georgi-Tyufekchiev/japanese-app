import { useEffect, useState } from 'react';

import { Finder, lyricsDrop } from '../../lyrics/Finder';
import { LyricsPanel } from '../../lyrics/LyricsPanel';
import { useLyrics } from '../../lyrics/store';
import { setSongsPanel, useSongsUi } from '../../lyrics/ui';
import { useOverlay } from '../../overlay/store';

const MESSAGE: Record<string, string> = {
  waiting: 'Looking for lyrics…',
  none: 'No synced lyrics found for this song.',
};

/** Whether the page is full screen (the player is, on YouTube): the lyrics then go over the video. */
function useFullScreen(): boolean {
  const [full, setFull] = useState(() => !!document.fullscreenElement);
  useEffect(() => {
    const onChange = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  return full;
}

/**
 * A music video's lyrics (docs/pc-reader.md 4.6, S4). `side`: in the column beside the video, above the
 * recommendations, with a note on why when there are none (and the search and file tools to put that right).
 * `player`: over the video in full screen, in large type, since the column is not there then. Each shows only
 * where it belongs, so one song never has two panels.
 */
export function YouTubeLyrics({ where }: { where: 'side' | 'player' }) {
  const enabled = useOverlay((s) => s.enabled);
  const open = useSongsUi((s) => s.open);
  const fullShown = useSongsUi((s) => s.fullShown);
  const status = useSongsUi((s) => s.status);
  const song = useLyrics((s) => s.song);
  const full = useFullScreen();
  if (enabled !== true || status.kind === 'idle') return null;
  const shown = status.kind === 'shown' && !!song;

  if (where === 'player') return full && shown && fullShown ? <LyricsPanel layout="full" onClose={() => useSongsUi.setState({ fullShown: false })} /> : null;
  if (full) return null;

  if (status.kind === 'captions')
    return (
      <details className="onigi-panel lyrics-note lyrics-alt" lang="en" {...lyricsDrop}>
        <summary>Use the song&apos;s lyrics instead of the captions?</summary>
        <p className="panel-hint">This video has its own Japanese captions. Search the song or give a .lrc file to show its lyrics here.</p>
        <Finder />
      </details>
    );
  if (!open)
    return (
      <button className="lyrics-tab" lang="en" title="Show the lyrics" onClick={() => setSongsPanel(true)}>
        鬼 Lyrics
      </button>
    );
  if (shown)
    return (
      <div className="lyrics-slot">
        <LyricsPanel videoLine onClose={() => setSongsPanel(false)} />
      </div>
    );
  const text = status.kind === 'notice' || status.kind === 'error' ? status.message : (MESSAGE[status.kind] ?? '');
  return (
    <section className="onigi-panel lyrics-note" lang="en" {...lyricsDrop}>
      <header className="panel-head">
        <span className="panel-mark">鬼</span>
        <span className="panel-title">Lyrics</span>
        <button className="panel-close" title="Close" aria-label="Close the lyrics" onClick={() => setSongsPanel(false)}>
          ×
        </button>
      </header>
      <p className="panel-hint">{text}</p>
      {status.kind === 'none' && <Finder />}
    </section>
  );
}
