import { posLabel, posLabels, wordType } from '../partOfSpeech';

const sense = (pos: string[]) => ({ pos, glosses: ['x'], misc: [] });

describe('posLabel', () => {
  it('names adjective kinds', () => {
    expect(posLabel('adj-i')).toBe('い-adjective');
    expect(posLabel('adj-na')).toBe('な-adjective');
  });

  it('names verb classes, including every godan code', () => {
    expect(posLabel('v1')).toBe('ru-verb (ichidan)');
    expect(posLabel('v5r')).toBe('u-verb (godan)');
    expect(posLabel('v5k')).toBe('u-verb (godan)');
    expect(posLabel('v5k-s')).toBe('u-verb (行く)');
  });

  it('names the くれる class and the archaic verb and adjective classes', () => {
    expect(posLabel('v1-s')).toBe('ru-verb (くれる)');
    expect(posLabel('v2k-s')).toBe('nidan verb (archaic)');
    expect(posLabel('v4k')).toBe('yodan verb (archaic)');
    expect(posLabel('vr')).toBe('archaic verb');
    expect(posLabel('adj-nari')).toBe('archaic adjective');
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
    expect(wordType([sense(['adj-na']), sense(['n'])])).toBe('な-adjective');
    expect(wordType([sense(['v1', 'vt'])])).toBe('ru-verb (ichidan) · transitive');
  });

  it('follows the class of the word, not only its first sense (暇 is shown as 暇な)', () => {
    expect(wordType([sense(['n']), sense(['adj-na'])], 'adj-na')).toBe('な-adjective');
    expect(wordType([sense(['adj-na', 'n'])], 'adj-na')).toBe('な-adjective · noun');
    expect(wordType([sense(['adj-na', 'adj-no', 'n'])], 'adj-na')).toBe('な-adjective · takes の · noun');
  });

  it('names a の-adjective and drops the な-adjective and "takes の" of its first sense', () => {
    expect(wordType([sense(['adj-na', 'adj-no', 'n'])], 'adj-no')).toBe('の-adjective · noun');
    expect(wordType([sense(['n', 'adj-no'])], 'adj-no')).toBe('の-adjective');
    expect(wordType([sense(['n', 'adj-no'])], null)).toBe('noun · takes の');
  });

  it('names a noun + する that is also a な-adjective as a する verb', () => {
    expect(wordType([sense(['adj-na', 'n', 'vs'])], 'vs')).toBe('noun · する verb');
    expect(wordType([sense(['n', 'vs'])], 'vs')).toBe('noun · する verb');
    expect(wordType([sense(['n'])], 'vs')).toBe('する verb');
  });

  it('keeps the first-sense details of a verb', () => {
    expect(wordType([sense(['v1', 'vt'])], 'v1')).toBe('ru-verb (ichidan) · transitive');
  });

  it('is empty without senses or parts of speech', () => {
    expect(wordType([])).toBe('');
    expect(wordType([sense([])])).toBe('');
  });
});
