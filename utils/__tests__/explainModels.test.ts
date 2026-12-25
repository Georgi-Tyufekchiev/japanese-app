import { EXPLAIN_SCHEMA } from '../explain';
import { buildCall, chargesNothing, checkCall, DEFAULT_EFFORTS, DEFAULT_MODELS, keyHeader, keyLooksWrong, maxOutput, modelFor, MODELS, problemOfError, problemOfStatus, readAnswer, usedUsd, worstCaseUsd } from '../explainModels';

const model = (id: string) => MODELS.find((m) => m.id === id)!;
const prompt = { system: 'S', user: 'U' };
// Built from parts, so a scan of the repo finds no key.
const claudeKey = 'sk-' + 'ant-' + 'x'.repeat(20);
const openaiKey = 'sk-' + 'y'.repeat(30);

describe('requests', () => {
  it('claude', () => {
    const call = buildCall(model('claude-opus-5-6'), prompt, 2250, 'medium', EXPLAIN_SCHEMA, 'explanations');
    expect(call.url).toBe('https://api.anthropic.com/v1/messages');
    expect(call.headers).toEqual({ 'anthropic-version': '2026-10-21', 'content-type': 'application/json' });
    expect(JSON.parse(call.body)).toEqual({
      model: 'claude-opus-5-6',
      max_tokens: 2250,
      system: 'S',
      messages: [{ role: 'user', content: 'U' }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: EXPLAIN_SCHEMA } },
    });
    expect(keyHeader('claude', claudeKey)).toEqual({ 'x-api-key': claudeKey });
  });

  it('openai', () => {
    const call = buildCall(model('gpt-6.2-sol'), prompt, 2250, 'low', EXPLAIN_SCHEMA, 'explanations');
    expect(call.url).toBe('https://api.openai.com/v1/responses');
    expect(call.headers).toEqual({ 'content-type': 'application/json' });
    expect(JSON.parse(call.body)).toEqual({
      model: 'gpt-6.2-sol',
      input: [
        { role: 'system', content: 'S' },
        { role: 'user', content: 'U' },
      ],
      reasoning: { effort: 'low' },
      text: { format: { type: 'json_schema', name: 'explanations', schema: EXPLAIN_SCHEMA, strict: true } },
      max_output_tokens: 2250,
      store: false,
    });
    expect(keyHeader('openai', openaiKey)).toEqual({ Authorization: `Bearer ${openaiKey}` });
  });

  it('checks a key on the free list', () => {
    expect(checkCall('claude')).toBe('https://api.anthropic.com/v1/models?limit=1');
    expect(checkCall('openai')).toBe('https://api.openai.com/v1/models');
  });
});

describe('who is asked', () => {
  const ask = (keys: object) => (['line', 'again', 'songs'] as const).map((use) => modelFor(DEFAULT_MODELS, use, keys)?.id ?? null);

  it('Sol, Opus and Luna, or the one service there is a key for', () => {
    expect(ask({ openai: true, claude: true })).toEqual(['gpt-6.2-sol', 'claude-opus-5-6', 'gpt-6-luna']);
    expect(ask({ openai: true })).toEqual(['gpt-6.2-sol', 'gpt-6.2-sol', 'gpt-6-luna']);
    expect(ask({ claude: true })).toEqual(['claude-opus-5-6', 'claude-opus-5-6', 'claude-haiku-5-5']);
    expect(ask({})).toEqual([null, null, null]);
    expect(DEFAULT_EFFORTS).toEqual({ line: 'low', again: 'medium', songs: 'medium' });
  });
});

describe('money', () => {
  it('caps the answer', () => {
    expect(maxOutput(1, 'low')).toBe(4200);
    expect(maxOutput(8, 'medium')).toBe(9800);
    expect(maxOutput(1000, 'medium')).toBe(12000);
    expect(maxOutput(1, 'high')).toBe(8400);
    expect(maxOutput(1000, 'high')).toBe(24000);
  });

  it('a refusal is free, a gateway that gave up waiting may not be', () => {
    expect([400, 401, 403, 404, 429, 500, 503, 529].filter((s) => !chargesNothing(s))).toEqual([]);
    expect([200, 408, 502, 504, 524].filter(chargesNothing)).toEqual([]);
  });

  it('knows an account without credit from a busy service', () => {
    expect(problemOfError('openai', 429, { error: { code: 'insufficient_quota', message: 'x' } })).toBe('quota');
    expect(problemOfError('openai', 429, { error: { code: 'rate_limit_exceeded' } })).toBe('busy');
    expect(problemOfError('claude', 400, { error: { type: 'invalid_request_error', message: 'Your credit balance is too low' } })).toBe('quota');
    expect(problemOfError('claude', 400, { error: { message: 'other' } })).toBe('bad');
    for (const body of [null, 'text', {}, { error: null }, { error: 'x' }]) expect(problemOfError('openai', 429, body)).toBe('busy');
  });

  it('counts bytes, not letters, and counts high', () => {
    const opus = model('claude-opus-5-6');
    // 3 bytes of UTF-8 for one kana, plus 1000
    expect(worstCaseUsd(opus, 'あ', 2000)).toBeCloseTo((1003 * 1.25 * 4 + 2000 * 1.1 * 20) / 1e6, 12);
    expect(usedUsd(opus, { input: 1000, output: 500 })).toBeCloseTo((1250 * 4 + 550 * 20) / 1e6, 12);
  });
});

describe('answers', () => {
  it('claude', () => {
    const json = (stop_reason: string) => ({
      content: [{ type: 'thinking', thinking: 'hm' }, { type: 'text', text: '{"lines":[]}' }],
      stop_reason,
      usage: { input_tokens: 10, cache_creation_input_tokens: 2, cache_read_input_tokens: 3, output_tokens: 7 },
    });
    expect(readAnswer('claude', json('end_turn'))).toEqual({ text: '{"lines":[]}', usage: { input: 15, output: 7 }, problem: null });
    expect(readAnswer('claude', json('max_tokens'))).toMatchObject({ text: null, problem: 'cut' });
    expect(readAnswer('claude', json('refusal'))).toMatchObject({ text: null, problem: 'refused' });
    expect(readAnswer('claude', json('tool_use'))).toMatchObject({ problem: 'bad' });
    expect(readAnswer('claude', { content: [{ type: 'text', text: 'x' }], stop_reason: 'end_turn' })).toEqual({ text: 'x', usage: null, problem: null });
  });

  it('openai', () => {
    const json = (status: string, content: unknown) => ({ status, output: [{ type: 'reasoning' }, { type: 'message', content }], usage: { input_tokens: 12, output_tokens: 8 } });
    const text = [{ type: 'output_text', text: '{}' }];
    expect(readAnswer('openai', json('completed', text))).toEqual({ text: '{}', usage: { input: 12, output: 8 }, problem: null });
    expect(readAnswer('openai', json('incomplete', text))).toMatchObject({ text: null, problem: 'cut' });
    expect(readAnswer('openai', json('completed', [{ type: 'refusal', refusal: 'no' }]))).toMatchObject({ problem: 'refused' });
    expect(readAnswer('openai', json('failed', text))).toMatchObject({ problem: 'bad' });
    expect(readAnswer('openai', { status: 'completed', output: [] })).toEqual({ text: null, usage: null, problem: 'bad' });
  });

  it('garbage', () => {
    for (const provider of ['claude', 'openai'] as const) {
      for (const json of [null, 'x', 4, [], { content: 'x', output: 1, candidates: 'y' }, { content: [null], output: [null], candidates: [null] }]) {
        expect(readAnswer(provider, json)).toMatchObject({ text: null, usage: null, problem: 'bad' });
      }
    }
  });

  it('names a status', () => {
    expect([401, 403, 402, 429, 408, 500, 529, 400, 404].map((s) => problemOfStatus('claude', s))).toEqual(['key', 'key', 'quota', 'busy', 'server', 'server', 'server', 'bad', 'bad']);
  });
});

describe('a key as typed', () => {
  it('is refused when it is another service’s, an admin key or no key', () => {
    expect(keyLooksWrong('claude', `  ${claudeKey}  `)).toBeNull();
    expect(keyLooksWrong('openai', openaiKey)).toBeNull();
    expect(keyLooksWrong('claude', openaiKey)).toBe('other');
    expect(keyLooksWrong('openai', claudeKey)).toBe('other');
    expect(keyLooksWrong('claude', 'sk-' + 'ant-admin' + 'x'.repeat(20))).toBe('admin');
    expect(keyLooksWrong('openai', 'sk-' + 'admin-' + 'x'.repeat(20))).toBe('admin');
    expect(keyLooksWrong('openai', 'short')).toBe('shape');
    expect(keyLooksWrong('openai', 'z'.repeat(301))).toBe('shape');
    expect(keyLooksWrong('openai', `${'z'.repeat(15)} ${'z'.repeat(15)}`)).toBe('shape');
    expect(keyLooksWrong('openai', 'ｚ'.repeat(30))).toBe('shape');
  });
});
