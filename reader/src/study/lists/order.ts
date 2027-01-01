const natural = new Intl.Collator(['en', 'ja'], { numeric: true, sensitivity: 'base' });

/** Lists by name as a person counts: "Lesson 2" before "Lesson 10". */
export function byName<T extends { name: string }>(lists: readonly T[]): T[] {
  return [...lists].sort((a, b) => natural.compare(a.name, b.name));
}
