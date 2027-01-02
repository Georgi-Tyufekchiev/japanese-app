import { describe, expect, it } from 'vitest';

import { byName } from '../order';

const sorted = (...names: string[]) => byName(names.map((name) => ({ name }))).map((l) => l.name);

describe('lists by name', () => {
  it('counts numbers as a person does', () => {
    expect(sorted('Lesson 10', 'Lesson 2', 'food', 'Lesson 1', 'Animals')).toEqual(['Animals', 'food', 'Lesson 1', 'Lesson 2', 'Lesson 10']);
    expect(sorted('第10課', '第2課')).toEqual(['第2課', '第10課']);
  });

  it('leaves the list it was given as it was', () => {
    const given = [{ name: 'b' }, { name: 'a' }];
    byName(given);
    expect(given.map((l) => l.name)).toEqual(['b', 'a']);
  });
});
