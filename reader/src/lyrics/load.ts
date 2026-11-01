import { useOverlay } from '../overlay/store';
import { readTrack } from '../overlay/track';
import { clearLyricsActions } from './actions';
import { useLyrics, type SongInfo } from './store';
import { lyricsToCues } from './timing';
import type { ParsedLyrics } from './types';

/**
 * Shows a song's lyrics (docs/pc-reader.md 4.6): the lyrics go to the lyrics store, and as cues to the overlay's, so the
 * track is broken down in batches and the words' knowledge looked up by the same code as a video's subtitles (and
 * cached the same way). `offsetMs` is the song's remembered timing correction. `isCurrent` says whether the song is still playing when each answer comes.
 */
export async function showLyrics(parsed: ParsedLyrics, song: SongInfo, isCurrent: () => boolean = () => true, offsetMs = 0): Promise<void> {
  const cues = lyricsToCues(parsed.lines);
  const translations = parsed.lines.map((line) => line.translation ?? null);
  useLyrics.setState({ song, lines: parsed.lines, timing: parsed.timing, offsetMs });
  useOverlay.setState({
    cues,
    index: -1,
    explained: null,
    english: translations,
    englishTrack: translations.some(Boolean),
    englishCues: [],
  });
  await readTrack(cues, false, isCurrent);
}

/** Takes the lyrics away (the song changed, or the player closed). */
export function clearLyrics(): void {
  useLyrics.setState({ song: null, lines: [], timing: 'None', offsetMs: 0 });
  clearLyricsActions();
  useOverlay.setState({ status: { kind: 'idle' }, cues: [], lines: [], knowledge: {}, index: -1, popup: null, explained: null, english: [], englishTrack: null });
}
