import { Stack } from 'expo-router';

import { PracticeRunner } from '@/components/drills/PracticeRunner';
import { getListeningDrill } from '@/services/db';
import type { PracticeItem } from '@/types/practice';

const ITEMS = 10;

/** Word ids among a session's subjects (`w:<id>`), for Again. */
const wordIds = (exclude: readonly string[]) =>
  exclude.filter((subject) => subject.startsWith('w:')).map((subject) => Number(subject.slice(2)));

async function load(exclude: readonly string[]): Promise<PracticeItem[]> {
  const items = await getListeningDrill({ count: ITEMS, source: { kind: 'started' }, exclude: wordIds(exclude) });
  return items.map((item): PracticeItem => ({ format: 'listening', item }));
}

/**
 * Listening on its own, from the kanji the learner has started: the practice session's question and summary
 * (`PracticeRunner`), each answer kept in practice_log.
 */
export default function ListeningDrillScreen() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <PracticeRunner load={load} />
    </>
  );
}
