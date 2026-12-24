import { createContext } from 'react';

export type SongsPart = 'reels' | 'gaps' | 'library';

/** The part of the Songs tab shown last, kept while the app runs (a device preference is not worth a database row). */
let last: SongsPart = 'reels';

export const getSongsPart = (): SongsPart => last;
export const setSongsPart = (part: SongsPart): void => {
  last = part;
};

/** True inside the Songs tab, where what is shared with the full-screen players follows the app's theme. */
export const InSongsTab = createContext(false);
