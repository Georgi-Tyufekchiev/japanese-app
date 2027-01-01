import { beforeEach, describe, expect, it } from 'vitest';

import { chooseLine, setMined, useReading } from '../readingState';

const start = useReading.getState();

describe('reading state', () => {
  beforeEach(() => useReading.setState(start, true));

  it('keeps the word, open grammar and scroll of the same line', () => {
    chooseLine('a');
    setMined({ word: 2, open: ['te-mo-ii'], detailScroll: 300, indexScroll: 40 });
    chooseLine('a');
    expect(useReading.getState().mined).toMatchObject({ lineKey: 'a', word: 2, open: ['te-mo-ii'], detailScroll: 300 });
  });

  it('starts another line fresh, leaving the list where it was', () => {
    chooseLine('a');
    setMined({ word: 2, open: ['te-mo-ii'], detailScroll: 300, indexScroll: 40 });
    chooseLine('b');
    expect(useReading.getState().mined).toMatchObject({ lineKey: 'b', word: null, open: [], detailScroll: 0, indexScroll: 40 });
  });
});
