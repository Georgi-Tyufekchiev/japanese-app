import { describe, expect, it } from 'vitest';

import { answerFields, buildNumberRound } from '@/utils/numberListening';

import { cleanDigits, isAnswerComplete, listenKeyAction, rightAnswer, rightLabel } from '../grammar/numberListeningInput';

const state = { typing: false, checked: false, complete: true };

describe('number listening keys', () => {
  it('checks on Enter only when the answer is complete, then goes on', () => {
    expect(listenKeyAction('Enter', state)).toBe('check');
    expect(listenKeyAction('Enter', { ...state, complete: false })).toBeNull();
    expect(listenKeyAction('Enter', { ...state, checked: true })).toBe('next');
    expect(listenKeyAction('Enter', { ...state, typing: true })).toBe('check');
  });

  it('plays again on R and slower on S, but not while typing', () => {
    expect(listenKeyAction('r', state)).toBe('again');
    expect(listenKeyAction('S', state)).toBe('slower');
    expect(listenKeyAction('r', { ...state, typing: true })).toBeNull();
    expect(listenKeyAction('s', { ...state, typing: true })).toBeNull();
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
