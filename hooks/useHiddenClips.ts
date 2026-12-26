import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';

import { getHiddenClips, setClipHidden } from '@/services/db/songClips';

/** The app's clips the learner turned off, and the switch for one: it moves at once, and back if it could not be stored. */
export function useHiddenClips(): { hidden: ReadonlySet<string>; toggle: (videoId: string, on: boolean) => void } {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const reload = () =>
    getHiddenClips()
      .then(setHidden)
      .catch(() => undefined);
  useEffect(() => void reload(), []);
  const toggle = (videoId: string, on: boolean) => {
    void Haptics.selectionAsync();
    setHidden((ids) => (on ? new Set([...ids].filter((id) => id !== videoId)) : new Set([...ids, videoId])));
    setClipHidden(videoId, !on).catch(reload);
  };
  return { hidden, toggle };
}
