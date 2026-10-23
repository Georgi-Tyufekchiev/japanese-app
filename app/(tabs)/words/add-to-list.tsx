import { useLocalSearchParams } from 'expo-router';

import { AddToListSheet } from '@/components/AddToListSheet';

/** Add a word to lists, from the Words tab. */
export default function WordAddToListScreen() {
  const params = useLocalSearchParams<{ id: string; label: string }>();
  return <AddToListSheet subject={{ kind: 'word', id: Number(params.id), label: params.label }} />;
}
