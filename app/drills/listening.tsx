import { Redirect } from 'expo-router';

/** Listening is a format of the practice session now (docs/practice.md 1); old links open it on its own. */
export default function ListeningDrillRedirect() {
  return <Redirect href={{ pathname: '/practice-session', params: { formats: 'listening' } }} />;
}
