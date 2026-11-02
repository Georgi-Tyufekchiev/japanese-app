import { describe, expect, it } from 'vitest';

import { romajiOf } from '../romaji';

const line = (text: string, romaji?: string) => ({ startMs: 0, endMs: 1000, text, romaji });

describe('romajiOf', () => {
  it('keeps the romaji of a Japanese line', () => {
    expect(romajiOf(line('最後', 'saigo'))).toBe('saigo');
  });

  it('drops romaji that only repeats an English line', () => {
    expect(romajiOf(line('How do I look?', 'How do I look?'))).toBeNull();
    expect(romajiOf(line('Baby baby tell me?', 'baby baby tell me'))).toBeNull();
  });

  it('has none when the line has none', () => {
    expect(romajiOf(line('最後'))).toBeNull();
  });
});
