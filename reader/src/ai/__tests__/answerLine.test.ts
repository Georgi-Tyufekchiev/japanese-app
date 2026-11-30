import { describe, expect, it } from 'vitest';

import { answerIsForLine } from '../useAiTranslation';

describe('a late answer from the model', () => {
  it('lands only on the line it was asked for', () => {
    expect(answerIsForLine('猫が好き', '猫が好き')).toBe(true);
    expect(answerIsForLine('犬が好き', '猫が好き')).toBe(false);
    expect(answerIsForLine(null, '猫が好き')).toBe(false);
  });
});
