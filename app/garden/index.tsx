import { Redirect } from 'expo-router';

/** The garden is gone (docs/journey.md): old links, such as a widget on the Home Screen, land on Tama's journey. */
export default function GardenRedirect() {
  return <Redirect href="/journey" />;
}
