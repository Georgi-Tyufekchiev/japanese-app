import { getCustomLists } from '@/services/db/queries';
import type { CustomList } from '@/types/kanji';

const natural = new Intl.Collator(['en', 'ja'], { numeric: true, sensitivity: 'base' });

/** Lists by name as a person counts: "Lesson 2" before "Lesson 10". */
export const byName = <T extends { name: string }>(lists: readonly T[]): T[] => [...lists].sort((a, b) => natural.compare(a.name, b.name));

/** Every list, in the order each page of the reader shows them. */
export const readLists = async (): Promise<CustomList[]> => byName(await getCustomLists());
