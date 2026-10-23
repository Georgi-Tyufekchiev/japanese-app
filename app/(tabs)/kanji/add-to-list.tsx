import { useLocalSearchParams } from 'expo-router';

import { AddToListSheet } from '@/components/AddToListSheet';

/** Add a kanji or a word (from its word sheet) to lists. */
export default function AddToListScreen() {
  const params = useLocalSearchParams<{ kind?: 'kanji' | 'word'; id: string; label: string }>();
  return <AddToListSheet subject={{ kind: params.kind ?? 'kanji', id: Number(params.id), label: params.label }} />;
}
