import { useEffect, useRef, useState } from 'react';

import { playTick } from '@/services/sfx';
import { COUNTDOWN_STEP_MS } from '@/utils/gapRound';

/** 3-2-1 before a round with a video. `count` is the number shown (0: none). */
export function useCountdown(onDone: () => void) {
  const [count, setCount] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const open = useRef(false);
  const begun = useRef(false);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const start = () => {
    clear();
    begun.current = true;
    open.current = true;
    let n = 3;
    setCount(n);
    playTick(false);
    const stepOn = () => {
      n -= 1;
      if (n > 0) {
        setCount(n);
        playTick(false);
        timer.current = setTimeout(stepOn, COUNTDOWN_STEP_MS);
        return;
      }
      timer.current = null;
      open.current = false;
      setCount(0);
      playTick(true);
      onDone();
    };
    timer.current = setTimeout(stepOn, COUNTDOWN_STEP_MS);
  };
  /** Stopped, or not started yet: the next `start` counts from 3. */
  const reset = () => {
    clear();
    open.current = false;
    begun.current = false;
    setCount(0);
  };
  const isOpen = (): boolean => open.current;
  /** Started for this round already (it may be over). */
  const hasBegun = (): boolean => begun.current;
  return { count, start, reset, isOpen, hasBegun };
}
