import { Redirect } from 'expo-router';

/** Lists moved to the Words tab (docs/navigation-redesign.md 7). */
export default function ListsRedirect() {
  return <Redirect href="/words/lists" withAnchor />;
}
