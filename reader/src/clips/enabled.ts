import { browser } from 'wxt/browser';

/**
 * Whether the overlay records the sound of lines (audio clips, docs/pc-reader.md 4.7): on at first, kept for this PC
 * in the extension's local storage, set in Study → Settings and carried in the PC file.
 */
export const CLIPS_KEY = 'onigi-reader:clips';

/** The kept value (anything that is not a boolean is the first choice: on). */
export const readClipsOn = (value: unknown): boolean => value !== false;

let on = true;
let watching = false;

/** Reads the setting, and follows a change made in Study while a video is open. */
export async function loadClipsOn(): Promise<void> {
  try {
    on = readClipsOn((await browser.storage.local.get(CLIPS_KEY))[CLIPS_KEY]);
    if (!watching) {
      watching = true;
      browser.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && CLIPS_KEY in changes) on = readClipsOn(changes[CLIPS_KEY].newValue);
      });
    }
  } catch {
    // Storage unavailable: on, as before.
  }
}

export const clipsOn = (): boolean => on;
