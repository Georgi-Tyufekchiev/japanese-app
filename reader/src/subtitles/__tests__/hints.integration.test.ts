import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { breakDownTexts } from '@/services/db/breakdown';
import { setDatabase } from '@/services/db/connection';

import { engineDatabase } from '../../db/engine';
import { openTestConnection } from '../../db/__tests__/wasmSupport';
import { cleanCues } from '../clean';
import { applyReadingHints } from '../hints';

describe('subtitle readings in the real breakdown', () => {
  beforeAll(async () => setDatabase(engineDatabase((await openTestConnection()).engine)));
  afterAll(() => setDatabase(null));

  const read = async (text: string) => {
    const [cue] = cleanCues([{ startMs: 0, endMs: 1000, text }]);
    const [line] = await breakDownTexts([cue.text]);
    return applyReadingHints(line, cue.ruby).pieces.filter((p) => p.kind !== 'punctuation');
  };

  it('a name given its reading is one piece, read as the file says', async () => {
    const pieces = await read('鬼塚(おにづか)さんが来た。');
    expect(pieces[0]).toMatchObject({ kind: 'unknown', text: '鬼塚', furigana: [{ text: '鬼塚', reading: 'おにづか' }] });
    expect(pieces[1]).toMatchObject({ kind: 'word', text: 'さん' });
  });

  it('a word given its reading keeps the word, with that reading', async () => {
    const pieces = await read('明日(あした)行く。');
    expect(pieces[0]).toMatchObject({ kind: 'word', text: '明日', furigana: [{ text: '明日', reading: 'あした' }] });
    expect(pieces[0].kind === 'word' && pieces[0].match.word.reading).toBe('あした');
  });
});
