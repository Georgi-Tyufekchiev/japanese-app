import { Redirect } from 'expo-router';

/** Grammar moved to the Lessons tab (docs/navigation-redesign.md 7): old links land on its Reference page. */
export default function GrammarRedirect() {
  return <Redirect href="/lessons/reference" withAnchor />;
}
