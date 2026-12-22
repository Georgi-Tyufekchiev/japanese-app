import { useEffect, useRef, type RefObject } from 'react';

/** False once the screen is gone, for code that runs after an await or a timer. Call it before the hooks that read it. */
export function useAlive(): RefObject<boolean> {
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return alive;
}
