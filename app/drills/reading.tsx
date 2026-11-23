import { Redirect } from 'expo-router';

/** Readings is a format of the practice session now (docs/practice.md 1); old links open it on its own. */
export default function ReadingDrillRedirect() {
  return <Redirect href={{ pathname: '/practice-session', params: { formats: 'reading' } }} />;
}
