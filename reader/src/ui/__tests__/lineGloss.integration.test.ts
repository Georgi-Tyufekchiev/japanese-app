import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: { storage: { local: { get: async () => ({}), set: async () => undefined } } } }));

import { breakDownText } from '@/services/db/breakdown';
import { setDatabase } from '@/services/db/connection';

import { openTestConnection } from '../../db/__tests__/wasmSupport';
import { engineDatabase } from '../../db/engine';
import { glossIn } from '../lineGloss';

describe('the English under a word of a line', () => {
  beforeAll(async () => setDatabase(engineDatabase((await openTestConnection()).engine)));
  afterAll(() => setDatabase(null));

  it.each([
    // one word, one phrase: what the card says of it
    ['一緒に行かない？', '行かない', 'won’t you go?'],
    // in the second sentence too, whose card counts from its own start
    ['ごめん。もう少し待って。', '待って', 'wait'],
    ['早く寝る。', '早く', 'early'],
    ['早く片付けて。', '早く', 'early / quickly'],
    // a word with something on it keeps its own: the particle says the rest
    ['窓を開ける。', '窓', 'window'],
    ['もう子供じゃない。', '子供', 'child'],
  ])('%s: %s is "%s"', async (text, word, english) => {
    const line = await breakDownText(text);
    const index = line.pieces.findIndex((p) => p.text === word);
    expect(index).toBeGreaterThanOrEqual(0);
    expect(glossIn(line, index)).toBe(english);
  });
});
