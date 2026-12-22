import { useEffect, useRef, type RefObject } from 'react';

export type Later = (fn: () => void, ms: number) => void;

/** Timers that die with the screen. */
export function useLater(alive: RefObject<boolean>): Later {
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending) clearTimeout(timer);
      pending.clear();
    };
  }, []);
  return (fn, ms) => {
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      if (alive.current) fn();
    }, ms);
    timers.current.add(timer);
  };
}
