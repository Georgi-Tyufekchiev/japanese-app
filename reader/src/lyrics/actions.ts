import { create } from 'zustand';

/**
 * What the lyrics on screen let the learner change, handed over by the adapter that owns the song: search again with
 * a corrected artist and title, use a file of their own, save the timing correction. A missing one hides its control.
 * `search` and `file` answer with a message when they found nothing, null when the lyrics changed.
 */
export interface LyricsActions {
  search?(artist: string, title: string): Promise<string | null>;
  file?(text: string): Promise<string | null>;
  offset?(ms: number): void;
  /** LRCLIB lyrics without an id (cached before ids were kept): asks LRCLIB again. A message when it couldn't. */
  identify?(): Promise<string | null>;
  /** What the search form starts with: the adapter's best guess at the artist and title. */
  guess?: { artist: string; title: string };
}

export const useLyricsActions = create<LyricsActions>(() => ({}));

export const setLyricsActions = (actions: LyricsActions) => useLyricsActions.setState(actions, true);
export const clearLyricsActions = () => useLyricsActions.setState({}, true);
