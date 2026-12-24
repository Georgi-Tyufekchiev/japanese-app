import { useSegments } from 'expo-router';
import { useMemo } from 'react';

import { stackOfSegments, stackRoutes } from './stackRoutes';

/** `stackRoutes` for the stack the learner is in: what every link to a shared page uses, so Back returns to the page it is on. */
export function useStackRoutes() {
  // Widened: without the generated route types (CI), useSegments() is typed as a one-element tuple.
  const segments: readonly string[] = useSegments();
  const stack = stackOfSegments(segments);
  return useMemo(() => stackRoutes(stack), [stack]);
}
