import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { setDatabase } from '@/services/db/connection';

import { engineDatabase } from '../../db/engine';
import { openTestConnection } from '../../db/__tests__/wasmSupport';
import { find } from '../CommandPalette';

// Ctrl+K over the reader's own database (SQLite WebAssembly and the real dictionary).
describe('Ctrl+K', () => {
  beforeAll(async () => setDatabase(engineDatabase((await openTestConnection()).engine)));
  afterAll(() => setDatabase(null));

  it('finds kanji and words, with "break down" last for a short word', async () => {
    const results = await find('食べる');
    expect(results.some((r) => r.kind === 'kanji' && r.literal === '食')).toBe(true);
    expect(results.some((r) => r.kind === 'word' && r.word === '食べる')).toBe(true);
    expect(results[results.length - 1]).toEqual({ kind: 'breakdown', text: '食べる' });
    // Words before kanji for a word; the kanji first for a single kanji.
    expect(results.findIndex((r) => r.kind === 'word')).toBeLessThan(results.findIndex((r) => r.kind === 'kanji'));
    expect((await find('食'))[0]).toMatchObject({ kind: 'kanji', literal: '食' });
  });

  it('puts "break down" first for a pasted sentence, and finds sections by name', async () => {
    expect((await find('もう食べられなかったって'))[0]).toEqual({ kind: 'breakdown', text: 'もう食べられなかったって' });
    expect(await find('pra')).toContainEqual({ kind: 'section', id: 'practice', label: 'Practice' });
    // Review became Practice: its old name still finds it. Mined is a place of its own.
    expect(await find('rev')).toContainEqual({ kind: 'section', id: 'practice', label: 'Practice' });
    expect(await find('min')).toContainEqual({ kind: 'section', id: 'mined', label: 'Mined lines' });
    expect((await find('water')).some((r) => r.kind === 'kanji' && r.literal === '水')).toBe(true);
  });

  it('finds grammar patterns by their Japanese or their English', async () => {
    const titles = (rs: Awaited<ReturnType<typeof find>>) => rs.flatMap((r) => (r.kind === 'grammar' ? [r.title] : []));
    expect(titles(await find('てもいい'))).toEqual(['〜てもいい — may', '〜なくてもいい — don’t have to']);
    expect(titles(await find('は'))).toEqual(['は — topic']);
    expect(titles(await find('must'))).toContain('〜なければならない — must');
    expect(titles(await find('もらう'))).toContain('あげる / くれる / もらう');
    // A single letter or an unrelated word finds none.
    expect(titles(await find('m'))).toEqual([]);
    expect(titles(await find('食べる'))).toEqual([]);
  });
});
