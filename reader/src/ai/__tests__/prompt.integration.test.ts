import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { SentenceBreakdown } from '@/services/db/breakdown';
import { setDatabase } from '@/services/db/connection';

import { runApi } from '../../db/api';
import { engineDatabase } from '../../db/engine';
import { checkApiRequest } from '../../db/protocol';
import { openTestConnection } from '../../db/__tests__/wasmSupport';
import { EXAMPLE_PROMPT, translationPrompt } from '../translate';

describe('the AI’s prompt, on the real dictionary', () => {
  beforeAll(async () => setDatabase(engineDatabase((await openTestConnection()).engine)));
  afterAll(() => setDatabase(null));

  // The worked example is the prompt spike S6 measured (docs/spikes/s6/run.js in commit 308d95f); a change to the card or the breakdown
  // that changes it shows here, and then EXAMPLE_PROMPT and PROMPT_VERSION move together.
  it('builds the worked example exactly as the spike did', async () => {
    const [line] = (await runApi(checkApiRequest({ id: 1, kind: 'api', call: 'breakdown', lines: ['俺はもう誰にも負けない。'] }))) as SentenceBreakdown[];
    expect(translationPrompt(line)).toBe(EXAMPLE_PROMPT);
  });
});
