import { Redirect, useLocalSearchParams } from 'expo-router';

/** A grammar level list moved to the Lessons tab (docs/navigation-redesign.md 7). */
export default function GrammarLevelRedirect() {
  const { level } = useLocalSearchParams<{ level: string }>();
  return <Redirect href={{ pathname: '/lessons/grammar/level/[level]', params: { level } }} withAnchor />;
}
