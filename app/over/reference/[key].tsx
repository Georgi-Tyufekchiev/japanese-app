import { Stack, useLocalSearchParams } from 'expo-router';
import type { ComponentType } from 'react';

import { EmptyView } from '@/components/StateView';
import { REFERENCE_PAGES, type ReferencePage } from '@/utils/referencePages';

import Connectors from '../../(tabs)/lessons/connectors';
import Endings from '../../(tabs)/lessons/endings';
import Giving from '../../(tabs)/lessons/giving';
import Kosoado from '../../(tabs)/lessons/kosoado';
import Numbers from '../../(tabs)/lessons/numbers';
import Particles from '../../(tabs)/lessons/particles';
import Questions from '../../(tabs)/lessons/questions';
import Verbs from '../../(tabs)/lessons/verbs';

const PAGES: Record<ReferencePage['key'], ComponentType> = {
  particles: Particles,
  questions: Questions,
  connectors: Connectors,
  giving: Giving,
  endings: Endings,
  verbs: Verbs,
  kosoado: Kosoado,
  numbers: Numbers,
};

/** A reference page of the Lessons tab, over the page it was opened from (hooks/stackRoutes.ts). */
export default function ReferenceOverScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const page = REFERENCE_PAGES.find((p) => p.key === key);
  if (!page) return <EmptyView text="This page could not be found." />;
  const Page = PAGES[page.key];
  return (
    <>
      <Stack.Screen options={{ title: page.title }} />
      <Page />
    </>
  );
}
