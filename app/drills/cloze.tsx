import { Redirect } from 'expo-router';

/** Fill the gap is a format of the practice session now (docs/practice.md 1); old links open it on its own. */
export default function ClozeDrillRedirect() {
  return <Redirect href={{ pathname: '/practice-session', params: { formats: 'cloze' } }} />;
}
