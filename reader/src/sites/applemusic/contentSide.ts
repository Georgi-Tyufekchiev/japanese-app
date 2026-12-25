import { browser } from 'wxt/browser';
import type { ContentScriptContext } from 'wxt/utils/content-script-context';

import { clearLyrics, showLyrics } from '../../lyrics/load';
import { setPlayer } from '../../overlay/player';
import { startWatchRecorder } from '../../overlay/watchRecorder';
import { loadEnglish } from '../../overlay/english';
import { loadFurigana } from '../../overlay/track';
import { clearLyricsActions, setLyricsActions } from '../../lyrics/actions';
import { getSongMemory, setSongMemory } from '../../lyrics/memoryStore';
import { LRCLIB_MESSAGE, type LrclibLyrics, type SongQuery } from '../lrclib';
import { BRIDGE, pageStorefront, readFromPage, type Command, type ToPage } from './bridge';
import { createSongController } from './controller';
import { loadSongsPanel, useSongsUi } from '../../lyrics/ui';

/**
 * The Apple Music adapter's content-script half (docs/pc-reader.md 4.6.1, 6.6): follows the song the page side
 * reports, shows the lyrics the controller picks (Apple's own, else LRCLIB) in the panel, and gives the lyrics the
 * song's clock: the page's `<audio>` element, whose time is in ms where MusicKit's is whole seconds.
 */
export function startAppleMusic(ctx: ContentScriptContext): void {
  const log = (...args: unknown[]) => console.info('[Onigi Reader]', ...args);
  log('Apple Music content script started');
  void loadFurigana();
  void loadEnglish();
  void loadSongsPanel();

  const send = (command: Command) => window.postMessage({ bridge: BRIDGE, from: 'content', ...command } satisfies ToPage, location.origin);

  /** The element that plays the song: the one playing, else one that has played, else the first. */
  const audio = (): HTMLMediaElement | null => {
    const all = [...document.querySelectorAll<HTMLMediaElement>('audio')];
    return all.find((a) => !a.paused) ?? all.find((a) => a.currentTime > 0) ?? all[0] ?? null;
  };

  const lrclib = async (query: SongQuery, fresh?: boolean): Promise<LrclibLyrics | null> => {
    try {
      return ((await browser.runtime.sendMessage({ type: LRCLIB_MESSAGE, ...query, ...(fresh ? { fresh: true } : {}) })) as LrclibLyrics | null) ?? null;
    } catch {
      return null;
    }
  };

  const controller = createSongController({
    show: (parsed, song, isCurrent, offsetMs) => {
      log(`lyrics (${song.source}, ${parsed.timing} timing): ${parsed.lines.length} lines`);
      void showLyrics(parsed, song, isCurrent, offsetMs);
    },
    clear: clearLyrics,
    setStatus: (status) => useSongsUi.setState({ status }),
    lrclib,
    memory: { get: getSongMemory, set: (key, patch) => void setSongMemory(key, patch) },
    offerChanges: (offer) => (offer ? setLyricsActions(offer) : clearLyricsActions()),
    pageStorefront: () => pageStorefront(location.pathname),
    setTimeout: (run, ms) => setTimeout(run, ms),
    clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  });

  setPlayer({
    paused: () => audio()?.paused ?? true,
    pause: () => send({ kind: 'pause' }),
    play: () => send({ kind: 'play' }),
    time: () => (audio()?.currentTime ?? 0) * 1000,
    seek: (ms) => send({ kind: 'seek', ms }),
    // The artist is the show: "Save to…" remembers its choice per artist and makes "<artist> · words".
    source: () => {
      const song = controller.current();
      return {
        site: 'applemusic',
        kind: 'song',
        videoId: song?.songId ?? null,
        title: song ? `${song.title}${song.artist ? ` · ${song.artist}` : ''}`.slice(0, 200) : '',
        show: song?.artist || null,
      };
    },
  });

  // Stats' source: the song's title and the share of its words known (the tally keys songs by id).
  startWatchRecorder(ctx);

  ctx.addEventListener(window, 'message', (event) => {
    if (event.source !== window) return;
    const message = readFromPage(event.data);
    if (!message) return;
    if (message.kind === 'song') {
      const { songId, title, artist, durationMs, accountStorefront } = message;
      log('song', songId, title, artist);
      controller.onSong({ songId, title, artist, durationMs, accountStorefront });
    } else if (message.kind === 'idle') controller.onSong(null);
    else if (message.kind === 'lyrics') controller.onLyrics(message.songId, message.lyrics, message.ttml);
    else if (message.kind === 'nolyrics') controller.onNoLyrics(message.songId);
  });
  send({ kind: 'hello' });

  ctx.onInvalidated(() => {
    controller.dispose();
    clearLyrics();
    setPlayer(null);
  });
}
