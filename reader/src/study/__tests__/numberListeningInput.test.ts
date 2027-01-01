import { describe, expect, it } from 'vitest';

import { answerFields, buildNumberRound } from '@/utils/numberListening';

import { cleanDigits, isAnswerComplete, listenKeyAction, rightAnswer, rightLabel } from '../grammar/numberListeningInput';

const state = { typing: false, checked: false, complete: true };

describe('number listening keys', () => {
  it('checks on Enter in a field and Space outside one, only when complete, then goes on', () => {
    const typing = { ...state, typing: true };
    expect(listenKeyAction('Enter', typing)).toBe('check');
    expect(listenKeyAction('Enter', { ...typing, complete: false })).toBeNull();
    expect(listenKeyAction('Enter', { ...typing, checked: true })).toBe('next');
    expect(listenKeyAction(' ', state)).toBe('check');
    expect(listenKeyAction(' ', { ...state, checked: true })).toBe('next');
    expect(listenKeyAction(' ', typing)).toBeNull();
    // Enter outside a field is left to the focused button.
    expect(listenKeyAction('Enter', state)).toBeNull();
  });

  it('plays again on P but not while typing; R and S do nothing', () => {
    expect(listenKeyAction('p', state)).toBe('again');
    expect(listenKeyAction('p', { ...state, typing: true })).toBeNull();
    expect(listenKeyAction('r', state)).toBeNull();
    expect(listenKeyAction('s', state)).toBeNull();
  });

  it('closes on Esc, even in a field', () => {
    expect(listenKeyAction('Escape', { ...state, typing: true })).toBe('close');
  });
});

describe('number listening answers', () => {
  it('keeps digits only, to the field length', () => {
    expect(cleanDigits('2a0,26x7', 4)).toBe('2026');
  });

  it('is complete when every field but an optional one is filled', () => {
    const time = buildNumberRound({ kind: 'time', size: 'medium', seed: 3 })[0];
    const fields = answerFields(time);
    expect(isAnswerComplete(fields, { half: 'am', hour: '4' })).toBe(true);
    expect(isAnswerComplete(fields, { hour: '4' })).toBe(false);
    expect(isAnswerComplete(fields, { half: 'pm' })).toBe(false);
  });

  it('gives the right value of every field of every kind', () => {
    for (const kind of ['numbers', 'prices', 'time', 'dates', 'counters', 'durations'] as const) {
      for (const item of buildNumberRound({ kind, size: 'medium', seed: 11 })) {
        for (const field of answerFields(item)) {
          expect(rightAnswer(item)[field.key]).toBeDefined();
          expect(rightLabel(item, field)).not.toBe('');
        }
      }
    }
  });
});
