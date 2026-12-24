import { isCourseList } from '../listSections';

it('puts the names the course writes under Course, in any case', () => {
  for (const name of ['MNN 1 · words', 'mnn 12 · words', 'MNN · verbs', 'MNN · kanji', 'MNN 4 · expressions', 'Core 1–500', 'core 501–1000']) {
    expect(isCourseList(name)).toBe(true);
  }
});

it('counts a list a lesson page is linked to as the course’s', () => {
  expect(isCourseList('Week 3', ['week 3'])).toBe(true);
});

it('leaves the learner’s own lists alone', () => {
  for (const name of ['Trip to Kyoto', 'Core words I like', 'MNN review', '食べ物']) expect(isCourseList(name, ['Week 3'])).toBe(false);
});
