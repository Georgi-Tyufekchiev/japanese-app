import { useEffect, useState } from 'react';

import { Finder, lyricsDrop } from '../../lyrics/Finder';
import { LyricsPanel } from '../../lyrics/LyricsPanel';
import type { SongStatus } from '../../lyrics/status';
import { useLyrics } from '../../lyrics/store';
import { setSongsPanel, useSongsUi } from '../../lyrics/ui';
import { PanelHead } from '../../overlay/PanelHead';
import { useOverlay } from '../../overlay/store';

/** What a song's column and the 鬼 button say when there are no lyrics to show: the same words on every site. */
export function songNote(status: SongStatus): string {
  switch (status.kind) {
    case 'waiting':
      return 'Looking for lyrics…';
    case 'none':
      return status.signedOut ? 'No synced lyrics found: sign in to Apple Music' : 'No synced lyrics for this song';
    case 'notice':
    case 'error':
      return status.message;
    default:
      return '';
  }
}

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

/** The site's own lyrics pane is hidden while ours is shown (docs/pc-reader.md 4.6.1: ours takes its place). */
function useHidden(selector: string | undefined, hide: boolean): void {
  useEffect(() => {
    if (!hide || !selector) return;
    const style = document.createElement('style');
    style.textContent = `${selector} { display: none !important; }`;
    document.head.append(style);
    return () => style.remove();
  }, [selector, hide]);
}

/**
 * A song's lyrics (docs/pc-reader.md 4.6), on a music site and for a music video. `side`: beside the page or the video,
 * with a note on why when there are none (and the search and file tools to put that right). `player`: over the video in
 * full screen, in large type, since the column is not there then. Each shows only where it belongs, so one song never
 * has two panels. `videoLine` offers the line over the picture; `hides` is the site's own lyrics pane.
 */
export function SongColumn({ where = 'side', videoLine = false, hides }: { where?: 'side' | 'player'; videoLine?: boolean; hides?: string }) {
  const enabled = useOverlay((s) => s.enabled);
  const open = useSongsUi((s) => s.open);
  const fullShown = useSongsUi((s) => s.fullShown);
  const status = useSongsUi((s) => s.status);
  const song = useLyrics((s) => s.song);
  const full = useFullScreen();
  const on = enabled === true && status.kind !== 'idle';
  const shown = status.kind === 'shown' && !!song;
  useHidden(hides, on && open && shown);
  if (!on) return null;

  if (where === 'player') return full && shown && fullShown ? <LyricsPanel layout="full" onClose={() => useSongsUi.setState({ fullShown: false })} /> : null;
  // In full screen the column beside a video is not on screen; a music page has no picture to put them over.
  if (full && videoLine) return null;

  if (status.kind === 'captions')
    return (
      <details className="onigi-panel lyrics-note lyrics-alt" lang="en" {...lyricsDrop}>
        <summary>Use the song&apos;s lyrics instead of the captions?</summary>
        <p className="panel-hint">Search for the song or add a .lrc file</p>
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
        <LyricsPanel videoLine={videoLine} onClose={() => setSongsPanel(false)} />
      </div>
    );
  return (
    <section className="onigi-panel lyrics-note" lang="en" {...lyricsDrop}>
      <PanelHead title="Lyrics" close="Close the lyrics" onClose={() => setSongsPanel(false)} />
      <p className="panel-hint">{songNote(status)}</p>
      {status.kind === 'error' && status.retry && (
        <p className="panel-hint">
          <button className="button small quiet" onClick={status.retry}>
            Try again
          </button>
        </p>
      )}
      {status.kind === 'none' && <Finder />}
    </section>
  );
}
