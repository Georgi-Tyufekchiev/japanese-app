import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { breakDownText } from '@/services/db/breakdown';
import { getDatabase, setDatabase } from '@/services/db/connection';

import { engineDatabase } from '../../db/engine';
import { openTestConnection } from '../../db/__tests__/wasmSupport';
import { TRY_SENTENCES } from '../breakdownExamples';

describe('the sentences "Try one of these" offers on an empty Breakdown page', () => {
  beforeAll(async () => setDatabase(engineDatabase((await openTestConnection()).engine)));
  afterAll(() => setDatabase(null));

  it('are the corpus sentences, word for word', async () => {
    for (const s of TRY_SENTENCES) {
      const row = await getDatabase().getFirstAsync<{ japanese: string; english: string }>('SELECT japanese, english FROM sentences WHERE id = ?', s.id);
      expect(row, `sentence ${s.id}`).toEqual({ japanese: s.japanese, english: s.english });
    }
  });

  it('break down with no unknown piece', async () => {
    for (const s of TRY_SENTENCES) {
      const { pieces } = await breakDownText(s.japanese);
      expect(pieces.filter((p) => p.kind === 'unknown').map((p) => p.text), s.japanese).toEqual([]);
    }
  });
});
