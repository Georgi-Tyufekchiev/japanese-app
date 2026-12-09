import type { NameInfo } from '@/utils/sentence';

/**
 * How a person's name from the names dictionary is shown (docs/pc-sources.md V11). Pure, shared by the overlay and Study.
 */

/** "surname", "given name (female)": what JMnedict says the name is, for the line under the name. */
export function nameLabel(kinds: readonly string[]): string {
  const parts: string[] = [];
  if (kinds.includes('surname')) parts.push('surname');
  if (kinds.includes('fem')) parts.push('given name (female)');
  else if (kinds.includes('masc')) parts.push('given name (male)');
  else if (kinds.includes('given')) parts.push('given name');
  if (kinds.includes('person') && parts.length === 0) parts.push('full name');
  if (kinds.includes('place') && parts.length === 0) parts.push('place');
  return parts.length > 0 ? parts.join(' or ') : 'name';
}

/**
 * Whether the furigana over a name is a guess: JMnedict has one spelling with several readings and nothing says which
 * is usual (佐藤: さとう, さどう, さいとう...). A reading from the text itself (a bracket or ruby hint) replaces the
 * list with that one reading, so it is no guess; so is the only reading a name has.
 */
export const nameReadingIsGuess = (name: NameInfo): boolean => name.readings.length > 1;

/** The readings after the one shown, at most `limit`, for "could also be read". */
export const otherNameReadings = (name: NameInfo, limit = 2): string[] => name.readings.slice(1, 1 + limit);
