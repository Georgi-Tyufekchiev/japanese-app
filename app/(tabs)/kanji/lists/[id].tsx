import { Redirect, useLocalSearchParams } from 'expo-router';

/** A list moved to the Words tab (docs/navigation-redesign.md 7). */
export default function ListRedirect() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Redirect href={{ pathname: '/words/lists/[id]', params: { id } }} withAnchor />;
}
