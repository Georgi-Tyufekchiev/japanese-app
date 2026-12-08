import { forecastMinutes, KIND_NAMES, KINDS, minutesPhrase, percentOf } from '@/utils/statsAnswers';

describe('shared stats answers', () => {
  it('names the four kinds in the order Stats shows them', () => {
    expect(KINDS).toEqual(['writing', 'kanji', 'word', 'production']);
    expect(KINDS.map((kind) => KIND_NAMES[kind])).toEqual(['Writing', 'Kanji cards', 'Word cards', 'English → Japanese']);
  });

  it('says shares and minutes the way a person does', () => {
    expect(percentOf(0.874)).toBe('87%');
    expect(minutesPhrase(0.2)).toBe('under a minute');
    expect(minutesPhrase(5.6)).toBe('about 6 min');
  });

  it('estimates the minutes of the scheduled days from the median times', () => {
    const days = [{ date: '2026-11-13', cards: 6, writing: 2 }];
    const time = { writing: { medianSeconds: 30 }, kanji: { medianSeconds: 8 }, word: { medianSeconds: 12 } };
    expect(forecastMinutes(days, time)![0].minutes).toBeCloseTo((6 * 10 + 2 * 30) / 60);
    // With only writing timed, cards use its median too.
    expect(forecastMinutes(days, { writing: { medianSeconds: 30 }, kanji: { medianSeconds: null }, word: { medianSeconds: null } })![0].minutes).toBeCloseTo(4);
    expect(forecastMinutes(days, { writing: { medianSeconds: null }, kanji: { medianSeconds: null }, word: { medianSeconds: null } })).toBeNull();
  });
});
