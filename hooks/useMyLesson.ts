import { useEffect, useState } from 'react';

import { getGrammarSettings } from '@/services/db';

// One read for every row that mounts together (a reference page's list), dropped once it settles so the next page
// reads the lesson afresh.
let pending: Promise<number | null> | null = null;

const readMyLesson = (): Promise<number | null> => {
  pending ??= getGrammarSettings()
    .then((s) => s.lesson)
    .catch(() => null)
    .finally(() => {
      pending = null;
    });
  return pending;
};

/** The learner's lesson (the `grammar` setting `lesson`), or null when none is set or until it is read. */
export function useMyLesson(): number | null {
  const [lesson, setLesson] = useState<number | null>(null);
  useEffect(() => {
    let active = true;
    void readMyLesson().then((l) => active && setLesson(l));
    return () => {
      active = false;
    };
  }, []);
  return lesson;
}
