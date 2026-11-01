import { useEffect, useRef, useState } from 'react';

export interface Target {
  x: number;
  y: number;
  /** Which way to face once arrived. */
  facing: 1 | -1;
}

export interface Mover extends Target {
  /** On the move: draw the walking pose and let the CSS transition run for `ms`. */
  walking: boolean;
  ms: number;
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Follows `target` at `speed` art units a second (a jump with Reduce Motion, or when there was no earlier place).
 * `delayMs` lets a follower set off a moment after the leader. The first position is never walked to.
 */
export function useMover(target: Target | null, speed: number, delayMs = 0): Mover | null {
  const [mover, setMover] = useState<Mover | null>(target && { ...target, walking: false, ms: 0 });
  const latest = useRef(target);
  latest.current = target;
  const tx = target?.x;
  const ty = target?.y;

  useEffect(() => {
    const goal = latest.current;
    if (!goal) {
      setMover(null);
      return;
    }
    const id = setTimeout(() => {
      setMover((prev) => {
        if (!prev || reducedMotion()) return { ...goal, walking: false, ms: 0 };
        if (prev.x === goal.x && prev.y === goal.y) return prev;
        const dx = goal.x - prev.x;
        const ms = Math.min(14000, Math.max(400, (Math.hypot(dx, goal.y - prev.y) / speed) * 1000));
        return { x: goal.x, y: goal.y, facing: Math.abs(dx) > 2 ? (dx > 0 ? 1 : -1) : prev.facing, walking: true, ms };
      });
    }, delayMs);
    return () => clearTimeout(id);
  }, [tx, ty, speed, delayMs]);

  const walking = mover?.walking ?? false;
  const ms = mover?.ms ?? 0;
  useEffect(() => {
    if (!walking) return;
    const id = setTimeout(() => setMover((cur) => cur && { ...cur, walking: false, facing: latest.current?.facing ?? cur.facing }), ms);
    return () => clearTimeout(id);
  }, [walking, ms, tx, ty]);

  return mover;
}
