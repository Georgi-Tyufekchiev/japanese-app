import { browser } from 'wxt/browser';

import { showLyrics, clearLyrics } from '../../lyrics/load';
import { getSongMemory, setSongMemory } from '../../lyrics/memoryStore';
import { clearLyricsActions, setLyricsActions } from '../../lyrics/actions';
import { useSongsUi } from '../../lyrics/ui';
import { LRCLIB_MESSAGE, LrclibUnreachable, type LrclibLyrics, type SongQuery } from '../lrclib';
import type { SongDeps } from './songSession';

/** Asks the background for a song's lyrics (it alone may reach LRCLIB); null when there are none. Throws `LrclibUnreachable`. */
async function lrclib(query: SongQuery, fresh?: boolean): Promise<LrclibLyrics | null> {
  let answer: LrclibLyrics | 'offline' | null;
  try {
    answer = (await browser.runtime.sendMessage({ type: LRCLIB_MESSAGE, ...query, ...(fresh ? { fresh: true } : {}) })) as typeof answer;
  } catch {
    return null;
  }
  if (answer === 'offline') throw new LrclibUnreachable();
  return answer ?? null;
}

/** A song session's way to the page, in a content script. */
export function songDeps(log: (...args: unknown[]) => void): SongDeps {
  return {
    show: (parsed, song, isCurrent, offsetMs) => {
      log(`lyrics (${song.source}, ${parsed.timing} timing): ${parsed.lines.length} lines`);
      void showLyrics(parsed, song, isCurrent, offsetMs);
    },
    clear: clearLyrics,
    setStatus: (status) => useSongsUi.setState({ status }),
    lrclib,
    memory: { get: getSongMemory, set: (key, patch) => void setSongMemory(key, patch) },
    offerChanges: (offer) => (offer ? setLyricsActions(offer) : clearLyricsActions()),
    setTimeout: (run, ms) => setTimeout(run, ms),
    clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
  };
}
