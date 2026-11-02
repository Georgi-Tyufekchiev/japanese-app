import { describe, expect, it } from 'vitest';

import { findExample } from '../example';
import type { CheckPiece, Example, ExampleRequest } from '../tasks';

const word = { id: 1234500, word: '台風', reading: 'たいふう', meaning: 'typhoon' };
const ex = (japanese: string): Example => ({ japanese, english: 'x' });
const good: CheckPiece[] = [{ kind: 'word', wordId: 1234500, known: 'known' }];
const bad: CheckPiece[] = [{ kind: 'unknown' }];

describe('findExample', () => {
  it('takes the first sentence the code accepts', async () => {
    const asked: ExampleRequest[] = [];
    const result = await findExample(word, async (r) => (asked.push(r), { ok: true, value: ex('台風が来ます。') }), async () => ({ pieces: good, detail: 'd' }));
    expect(result).toMatchObject({ ok: true, tries: 1, detail: 'd' });
    expect(asked).toHaveLength(1);
  });

  it('names each refused sentence on the next try, and stops after three', async () => {
    const asked: ExampleRequest[] = [];
    let n = 0;
    const result = await findExample(word, async (r) => (asked.push(r), { ok: true, value: ex(`文${(n += 1)}`) }), async () => ({ pieces: bad, detail: null }));
    expect(result).toEqual({ ok: false, problem: 'none-passed' });
    expect(asked.map((r) => [r.attempt, r.avoid])).toEqual([[0, []], [1, ['文1']], [2, ['文1', '文2']]]);
  });

  it('can pass on a later try', async () => {
    let n = 0;
    const result = await findExample(word, async () => ({ ok: true, value: ex(`文${(n += 1)}`) }), async (japanese) => ({ pieces: japanese === '文2' ? good : bad, detail: japanese }));
    expect(result).toMatchObject({ ok: true, tries: 2, detail: '文2' });
  });

  it('skips a try with no usable answer but ends on a problem with Ollama', async () => {
    const failing = await findExample(word, async () => ({ ok: false, problem: 'failed' }), async () => ({ pieces: good, detail: null }));
    expect(failing).toEqual({ ok: false, problem: 'none-passed' });
    const off = await findExample(word, async () => ({ ok: false, problem: 'unreachable' }), async () => ({ pieces: good, detail: null }));
    expect(off).toEqual({ ok: false, problem: 'unreachable' });
  });
});
