import { Redirect } from 'expo-router';

/** This reference page moved to the Lessons tab (docs/navigation-redesign.md 7). */
export default function QuestionsRedirect() {
  return <Redirect href="/lessons/questions" withAnchor />;
}
