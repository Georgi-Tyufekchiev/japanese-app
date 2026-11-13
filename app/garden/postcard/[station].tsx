import { Redirect, useLocalSearchParams } from 'expo-router';

/** Old postcard links (a widget's snapshot) keep working: same station, road and `from`, now under /journey. */
export default function PostcardRedirect() {
  const { station, road, from } = useLocalSearchParams<{ station: string; road?: string; from?: string }>();
  return <Redirect href={{ pathname: '/journey/postcard/[station]', params: { station, ...(road ? { road } : {}), ...(from ? { from } : {}) } }} />;
}
