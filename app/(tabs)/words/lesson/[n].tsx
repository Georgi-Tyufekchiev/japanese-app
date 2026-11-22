import { Redirect, useLocalSearchParams } from 'expo-router';

/** A lesson page moved to the Lessons tab (docs/navigation-redesign.md 7). */
export default function LessonRedirect() {
  const { n } = useLocalSearchParams<{ n: string }>();
  return <Redirect href={{ pathname: '/lessons/[n]', params: { n } }} withAnchor />;
}
