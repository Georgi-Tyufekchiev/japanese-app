import { type AnswerField, type NumberAnswer, type NumberItem } from '@/utils/numberListening';

/** True while the learner is typing in a field: the letter keys (R, S) then belong to the field. */
export const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));

/** Every non-optional digit field has digits and every choice group has a pick: Enter may check. */
export function isAnswerComplete(fields: readonly AnswerField[], answer: NumberAnswer): boolean {
  return fields.every((field) => (field.type === 'digits' && field.optional) || (answer[field.key] ?? '') !== '');
}

/** What was typed, kept to digits and cut to the field's length. */
export const cleanDigits = (typed: string, maxDigits: number): string => typed.replace(/\D/g, '').slice(0, maxDigits);

/** The right answer of each field, to show beside a wrong one (a choice's key; a minute 半 is 30 and none is 0). */
export function rightAnswer(item: NumberItem): NumberAnswer {
  const { expected } = item;
  switch (expected.type) {
    case 'number':
      return { value: `${expected.value}` };
    case 'time':
      return {
        half: expected.half,
        hour: `${expected.hour}`,
        minute: `${expected.minute === 'half' ? 30 : (expected.minute ?? 0)}`,
      };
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

/** The right answer of a field as text: digits as they are, a choice by its label. */
export function rightLabel(item: NumberItem, field: AnswerField): string {
  const right = rightAnswer(item)[field.key] ?? '';
  return field.type === 'choice' ? (field.options.find((o) => o.key === right)?.label ?? right) : right;
}

export type ListenKeyAction = 'check' | 'next' | 'again' | 'slower' | 'close' | null;

/**
 * What a key does in an item: Esc closes, Enter checks and then goes on, R plays again and S plays slower (never while
 * typing in a field: there only Enter, Tab and Esc act).
 */
export function listenKeyAction(
  key: string,
  { typing, checked, complete }: { typing: boolean; checked: boolean; complete: boolean },
): ListenKeyAction {
  const k = key.toLowerCase();
  if (k === 'escape') return 'close';
  if (k === 'enter') return checked ? 'next' : complete ? 'check' : null;
  if (typing) return null;
  if (k === 'r') return 'again';
  if (k === 's') return 'slower';
  return null;
}
