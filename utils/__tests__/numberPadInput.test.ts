import { answerFields, buildNumberRound, checkNumberAnswer, type DigitField } from '../numberListening';
import { deleteDigit, expectedAnswer, focusField, isFieldFull, typeDigit, type PadState } from '../numberPadInput';

const date: DigitField[] = [
  { type: 'digits', key: 'year', maxDigits: 4 },
  { type: 'digits', key: 'month', maxDigits: 2 },
  { type: 'digits', key: 'day', maxDigits: 2 },
];
const time: DigitField[] = [
  { type: 'digits', key: 'hour', maxDigits: 2 },
  { type: 'digits', key: 'minute', maxDigits: 2 },
];

const type = (fields: DigitField[], digits: string, from: PadState): PadState =>
  [...digits].reduce((state, d) => typeDigit(fields, state, d), from);
const start = (focus: string): PadState => ({ values: {}, focus });

describe('typing', () => {
  it('moves from the year at 4 digits', () => {
    const state = type(date, '2026', start('year'));
    expect(state).toEqual({ values: { year: '2026' }, focus: 'month' });
  });

  it('keeps the year until it is full', () => {
    expect(type(date, '202', start('year')).focus).toBe('year');
  });

  it('ignores a digit typed into a full field', () => {
    const state = type(date, '1', { values: { year: '2026' }, focus: 'year' });
    expect(state.values.year).toBe('2026');
  });

  it('moves on from a month at 2 digits, or at a first digit that cannot start two', () => {
    expect(type(date, '12', start('month'))).toEqual({ values: { month: '12' }, focus: 'day' });
    expect(type(date, '1', start('month')).focus).toBe('month');
    expect(type(date, '2', start('month')).focus).toBe('day');
    expect(type(date, '9', start('month')).focus).toBe('day');
    expect(type(date, '0', start('month')).focus).toBe('month');
  });

  it('moves on from a day at 2 digits, or from 4 and up', () => {
    expect(type([...date, { type: 'digits', key: 'x', maxDigits: 2 }], '3', start('day')).focus).toBe('day');
    expect(type([...date, { type: 'digits', key: 'x', maxDigits: 2 }], '4', start('day')).focus).toBe('x');
    expect(type([...date, { type: 'digits', key: 'x', maxDigits: 2 }], '31', start('day')).focus).toBe('x');
  });

  it('moves on from an hour at 2, or from 2 and up', () => {
    expect(type(time, '1', start('hour')).focus).toBe('hour');
    expect(type(time, '11', start('hour')).focus).toBe('minute');
    expect(type(time, '4', start('hour')).focus).toBe('minute');
  });

  it('never moves from the last field, and stops at its limit', () => {
    const state = type(time, '5', start('minute'));
    expect(state.focus).toBe('minute');
    expect(type(time, '555', start('minute')).values.minute).toBe('55');
    expect(type(date, '4', start('day')).focus).toBe('day');
  });

  it('uses only maxDigits for a field with no natural limit', () => {
    const value: DigitField[] = [{ type: 'digits', key: 'value', maxDigits: 3 }];
    expect(isFieldFull(value[0], '9')).toBe(false);
    expect(type(value, '1234', start('value')).values.value).toBe('123');
    expect(isFieldFull({ key: 'minute', maxDigits: 2 }, '9')).toBe(false);
  });

  it('rejects anything but a digit', () => {
    expect(typeDigit(date, start('year'), 'x')).toEqual(start('year'));
  });
});

describe('delete and focus', () => {
  it('removes the last digit of the focused field', () => {
    const state = deleteDigit(date, { values: { year: '2026' }, focus: 'year' });
    expect(state.values.year).toBe('202');
  });

  it('on an empty field goes back and deletes there', () => {
    const state = deleteDigit(date, { values: { year: '2026', month: '' }, focus: 'month' });
    expect(state).toEqual({ values: { year: '202', month: '' }, focus: 'year' });
  });

  it('does nothing on an empty first field', () => {
    const state = start('year');
    expect(deleteDigit(date, state)).toEqual(state);
  });

  it('a tap focuses a field; an unknown key changes nothing', () => {
    expect(focusField(date, start('year'), 'day').focus).toBe('day');
    expect(focusField(date, start('year'), 'nope').focus).toBe('year');
  });
});

describe('expectedAnswer', () => {
  it('is accepted by checkNumberAnswer for every kind', () => {
    for (const item of buildNumberRound({ kind: 'mix', size: 'medium', seed: 7, count: 40 })) {
      const digitKeys = answerFields(item).flatMap((f) => (f.type === 'digits' ? [f.key] : []));
      const answer = expectedAnswer(item);
      expect(digitKeys.every((k) => k in answer)).toBe(true);
      expect(checkNumberAnswer(item, answer).correct).toBe(true);
    }
  });
});
