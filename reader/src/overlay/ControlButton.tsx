import { useEffect, useRef, useState } from 'react';

import { useLyrics } from '../lyrics/store';
import { setSongsPanel, useSongsUi } from '../lyrics/ui';
import type { SongStatus } from '../lyrics/status';
import { songNote } from '../sites/shared/SongColumn';
import { setEnabled } from './enabled';
import { toggleEnglish } from './english';
import { isInside } from './inside';
import { keyName } from './keyMap';
import { repeatLine } from './repeat';
import { togglePanel } from './panelState';
import { player } from './player';
import { chooseSubtitleFile, nudgeFileOffset, offsetLabel, removeSubtitleFile } from './subtitleFile';
import { FURIGANA_MODES, useOverlay, type FuriganaMode, type OverlayStatus } from './store';
import { setFurigana } from './track';

const FURIGANA_LABEL: Record<FuriganaMode, string> = { unknown: 'New words', all: 'All', none: 'Off' };

function statusText(status: OverlayStatus): string {
  switch (status.kind) {
    case 'waiting':
      return 'Looking for Japanese subtitles…';
    case 'no-japanese':
      return `${status.tracks ? 'No Japanese subtitles in this video' : 'This video has no subtitles'}: drop a subtitle file on it`;
    case 'reading':
      return `日本語${status.asr ? ' (auto-generated)' : ''} · reading ${status.lines} ${status.lines === 1 ? 'line' : 'lines'}…`;
    case 'loaded': {
      const known = status.words > 0 ? Math.round((status.known / status.words) * 100) : 0;
      return `日本語${status.asr ? ' (auto-generated)' : ''} · ${status.lines} ${status.lines === 1 ? 'line' : 'lines'} · ${known}% of ${status.words} words known`;
    }
    case 'note':
    case 'error':
      return status.message;
    case 'off':
      return 'Off: the player is as you left it';
    default:
      return '';
  }
}

/** On a music site the lyrics say how things stand: the overlay's status only counts once there are some. */
function musicText(song: SongStatus, status: OverlayStatus): string {
  if (status.kind === 'off') return statusText(status);
  if (song.kind === 'shown') return statusText(status);
  return song.kind === 'idle' ? 'No song playing' : songNote(song);
}

/**
 * Onigi Reader's one button: in a video's control bar, beside CC and the settings (docs/pc-reader.md 7.3), where it
 * hides with the controls and stays in full screen; on a music site, in the corner of the page (`music`). Its menu holds
 * what the overlay can do; off, the button stays, dimmed, to turn it back on.
 */
export function ControlButton({ music = false }: { music?: boolean } = {}) {
  const status = useOverlay((s) => s.status);
  const song = useSongsUi((s) => s.status);
  const lyricsOpen = useSongsUi((s) => s.open);
  const enabled = useOverlay((s) => s.enabled);
  const furigana = useOverlay((s) => s.furigana);
  const panelOpen = useOverlay((s) => s.panelOpen);
  const hidden = useOverlay((s) => s.hidden);
  const autoPause = useOverlay((s) => s.autoPause);
  const repeating = useOverlay((s) => s.repeat !== null);
  const hasSong = useLyrics((s) => s.song !== null);
  const fullShown = useSongsUi((s) => s.fullShown);
  const englishShown = useOverlay((s) => s.englishShown);
  const englishTrack = useOverlay((s) => s.englishTrack);
  const file = useOverlay((s) => s.file);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // A click anywhere else, or Esc, closes the menu.
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!isInside(event, button.current)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      setOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  if (enabled === null || (!music && status.kind === 'idle')) return null;
  const on = enabled && status.kind !== 'off';
  const active = status.kind === 'loaded' || status.kind === 'reading';
  // A video in full screen: the column beside it is not on screen.
  const fullScreen = !music && !!document.fullscreenElement;
  const text = music ? musicText(song, status) : statusText(status);

  return (
    <div className="onigi-control">
      <button
        ref={button}
        className={`onigi-control-button${on ? '' : ' off'}${active ? ' active' : ''}`}
        title={`Onigi Reader · ${text}`}
        aria-label="Onigi Reader"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        鬼
      </button>
      {open && (
        <div className="onigi-menu" ref={menu} role="menu">
          <p className="menu-status">
            <span className="menu-mark">鬼</span> {text}
          </p>
          {on && status.kind === 'error' && status.retry && (
            <button
              className="menu-item"
              onClick={() => {
                status.retry?.();
                setOpen(false);
              }}
            >
              <span>Try again</span>
            </button>
          )}
          {on && (
            <>
              <div className="menu-row">
                <span>Furigana</span>
                <span className="menu-segmented" role="radiogroup">
                  {FURIGANA_MODES.map((mode) => (
                    <button
                      key={mode}
                      role="radio"
                      aria-checked={furigana === mode}
                      className={furigana === mode ? 'on' : undefined}
                      onClick={() => setFurigana(mode)}
                    >
                      {FURIGANA_LABEL[mode]}
                    </button>
                  ))}
                </span>
              </div>
              {music || hasSong ? (
                // In full screen the column is not there: the lyrics over the video are what is shown or hidden.
                <MenuToggle label="Lyrics" on={fullScreen ? fullShown : lyricsOpen} onClick={() => (fullScreen ? useSongsUi.setState({ fullShown: !fullShown }) : setSongsPanel(!lyricsOpen))} />
              ) : (
                <MenuToggle label="Transcript beside the video" on={panelOpen} disabled={!active} onClick={togglePanel} />
              )}
              <MenuToggle
                label={englishTrack === false ? `English line (none for this ${music ? 'song' : 'video'})` : 'English line'}
                on={englishShown}
                keyName={keyName('english')}
                disabled={englishTrack === false}
                onClick={toggleEnglish}
              />
              {!music && <MenuToggle label="Hide the line until pointed at" on={hidden} onClick={() => useOverlay.setState((s) => ({ hidden: !s.hidden }))} />}
              <MenuToggle label="Pause at the end of each line" on={autoPause} onClick={() => useOverlay.setState((s) => ({ autoPause: !s.autoPause }))} />
              {!music && !hasSong && active && (
                <button
                  className="menu-item"
                  onClick={() => {
                    repeatLine();
                    setOpen(false);
                  }}
                >
                  <span>{repeating ? 'Stop repeating' : 'Repeat this line 3 times'}</span>
                </button>
              )}
              {!music && <button
                className="menu-item"
                title={file ? file.name : 'Choose a .srt, .vtt or .ass file (or drop one on the video)'}
                onClick={() => {
                  chooseSubtitleFile();
                  setOpen(false);
                }}
              >
                <span>{file ? `Subtitle file: ${file.name.length > 26 ? `${file.name.slice(0, 25)}…` : file.name}` : 'Subtitle file…'}</span>
              </button>}
              {!music && file && (
                <>
                  <div className="menu-row">
                    <span>Timing {offsetLabel(file.offsetMs)}</span>
                    <span className="menu-segmented">
                      <button onClick={() => nudgeFileOffset(-1000)}>−1 s</button>
                      <button onClick={() => nudgeFileOffset(-100)}>−0.1</button>
                      <button onClick={() => nudgeFileOffset(100)}>+0.1</button>
                      <button onClick={() => nudgeFileOffset(1000)}>+1 s</button>
                    </span>
                  </div>
                  <button
                    className="menu-item"
                    onClick={() => {
                      void removeSubtitleFile();
                      setOpen(false);
                    }}
                  >
                    <span>{player()?.source().site === 'file' ? 'Take the subtitle file off' : 'Use the site’s subtitles again'}</span>
                  </button>
                </>
              )}
              <button
                className="menu-item"
                onClick={() => {
                  useOverlay.setState((s) => ({ keysShown: !s.keysShown }));
                  setOpen(false);
                }}
              >
                <span>All keys</span>
              </button>
            </>
          )}
          <button
            className="menu-item menu-power"
            onClick={() => {
              setEnabled(!on);
              setOpen(false);
            }}
          >
            <span>{on ? 'Turn Onigi Reader off' : 'Turn Onigi Reader on'}</span>
          </button>
        </div>
      )}
    </div>
  );
}

function MenuToggle({ label, on, keyName, disabled, onClick }: { label: string; on: boolean; keyName?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button className="menu-item" role="menuitemcheckbox" aria-checked={on} disabled={disabled} onClick={onClick}>
      <span className={`menu-check${on ? ' on' : ''}`}>{on ? '✓' : ''}</span>
      <span>{label}</span>
      {keyName && <kbd>{keyName}</kbd>}
    </button>
  );
}
