export type SongsPart = 'reels' | 'gaps' | 'library';

/** The part of the Songs tab shown last, kept while the app runs (a device preference is not worth a database row). */
let last: SongsPart = 'reels';

export const getSongsPart = (): SongsPart => last;
export const setSongsPart = (part: SongsPart): void => {
  last = part;
};
