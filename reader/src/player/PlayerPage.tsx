import { useEffect, useRef, useState, type DragEvent } from 'react';

import { ControlButton } from '../overlay/ControlButton';
import { Overlay } from '../overlay/Overlay';
import { Panel } from '../overlay/Panel';
import { shareWidth, usePanelShare } from '../overlay/panelWidth';
import { useOverlay } from '../overlay/store';
import grammarCss from '../overlay/grammar.css?inline';
import mineCss from '../overlay/mine.css?inline';
import baseCss from '../ui/base.css?inline';
import { Brand } from '../ui/Brand';
import { InfoButton } from '../ui/InfoButton';
import { FullScreenIcon } from '../ui/FullScreenIcon';
import { openStudy } from '../ui/openStudy';
import { PageHeader } from '../ui/PageHeader';
import { SoundIcon } from '../ui/SoundIcon';
import overlayThemeCss from '../ui/overlay-theme.css?inline';
import controlCss from '../overlay/control.css?inline';
import panelCss from '../overlay/panel.css?inline';
import overlayCss from '../overlay/overlay.css?inline';
import {
  acceptDroppedFile,
  bindVideo,
  chooseFolder,
  chooseVideo,
  episodesOf,
  neighbourOf,
  playFolderFile,
  playNeighbour,
  resumeFolder,
  startPlayer,
  usePlayer,
} from './controller';
import { mountShadow } from './mount';

type Recents = ReturnType<typeof usePlayer.getState>['recents'];

const fmt = (seconds: number) => {
  if (!Number.isFinite(seconds)) return '0:00';
  const s = Math.floor(seconds);
  const [h, m, sec] = [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60];
  return `${h > 0 ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(sec).padStart(2, '0')}`;
};

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['TEXTAREA', 'SELECT'].includes(target.tagName) || (target.tagName === 'INPUT' && (target as HTMLInputElement).type !== 'range'));

/** The panel is as tall as the picture it sits beside. */
const fitToPicture = () => document.querySelector('.pl-picture');

/**
 * The local video page (docs/pc-sources.md V3): the picture with the overlay's line over it, a control bar under it with
 * the 鬼 button, and the transcript beside it. Full screen takes all of it, so the line and the transcript stay.
 */
export function PlayerPage() {
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const overlayHost = useRef<HTMLDivElement>(null);
  const controlHost = useRef<HTMLDivElement>(null);
  const panelHost = useRef<HTMLDivElement>(null);
  const { fileName, description, folder, notice, ended, recents } = usePlayer();
  const panelOpen = useOverlay((s) => s.panelOpen);
  // The transcript's width, the one every site has: a share of the window, dragged on its left edge.
  const panelShare = usePanelShare((s) => s.share);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [paused, setPaused] = useState(true);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [full, setFull] = useState(false);
  const [dragging, setDragging] = useState(false);

  // A drop the overlay took (a subtitle file on the picture) never reaches the page's own handler: the highlight ends here.
  useEffect(() => {
    const end = () => setDragging(false);
    window.addEventListener('drop', end, true);
    window.addEventListener('dragend', end, true);
    return () => {
      window.removeEventListener('drop', end, true);
      window.removeEventListener('dragend', end, true);
    };
  }, []);

  // The overlay's parts, drawn once into shadow roots, and the page's side of it (keys, minutes, subtitle drop).
  useEffect(() => {
    bindVideo(video.current);
    const ends = [
      mountShadow(overlayHost.current!, [overlayThemeCss, baseCss, overlayCss, grammarCss, mineCss].join('\n'), () => <Overlay />, 'onigi-root'),
      mountShadow(controlHost.current!, [overlayThemeCss, controlCss].join('\n'), () => <ControlButton />),
      mountShadow(panelHost.current!, [overlayThemeCss, baseCss, panelCss, grammarCss, mineCss].join('\n'), () => <Panel fitTo={fitToPicture} />),
    ];
    let stopped = false;
    let dispose: (() => void) | undefined;
    void startPlayer().then((ctx) => (stopped ? ctx.dispose() : (dispose = ctx.dispose)));
    return () => {
      stopped = true;
      dispose?.();
      ends.forEach((end) => end());
      bindVideo(null);
    };
  }, []);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void stage.current?.requestFullscreen();
  };
  const togglePlay = () => {
    const v = video.current;
    if (!v || !v.src) return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  };

  // The page's own three keys, beside the overlay's (keys.ts, which takes its own first): Space, ← →, F.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey || isTyping(event.target)) return;
      const v = video.current;
      if (!v) return;
      const k = event.key.toLowerCase();
      const handled = () => event.preventDefault();
      if (k === ' ') return void (handled(), togglePlay());
      if (k === 'arrowleft' || k === 'arrowright') {
        handled();
        v.currentTime = Math.max(0, v.currentTime + (k === 'arrowleft' ? -5 : 5));
        return;
      }
      if (k === 'f') return void (handled(), toggleFullscreen());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Dropping on the page: a video plays (a subtitle file dropped on the picture is the overlay's); nothing navigates away.
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) acceptDroppedFile(file);
  };

  const episodes = episodesOf(folder);
  const next = neighbourOf(1);
  const previous = neighbourOf(-1);
  const playing = fileName !== null;

  return (
    <div
      className="pl-page"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <PageHeader
        className="pl-top"
        lead={<Brand />}
        title="Local video"
        note={
          playing && (
            <span className="pl-title" title={fileName ?? undefined}>
              {description?.title}
            </span>
          )
        }
        actions={
          <>
            {folder && episodes.length > 1 && (
              <>
                <button className="pl-button" disabled={!previous} title="Previous episode" onClick={() => void playNeighbour(-1)}>
                  ‹
                </button>
                <select className="pl-select" value={fileName ?? ''} aria-label="Episodes" onChange={(event) => void playFolderFile(event.target.value)}>
                  {episodes.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
                <button className="pl-button" disabled={!next} title="Next episode" onClick={() => void playNeighbour(1)}>
                  ›
                </button>
              </>
            )}
            <button className="pl-button" onClick={chooseVideo}>
              Open video…
            </button>
            <button className="pl-button" onClick={() => void chooseFolder()}>
              Open folder…
            </button>
            <button className="pl-button" onClick={() => void openStudy()}>
              Study
            </button>
          </>
        }
      />

      {!playing && (
        <PlayerStart
          dragging={dragging}
          notice={notice}
          recents={recents}
          onVideo={chooseVideo}
          onFolder={() => void chooseFolder()}
          onRecent={(folderEntry) => void resumeFolder(folderEntry)}
        />
      )}

      <div className="pl-stage" ref={stage} hidden={!playing}>
        <div className="pl-main">
          <div className={`pl-picture${dragging ? ' dragging' : ''}`}>
            <video
              ref={video}
              className="pl-video"
              playsInline
              onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
              onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
              onDurationChange={(event) => setDuration(event.currentTarget.duration)}
              onPlay={() => setPaused(false)}
              onPause={() => setPaused(true)}
              onVolumeChange={(event) => {
                setVolume(event.currentTarget.volume);
                setMuted(event.currentTarget.muted);
              }}
            />
            <div className="pl-overlay-host" ref={overlayHost} />
            {notice && playing && <p className="pl-notice">{notice}</p>}
            {ended && next && (
              <button className="pl-next" onClick={() => void playNeighbour(1)}>
                Next episode · {next} ▶
              </button>
            )}
          </div>
          <div className="pl-bar">
            <button className="pl-bar-button" onClick={togglePlay} aria-label={paused ? 'Play' : 'Pause'} title="Play / pause (Space)">
              {paused ? '▶' : '❚❚'}
            </button>
            <span className="pl-time">
              {fmt(time)} / {fmt(duration)}
            </span>
            <input
              className="pl-seek"
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(time, duration || 0)}
              aria-label="Position"
              onChange={(event) => {
                if (video.current) video.current.currentTime = Number(event.target.value);
              }}
              onPointerUp={(event) => event.currentTarget.blur()}
            />
            <button className="pl-bar-button" onClick={() => video.current && (video.current.muted = !video.current.muted)} aria-label={muted ? 'Unmute' : 'Mute'} title="Mute">
              <SoundIcon on={!muted && volume !== 0} />
            </button>
            <input
              className="pl-volume"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              aria-label="Volume"
              onChange={(event) => {
                if (!video.current) return;
                video.current.muted = false;
                video.current.volume = Number(event.target.value);
              }}
              onPointerUp={(event) => event.currentTarget.blur()}
            />
            <div className="pl-control-host" ref={controlHost} />
            <button className="pl-bar-button" onClick={toggleFullscreen} aria-label={full ? 'Leave full screen' : 'Full screen'} title="Full screen (F)">
              <FullScreenIcon full={full} />
            </button>
          </div>
        </div>
        <aside className={`pl-side${panelOpen ? ' open' : ''}`} style={{ width: shareWidth(panelShare) }}>
          <div ref={panelHost} />
        </aside>
      </div>
    </div>
  );
}

/** Nothing playing: the picker in the middle, the folders opened before beside it (as the text reader's start). */
export function PlayerStart({
  dragging,
  notice,
  recents,
  onVideo,
  onFolder,
  onRecent,
}: {
  dragging: boolean;
  notice: string | null;
  recents: Recents;
  onVideo: () => void;
  onFolder: () => void;
  onRecent: (folder: Recents[number]) => void;
}) {
  return (
    <main className={`pl-start${dragging ? ' dragging' : ''}`}>
      <div className={recents.length > 0 ? 'columns pl-start-columns' : 'pl-start-columns'}>
        <div className="pl-start-main">
          <h2>Watch a video from your computer</h2>
          <div className="pl-start-actions">
            <button className="pl-button primary" onClick={onVideo}>
              Open a video…
            </button>
            <button className="pl-button" onClick={onFolder}>
              Open a folder…
            </button>
          </div>
          {notice && <p className="pl-notice-line">{notice}</p>}
          <p className="pl-hint">
            MP4, WebM, MKV (H.264 + AAC) · subtitles .srt, .vtt, .ass
            <InfoButton label="local video">
              Plays what Chrome plays. A subtitle file next to the video, or dropped on it, is used. In a folder, the next episode and its subtitle file are found for you.
            </InfoButton>
          </p>
        </div>
        {recents.length > 0 && (
          <section className="pl-recents">
            <h2>Folders you opened</h2>
            <ul>
              {recents.map((folderEntry) => (
                <li key={folderEntry.id}>
                  <button className="pl-recent" onClick={() => onRecent(folderEntry)}>
                    <span className="pl-recent-name">{folderEntry.name}</span>
                    {folderEntry.last && <span className="pl-recent-last">{folderEntry.last}</span>}
                  </button>
                </li>
              ))}
            </ul>
            <p className="pl-hint">Chrome asks again before reopening a folder.</p>
          </section>
        )}
      </div>
    </main>
  );
}
