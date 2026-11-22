import { Redirect, useLocalSearchParams } from 'expo-router';

/** This sheet moved to the Words tab's Lists (docs/navigation-redesign.md 7). */
export default function ListPasteRedirect() {
  const params = useLocalSearchParams<Record<string, string>>();
  return <Redirect href={{ pathname: '/words/lists/paste', params }} withAnchor />;
}
