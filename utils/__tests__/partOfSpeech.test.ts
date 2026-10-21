import { posLabel, posLabels, wordType } from '../partOfSpeech';

const sense = (pos: string[]) => ({ pos, glosses: ['x'], misc: [] });

describe('posLabel', () => {
  it('names adjective kinds', () => {
    expect(posLabel('adj-i')).toBe('i-adjective');
    expect(posLabel('adj-na')).toBe('na-adjective');
  });

  it('names verb classes, including every godan code', () => {
    expect(posLabel('v1')).toBe('ru-verb (ichidan)');
    expect(posLabel('v5r')).toBe('u-verb (godan)');
    expect(posLabel('v5k')).toBe('u-verb (godan)');
    expect(posLabel('v5k-s')).toBe('u-verb (行く)');
  });

  it('returns unknown codes unchanged', () => {
    expect(posLabel('xyz')).toBe('xyz');
  });
});

describe('posLabels', () => {
  it('drops duplicate labels', () => {
    expect(posLabels(['n', 'vs', 'vs-i'])).toEqual(['noun', 'する verb']);
  });
});

describe('wordType', () => {
  it('describes the first sense', () => {
    expect(wordType([sense(['adj-na']), sense(['n'])])).toBe('na-adjective');
    expect(wordType([sense(['v1', 'vt'])])).toBe('ru-verb (ichidan) · transitive');
  });

  it('is empty without senses or parts of speech', () => {
    expect(wordType([])).toBe('');
    expect(wordType([sense([])])).toBe('');
  });
});
