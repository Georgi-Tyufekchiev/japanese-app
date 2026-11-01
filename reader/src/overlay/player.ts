import type { SavedLineSource } from '@/utils/savedLines';

/** The video the overlay sits on, as the site adapter gives it: the popup pauses it, the keys move through lines. */
export interface PlayerControls {
  paused(): boolean;
  pause(): void;
  play(): void;
  /** Where the video is, in ms. */
  time(): number;
  /** Jumps to `ms` (through the site's player where writing the time would break it, pc-reader.md 6.5). */
  seek(ms: number): void;
  /** The site, and the show the video belongs to (a YouTube channel, a series): "Save to…" remembers per show. */
  source(): {
    site: string;
    show: string | null;
    /** The video id, or the song's catalog id. */
    videoId: string | null;
    title: string;
    /** What a line saved here is a saved line of (`source_kind`); YouTube when left out. */
    kind?: SavedLineSource;
  };
}

let current: PlayerControls | null = null;

export const setPlayer = (controls: PlayerControls | null) => {
  current = controls;
};

export const player = () => current;
