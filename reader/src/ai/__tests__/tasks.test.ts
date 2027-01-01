import { describe, expect, it } from 'vitest';

import { AI_EXAMPLE_MESSAGE, AI_READS_MESSAGE, checkExample, examplePrompt, readExample, readExampleRequest, readReading, readReadsRequest, readsPrompt, type CheckPiece } from '../tasks';

const say = (value: unknown) => ({ message: { content: JSON.stringify(value) } });
const word = (id: number, known: CheckPiece['known'] = 'known'): CheckPiece => ({ kind: 'word', wordId: id, known });

describe('readExample', () => {
  it('takes a short Japanese sentence with its English', () => {
    expect(readExample(say({ japanese: '台風が 来ます。', english: 'A typhoon is coming.' }))).toEqual({ japanese: '台風が来ます。', english: 'A typhoon is coming.' });
  });
  it('refuses anything else', () => {
    expect(readExample(say({ japanese: 'A typhoon is coming.', english: 'x' }))).toBeNull();
    expect(readExample(say({ japanese: '台風が来ます。', english: '台風が来る' }))).toBeNull();
    expect(readExample(say({ japanese: 'あ'.repeat(41), english: 'x' }))).toBeNull();
    expect(readExample({ message: { content: 'not json' } })).toBeNull();
  });
});

describe('checkExample', () => {
  const kept = 1234500;
  it('accepts a covered sentence with the word and at most one other new word', () => {
    expect(checkExample([word(kept), word(1, 'known'), word(2, 'new'), { kind: 'grammar' }, { kind: 'punctuation' }], kept)).toEqual({ ok: true });
  });
  it('counts the same word under another spelling as the word', () => {
    expect(checkExample([word(1234501)], kept)).toEqual({ ok: true });
  });
  it('refuses unknown parts, a missing word and several new words', () => {
    expect(checkExample([word(kept), { kind: 'unknown' }], kept)).toMatchObject({ ok: false });
    // A sound or a name is no gap in the breakdown (docs/breakdown.md 7.6.3).
    expect(checkExample([{ kind: 'unknown', sound: true }, word(kept), { kind: 'unknown', name: true }], kept)).toEqual({ ok: true });
    expect(checkExample([word(7)], kept)).toMatchObject({ ok: false, reason: 'the word is not in it' });
    expect(checkExample([word(kept), word(2, 'new'), word(3, 'new')], kept)).toMatchObject({ ok: false });
  });
});

describe('readReading', () => {
  it('takes a plain reading, even an odd one: that is the point', () => {
    expect(readReading(say({ reads_as: 'Yesterday, I watch a movie.' }))).toBe('Yesterday, I watch a movie.');
  });
  it('keeps readings that only sound like commentary', () => {
    for (const reading of ['I was wrong.', 'It should have rained.', 'I’ll go instead of him.', 'That was my mistake.']) {
      expect(readReading(say({ reads_as: reading }))).toBe(reading);
    }
  });
  it('drops commentary, Japanese and empty answers', () => {
    expect(readReading(say({ reads_as: "I met a friend (using the particle 'to' instead of 'wo')." }))).toBeNull();
    expect(readReading(say({ reads_as: 'This is wrong: it should be past tense.' }))).toBeNull();
    expect(readReading(say({ reads_as: '友達を会いました' }))).toBeNull();
    expect(readReading(say({ reads_as: '' }))).toBeNull();
  });
});

describe('requests', () => {
  it('are checked field by field', () => {
    const ok = { type: AI_EXAMPLE_MESSAGE, word: '台風', reading: 'たいふう', meaning: 'typhoon', attempt: 1, avoid: ['台風が来る。'] };
    expect(readExampleRequest(ok)).toEqual(ok);
    expect(readExampleRequest({ ...ok, attempt: 3 })).toBeNull();
    expect(readExampleRequest({ ...ok, avoid: ['a', 'b', 'c', 'd'] })).toBeNull();
    expect(readExampleRequest({ ...ok, word: '' })).toBeNull();
    expect(readReadsRequest({ type: AI_READS_MESSAGE, text: '食べるました。' })).toEqual({ type: AI_READS_MESSAGE, text: '食べるました。' });
    expect(readReadsRequest({ type: AI_READS_MESSAGE, text: 'x'.repeat(201) })).toBeNull();
  });
  it('carry the words the code read, when the page sends them', () => {
    const request = { type: AI_READS_MESSAGE, text: '雨だ。', words: '1. 雨: 雨 (あめ); senses: [0] rain' } as const;
    expect(readReadsRequest(request)).toEqual(request);
    expect(readsPrompt(request)).toContain('雨 (あめ)');
    expect(readsPrompt({ text: '雨だ。' })).toBe('雨だ。');
  });
  it('lists the sentences already refused in the prompt', () => {
    expect(examplePrompt({ word: '台風', reading: 'たいふう', meaning: 'typhoon', avoid: ['台風が来る。'] })).toContain('Do not write any of these: 台風が来る。');
  });
});
