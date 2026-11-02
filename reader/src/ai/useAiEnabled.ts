import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';

import { AI_SETTINGS_KEY, readAiSettings } from './translate';

/** Whether the learner has turned the local AI on (Settings), kept up to date while the page is open. */
export function useAiEnabled(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () =>
      browser.storage.local
        .get(AI_SETTINGS_KEY)
        .then((stored) => live && setEnabled(readAiSettings(stored[AI_SETTINGS_KEY]).enabled))
        .catch(() => undefined);
    void read();
    const changed = (_: unknown, area: string) => area === 'local' && void read();
    browser.storage.onChanged.addListener(changed);
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(changed);
    };
  }, []);
  return enabled;
}
