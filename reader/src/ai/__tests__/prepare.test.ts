import { describe, expect, it } from 'vitest';

import type { SentenceBreakdown } from '@/services/db/breakdown';

import { contextAt } from '../context';
import { jobsToPrepare, linesToPrepare, prepareLines } from '../prepare';
import { AI_TRANSLATE_MESSAGE, type AiAnswer } from '../translate';

const line = (text: string, pieces = 1) => ({ text, pieces: Array.from({ length: pieces }, () => ({ kind: 'punctuation', text: '。' })) }) as unknown as SentenceBreakdown;

describe('linesToPrepare', () => {
  it('takes lines with words and no English, each text once', () => {
    const lines = [line('一'), line('二'), line('一'), null, line('三', 0), line('四')];
    const english = [null, 'two', null, null, null, undefined];
    expect(linesToPrepare(lines, english).map((l) => l.text)).toEqual(['一', '四']);
  });
});

describe('jobsToPrepare', () => {
  it('reads each line as its card does, a repeat once for each surrounding', () => {
    const lines = [line('一'), line('二'), line('一'), null];
    const jobs = jobsToPrepare(lines, [], { title: '題' });
    expect(jobs.map((j) => j.line.text)).toEqual(['一', '二', '一']);
    expect(jobs[2].context).toEqual(contextAt(['一', '二', '一', undefined], 2, '題'));
    expect(jobsToPrepare(lines, []).map((j) => j.context)).toEqual([null, null]);
  });
});

describe('prepareLines', () => {
  const ok: AiAnswer = { ok: true, translation: 'x', model: 'm' };
  const lines = [line('a'), line('b'), line('c')];

  it('asks for each line in turn and counts them', async () => {
    const asked: string[] = [];
    const result = await prepareLines(lines, async (m) => (asked.push(m.text), m.type === AI_TRANSLATE_MESSAGE ? ok : null), () => undefined, () => false);
    expect(asked).toEqual(['a', 'b', 'c']);
    expect(result).toEqual({ done: 3, total: 3, failed: 0, problem: null, stopped: false });
  });

  it('skips a line with no usable English but ends on a problem with Ollama', async () => {
    const answers: AiAnswer[] = [ok, { ok: false, problem: 'failed' }, { ok: false, problem: 'unreachable' }];
    const result = await prepareLines(lines, async () => answers.shift()!, () => undefined, () => false);
    expect(result).toEqual({ done: 1, total: 3, failed: 1, problem: 'unreachable', stopped: false });
  });

  it('stops when asked', async () => {
    let asks = 0;
    const result = await prepareLines(lines, async () => (asks += 1, ok), () => undefined, () => asks >= 1);
    expect(result).toMatchObject({ done: 1, stopped: true });
  });

  it('does not resume an old batch when a newer transcript starts', async () => {
    let activeRun = 1;
    const asked: string[] = [];
    const result = await prepareLines(
      lines,
      async (message) => {
        asked.push(message.text);
        activeRun = 2;
        return ok;
      },
      () => undefined,
      () => 1 !== activeRun,
    );
    expect(asked).toEqual(['a']);
    expect(result).toMatchObject({ done: 1, stopped: true });
  });

  it('recomputes remaining work from translations already kept', () => {
    expect(jobsToPrepare(lines, ['cached', null, undefined]).map(({ line: item }) => item.text)).toEqual(['b', 'c']);
  });

  it('ends as stopped when the background cancelled the call (a Stop pressed while a line was running)', async () => {
    const answers: AiAnswer[] = [ok, { ok: false, problem: 'cancelled' }, ok];
    const result = await prepareLines(lines, async () => answers.shift()!, () => undefined, () => false);
    expect(result).toEqual({ done: 1, total: 3, failed: 0, problem: null, stopped: true });
  });

  it('asks nothing when there is nothing to translate', async () => {
    let asks = 0;
    const result = await prepareLines([], async () => (asks += 1, ok), () => undefined, () => false);
    expect(asks).toBe(0);
    expect(result).toEqual({ done: 0, total: 0, failed: 0, problem: null, stopped: false });
  });
});
