import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';

import { PracticeRunner } from '@/components/drills/PracticeRunner';
import { buildPracticeSession, getDrillSettings } from '@/services/db';
import { isPracticeFormat } from '@/types/review';

/**
 * The practice session (docs/practice.md 4): the Practice sheet's remembered choices (the `drills` setting), shuffled
 * across the chosen formats. `?formats=reading,cloze` (a comma list) asks only those formats for this run, without
 * changing the setting (the old drill routes open it with one).
 */
export default function PracticeSessionScreen() {
  const params = useLocalSearchParams<{ formats?: string }>();
  const formatsParam = params.formats;

  const load = useCallback(
    async (exclude: readonly string[]) => {
      const settings = await getDrillSettings();
      const only = (formatsParam ?? '').split(',').filter(isPracticeFormat);
      return buildPracticeSession(only.length > 0 ? { ...settings, formats: only } : settings, new Date(), undefined, exclude);
    },
    [formatsParam],
  );

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <PracticeRunner load={load} />
    </>
  );
}
