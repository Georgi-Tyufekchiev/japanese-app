import { glossParts, notesOf, withoutNotes } from '../glossNotes';

describe('the notes of a gloss', () => {
  it.each([
    ['to eat', 'to eat', []],
    ['dog (Canis (lupus) familiaris)', 'dog ', ['Canis (lupus) familiaris']],
    ['(public) park (small)', ' park ', ['public', 'small']],
    ['bear (any mammal (of', 'bear ', ['any mammal (of']],
    ['smile :)', 'smile :)', []],
  ])('%s', (gloss, plain, notes) => {
    expect(withoutNotes(gloss, '')).toBe(plain);
    expect(notesOf(gloss)).toEqual(notes);
    expect(glossParts(gloss).map((p) => p.text).join('')).toBe(gloss);
  });
});
