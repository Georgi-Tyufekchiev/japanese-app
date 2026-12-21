import { useCallback, useEffect, useMemo, useState } from 'react';

import { setGapSound, setGapVolume, setGapWait, setReelsFurigana } from '@/services/db/deviceState';
import { setSfxEnabled } from '@/services/sfx';

/** The settings the gap game keeps on this device (docs/songs.md 12): the sheet changes them on the start screen and in play. */
export interface GapSettingsValues {
  wait: boolean;
  /** One furigana setting for both games (Reels has the same). */
  furigana: boolean;
  sound: boolean;
  /** The video's volume, 0-100. */
  volume: number;
}

export interface GapSettings extends GapSettingsValues {
  setWait: (on: boolean) => void;
  setFurigana: (on: boolean) => void;
  setSound: (on: boolean) => void;
  setVolume: (volume: number) => void;
}

const quiet = (promise: Promise<void>): void => {
  void promise.catch(() => undefined);
};

/** The settings as state, saved as they change; the sound switch also drives `services/sfx`. */
export function useGapSettings(initial: GapSettingsValues): GapSettings {
  const [values, setValues] = useState(initial);
  useEffect(() => setSfxEnabled(values.sound), [values.sound]);
  const setWait = useCallback((wait: boolean) => {
    setValues((v) => ({ ...v, wait }));
    quiet(setGapWait(wait));
  }, []);
  const setFurigana = useCallback((furigana: boolean) => {
    setValues((v) => ({ ...v, furigana }));
    quiet(setReelsFurigana(furigana));
  }, []);
  const setSound = useCallback((sound: boolean) => {
    setValues((v) => ({ ...v, sound }));
    quiet(setGapSound(sound));
  }, []);
  const setVolume = useCallback((volume: number) => {
    setValues((v) => ({ ...v, volume }));
    quiet(setGapVolume(volume));
  }, []);
  return useMemo(() => ({ ...values, setWait, setFurigana, setSound, setVolume }), [values, setWait, setFurigana, setSound, setVolume]);
}
