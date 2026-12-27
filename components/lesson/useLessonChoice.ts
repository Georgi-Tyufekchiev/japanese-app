import * as Haptics from 'expo-haptics';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { recordLessonChange } from '@/services/learningActivity';
import { getGrammarSettings, updateGrammarSettings } from '@/services/db';

/**
 * The learner's lesson, read again on each focus, and the one way the Lessons tab writes it. Undefined until the
 * settings are read, so no page flashes lesson 1 before theirs; null when they have chosen none.
 */
export function useLessonChoice(): [number | null | undefined, (lesson: number) => void] {
  const [mine, setMine] = useState<number | null | undefined>(undefined);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void getGrammarSettings().then((s) => active && setMine(s.lesson));
      return () => {
        active = false;
      };
    }, []),
  );

  const set = useCallback((lesson: number) => {
    void Haptics.selectionAsync();
    setMine(lesson);
    void updateGrammarSettings({ lesson }).then((s) => {
      recordLessonChange(mine ?? null, s.lesson);
      setMine(s.lesson);
    });
  }, [mine]);

  return [mine, set];
}
