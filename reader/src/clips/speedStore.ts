import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';

import { CLIP_SPEED_KEY, readClipSpeed, type ClipSpeed } from './speed';

/** The clip speed kept for this PC (`speed.ts`), read and written in the extension's local storage. */
export async function loadClipSpeed(): Promise<ClipSpeed> {
  try {
    return readClipSpeed((await browser.storage.local.get(CLIP_SPEED_KEY))[CLIP_SPEED_KEY]);
  } catch {
    return 1;
  }
}

export function saveClipSpeed(speed: ClipSpeed): void {
  void browser.storage.local.set({ [CLIP_SPEED_KEY]: speed }).catch(() => undefined);
}

/** The kept speed, followed while the page is open (a change on another Study tab shows here too). */
export function useClipSpeed(): ClipSpeed {
  const [speed, setSpeed] = useState<ClipSpeed>(1);
  useEffect(() => {
    let live = true;
    void loadClipSpeed().then((s) => live && setSpeed(s));
    const changed = (changes: Record<string, { newValue?: unknown }>, area: string) => {
      if (area === 'local' && CLIP_SPEED_KEY in changes) setSpeed(readClipSpeed(changes[CLIP_SPEED_KEY].newValue));
    };
    browser.storage.onChanged.addListener(changed);
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(changed);
    };
  }, []);
  return speed;
}
