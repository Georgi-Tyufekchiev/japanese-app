import type { SavedLineSource } from '@/utils/savedLines';

/**
 * Every site the overlay runs on, as data: the entrypoints, the "any page" script, the background's sender check, Stats,
 * the subtitle files' memory and Study's texts all read it. What shared code needs about a kind of source (its name, its
 * links) is in `utils/savedLines.ts`. `siteContract.test.ts` runs over this list, so a new site fails until it is whole.
 */
export interface SiteInfo {
  /** Stored in the watch log, the word tallies and the subtitle memory: never renamed. */
  id: string;
  name: string;
  matches: string[];
  kind: 'video' | 'music';
  /** What a line saved here is a saved line of (`source_kind`). */
  sourceKind: SavedLineSource;
  /** Its `show` is a series, so one file timing carries to the next episode. */
  series: boolean;
  /** The sound of saved lines can be recorded (not where the video is encrypted). */
  clips: boolean;
  /** Stats' name for something watched there whose title was not kept. */
  untitled: string;
}

export const YOUTUBE: SiteInfo = {
  id: 'youtube', name: 'YouTube', matches: ['*://www.youtube.com/*'], kind: 'video', sourceKind: 'youtube', series: false, clips: true, untitled: 'A YouTube video',
};
export const NETFLIX: SiteInfo = {
  id: 'netflix', name: 'Netflix', matches: ['*://www.netflix.com/*'], kind: 'video', sourceKind: 'netflix', series: true, clips: false, untitled: 'A Netflix title',
};
export const APPLE_MUSIC: SiteInfo = {
  id: 'applemusic', name: 'Apple Music', matches: ['*://music.apple.com/*'], kind: 'music', sourceKind: 'song', series: false, clips: false, untitled: 'A song in Apple Music',
};

export const SITES: readonly SiteInfo[] = [APPLE_MUSIC, NETFLIX, YOUTUBE];

export const siteOfId = (id: string): SiteInfo | undefined => SITES.find((site) => site.id === id);

/** The start of a site's pages: `*://www.youtube.com/*` is `https://www.youtube.com/`. */
export const originsOf = (site: SiteInfo): string[] => site.matches.map((match) => match.replace('*://', 'https://').replace(/\*$/, ''));

/** Whether a page is on a site the overlay runs on: only such a content script may ask the background for things. */
export const isSiteUrl = (url: string | undefined): boolean => !!url && SITES.some((site) => originsOf(site).some((origin) => url.startsWith(origin)));
