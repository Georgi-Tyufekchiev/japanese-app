import { useEffect, useState } from 'react';

import { watchVoiceLevel } from '@/services/voice';

/**
 * The microphone's level (0 to 1) while `active`, from the native `onVoiceLevel` event; null when inactive or when
 * the build doesn't send it (then VoiceButton's ring stays still).
 */
export function useVoiceLevel(active: boolean): number | null {
  const [level, setLevel] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const stop = watchVoiceLevel(setLevel);
    return () => {
      stop();
      setLevel(null);
    };
  }, [active]);
  return level;
}
