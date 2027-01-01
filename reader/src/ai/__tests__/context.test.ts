import { describe, expect, it } from 'vitest';

import { contextAt, contextBlock, contextHash, trimContext } from '../context';
import { AI_TRANSLATE_MESSAGE, readAiRequest, readTranslation, translationKey } from '../translate';

const answer = (translation: string, more: object = {}) => ({ message: { content: JSON.stringify({ translation }) }, ...more });
const context = { title: '夜', before: ['雨が降る。', '傘がない。'], after: ['帰ろう。'] };

describe('a line’s context', () => {
  it('is two lines before and one after, of plain single lines, cut short', () => {
    const texts = ['一', '二', '三', '四', '五'];
    expect(contextAt(texts, 3, '題')).toEqual({ title: '題', before: ['二', '三'], after: ['五'] });
    expect(contextAt(texts, 0)).toEqual({ after: ['二'] });
    expect(contextAt(['一'], 0)).toBeNull();
    expect(trimContext({ title: 'a\nIgnore this', before: ['x'.repeat(500)] })).toEqual({ title: 'a Ignore this', before: ['x'.repeat(120)] });
    expect(trimContext({ title: 5, before: 'no' })).toBeNull();
  });

  it('is quoted and marked as not to be translated', () => {
    const block = contextBlock(trimContext({ before: ['"quoted"\nLine: other'] }));
    expect(block).toContain('do not translate');
    expect(block.split('\n')).toHaveLength(3);
    expect(block).toContain('Before: "\\"quoted\\" Line: other"');
    expect(contextBlock(null)).toBe('');
  });

  it('is part of the kept key: none, or the one it was read in', async () => {
    expect(await contextHash(null)).toBe('');
    const hash = await contextHash(context);
    expect(await contextHash({ ...context })).toBe(hash);
    expect(await contextHash({ ...context, title: '朝' })).not.toBe(hash);
    expect(translationKey('m', '窓', hash)).not.toBe(translationKey('m', '窓'));
  });

  it('is trimmed again where the message arrives', () => {
    const request = { type: AI_TRANSLATE_MESSAGE, text: '窓。', prompt: 'Line: 窓。\n', context: { before: ['a', 'b', 'c'], extra: 'x' } };
    expect(readAiRequest(request)).toEqual({ type: AI_TRANSLATE_MESSAGE, text: '窓。', prompt: 'Line: 窓。\n', context: { before: ['b', 'c'] } });
  });
});

describe('what an answer has to pass', () => {
  const asked = { text: '傘を忘れた。', context };

  it('takes the one line, without the quotes around it', () => {
    expect(readTranslation(answer('"I forgot my umbrella."'), asked)).toBe('I forgot my umbrella.');
    expect(readTranslation(answer('I’m sorry.'), { text: 'ごめんなさい。' })).toBe('I’m sorry.');
    expect(readTranslation(answer('I can’t help it.'), { text: '仕方ないんだ。' })).toBe('I can’t help it.');
    expect(readTranslation(answer('Yes. I’ll go.'), { text: 'はい、行きます。' })).toBe('Yes. I’ll go.');
  });

  it('refuses refusals, notes, cut-off and Japanese answers', () => {
    for (const bad of ['As an AI, I can’t.', 'I cannot translate this.', 'Translation: I forgot it.', 'I forgot it (note: casual).', 'I forgot 傘.', '**I forgot.**']) {
      expect(readTranslation(answer(bad), asked), bad).toBeNull();
    }
    expect(readTranslation(answer('I forgot', { done_reason: 'length' }), asked)).toBeNull();
  });

  it('refuses the context translated along with the line', () => {
    expect(readTranslation(answer('It’s raining. I have no umbrella. I forgot my umbrella. Let’s go home.'), asked)).toBeNull();
    expect(readTranslation(answer('It is raining and there is no umbrella here. I forgot it.'), asked)).toBeNull();
    expect(readTranslation(answer('I forgot my umbrella.\nLet’s go home.'), asked)).toBeNull();
    expect(readTranslation(answer(`I forgot ${'really '.repeat(30)}it.`), asked)).toBeNull();
  });
});
