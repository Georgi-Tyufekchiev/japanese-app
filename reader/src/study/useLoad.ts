import { useEffect, useState } from 'react';

import { useDataStore } from './dataStore';

export type Loaded<T> = { state: 'loading' } | { state: 'ready'; value: T } | { state: 'failed'; message: string };

/**
 * Runs `load` when the view opens, when the data changes (a merge) and when the tab comes back to the front
 * (the day may have turned, or the phone's data been merged elsewhere).
 */
export function useLoad<T>(load: () => Promise<T>): Loaded<T> {
  const revision = useDataStore((s) => s.revision);
  const [visible, setVisible] = useState(0);
  const [loaded, setLoaded] = useState<Loaded<T>>({ state: 'loading' });

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') setVisible((v) => v + 1);
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  useEffect(() => {
    let active = true;
    load().then(
      (value) => active && setLoaded({ state: 'ready', value }),
      (error: unknown) =>
        active && setLoaded({ state: 'failed', message: error instanceof Error ? error.message : String(error) }),
    );
    return () => {
      active = false;
    };
    // `load` is a fresh closure each render; reload on the triggers above only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, visible]);

  return loaded;
}
