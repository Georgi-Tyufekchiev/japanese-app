import type { NumberAnswer, NumberItem } from '@/utils/numberListening';

/**
 * Typing into the number-listening answer with the on-screen keypad (docs/number-listening.md 4.2): which digit field
 * has focus, when it is full, and where a digit or a delete goes. Pure: the screen holds the state and calls these.
 */

/** The part of a digit field the keypad needs. */
export interface PadField {
  key: string;
  maxDigits: number;
}

export interface PadState {
  values: NumberAnswer;
  /** The key of the focused digit field. */
  focus: string;
}

/**
 * The first digit that can no longer begin a two-digit value, per field: a month starting 2 to 9 is already one digit
 * long (13 is no month), a day starting 4 to 9, an hour starting 2 to 9 (the clock here is 1 to 12, so 2 stands alone;
 * 10 to 12 take two digits).
 */
const LONE_DIGIT_FROM: Record<string, number> = { month: 2, day: 4, hour: 2 };

/** Whether a field has all the digits it can take, so the next digit belongs to the next field. */
export function isFieldFull(field: PadField, value: string): boolean {
  if (value.length >= field.maxDigits) return true;
  const from = LONE_DIGIT_FROM[field.key];
  return from !== undefined && value.length === 1 && Number(value) >= from;
}

const indexOfField = (fields: readonly PadField[], key: string) => fields.findIndex((f) => f.key === key);

/** A digit goes into the focused field; a full field ignores it, and focus moves on once the field is full (never from the last). */
export function typeDigit(fields: readonly PadField[], state: PadState, digit: string): PadState {
  const at = indexOfField(fields, state.focus);
  if (at < 0 || !/^\d$/.test(digit)) return state;
  const field = fields[at];
  const current = state.values[field.key] ?? '';
  if (isFieldFull(field, current)) return state;
  const next = current + digit;
  const values = { ...state.values, [field.key]: next };
  const focus = isFieldFull(field, next) && at < fields.length - 1 ? fields[at + 1].key : state.focus;
  return { values, focus };
}

/** ⌫ removes the last digit of the focused field; on an empty field it goes back to the previous digit field and deletes there. */
export function deleteDigit(fields: readonly PadField[], state: PadState): PadState {
  const at = indexOfField(fields, state.focus);
  if (at < 0) return state;
  const current = state.values[fields[at].key] ?? '';
  if (current !== '') return { values: { ...state.values, [fields[at].key]: current.slice(0, -1) }, focus: state.focus };
  if (at === 0) return state;
  const previous = fields[at - 1].key;
  return { values: { ...state.values, [previous]: (state.values[previous] ?? '').slice(0, -1) }, focus: previous };
}

/** Tapping a field focuses it (an unknown key changes nothing). */
export function focusField(fields: readonly PadField[], state: PadState, key: string): PadState {
  return indexOfField(fields, key) < 0 ? state : { ...state, focus: key };
}

/** The right answer of each field as the learner would type or pick it (a blank optional minute is ''). */
export function expectedAnswer(item: NumberItem): NumberAnswer {
  const { expected } = item;
  switch (expected.type) {
    case 'number':
      return { value: `${expected.value}` };
    case 'time': {
      const minute = expected.minute === 'half' ? 30 : (expected.minute ?? 0);
      return { half: expected.half, hour: `${expected.hour}`, minute: minute === 0 ? '' : `${minute}` };
    }
    case 'date':
      return {
        year: `${expected.year}`,
        month: `${expected.month}`,
        day: `${expected.day}`,
        weekday: `${expected.weekday}`,
      };
    case 'counted':
      return { value: `${expected.value}`, symbol: expected.symbol };
  }
}
