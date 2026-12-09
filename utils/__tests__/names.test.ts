import { nameLabel, nameReadingIsGuess, otherNameReadings } from '@/utils/names';

describe('nameLabel', () => {
  it.each([
    [['surname'], 'surname'],
    [['fem', 'surname'], 'surname or given name (female)'],
    [['masc'], 'given name (male)'],
    [['given'], 'given name'],
    [['person'], 'full name'],
    [[], 'name'],
    [['place'], 'place'],
  ])('%j -> %s', (kinds, expected) => {
    expect(nameLabel(kinds)).toBe(expected);
  });
});

describe('a name reading', () => {
  it('is a guess when the dictionary has several, and not when it has one', () => {
    expect(nameReadingIsGuess({ readings: ['さとう', 'さどう'], kinds: [] })).toBe(true);
    expect(nameReadingIsGuess({ readings: ['ごじょう'], kinds: [] })).toBe(false);
    expect(nameReadingIsGuess({ readings: [], kinds: [] })).toBe(false);
  });

  it('lists the others after the one shown', () => {
    expect(otherNameReadings({ readings: ['a', 'b', 'c', 'd'], kinds: [] })).toEqual(['b', 'c']);
  });
});
