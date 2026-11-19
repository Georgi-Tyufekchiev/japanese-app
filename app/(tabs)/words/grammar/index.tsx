import { Redirect } from 'expo-router';

/** Grammar moved to the Lessons tab (docs/navigation-redesign.md 7): old links land there. */
export default function GrammarRedirect() {
  return <Redirect href="/lessons" />;
}
