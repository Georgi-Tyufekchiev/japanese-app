import { EXPLAIN_SCHEMA, type ProviderId } from './explain';

/**
 * The three services an explanation can come from: their models and prices, the request each one takes and how its answer
 * reads. Pure; the request itself, and the key, are services/explain/.
 */

export interface AiModel {
  id: string;
  provider: ProviderId;
  name: string;
  strong: boolean;
  inPerM: number;
  outPerM: number;
  freePerDay: number | null;
}

/** Prices checked 25 Dec 2026, USD per million tokens. */
export const MODELS: readonly AiModel[] = [
  { id: 'gemini-4-hydrogen', provider: 'gemini', name: 'Gemini Hydrogen', strong: true, inPerM: 1.5, outPerM: 7.5, freePerDay: 20 },
  { id: 'gemini-3.5-flash-lite', provider: 'gemini', name: 'Gemini Flash-Lite', strong: false, inPerM: 0.3, outPerM: 2.5, freePerDay: 50 },
  { id: 'claude-opus-5-6', provider: 'claude', name: 'Claude Opus', strong: true, inPerM: 4, outPerM: 20, freePerDay: null },
  { id: 'claude-haiku-5-5', provider: 'claude', name: 'Claude Haiku', strong: false, inPerM: 0.1, outPerM: 0.5, freePerDay: null },
  { id: 'gpt-6.2-sol', provider: 'openai', name: 'GPT Sol', strong: true, inPerM: 2, outPerM: 10, freePerDay: null },
  { id: 'gpt-6-luna', provider: 'openai', name: 'GPT Luna', strong: false, inPerM: 0.1, outPerM: 0.5, freePerDay: null },
];

/** Room for six points a line and the thinking: an answer cut short is paid for and lost. */
export const maxOutput = (lines: number): number => Math.min(3400 + 600 * lines, 12000);

/** Cache writes cost more than plain input, regional endpoints more than the list price: counted high on purpose. */
const INPUT_FACTOR = 1.25;
const OUTPUT_FACTOR = 1.1;

export const usedUsd = (model: AiModel, usage: { input: number; output: number }): number =>
  (usage.input * INPUT_FACTOR * model.inPerM + usage.output * OUTPUT_FACTOR * model.outPerM) / 1_000_000;

function utf8Length(text: string): number {
  let bytes = 0;
  for (const c of text) {
    const code = c.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return bytes;
}

/** A token is at least one byte, so this many input tokens cannot be passed; 1000 for what the service adds itself. */
export const worstCaseUsd = (model: AiModel, body: string, maxOut: number): number =>
  usedUsd(model, { input: utf8Length(body) + 1000, output: maxOut });

const HOSTS: Record<ProviderId, string> = {
  claude: 'https://api.anthropic.com',
  openai: 'https://api.openai.com',
  gemini: 'https://generativelanguage.googleapis.com',
};

export const hostUrl = (provider: ProviderId): string => `${HOSTS[provider]}/`;

/** The headers every request to the service needs, the key aside. */
export const versionHeaders = (provider: ProviderId): Record<string, string> => (provider === 'claude' ? { 'anthropic-version': '2026-10-21' } : {});

/** A request, `headers` without the key. */
export interface HttpCall {
  url: string;
  headers: Record<string, string>;
  body: string;
}

export function buildCall(model: AiModel, prompt: { system: string; user: string }, maxOut: number): HttpCall {
  const headers = { ...versionHeaders(model.provider), 'content-type': 'application/json' };
  const host = HOSTS[model.provider];
  if (model.provider === 'claude') {
    // No `fallbacks`: another model has another price, so the limit could not hold.
    return {
      url: `${host}/v1/messages`,
      headers,
      body: JSON.stringify({
        model: model.id,
        max_tokens: maxOut,
        system: prompt.system,
        messages: [{ role: 'user', content: prompt.user }],
        output_config: { effort: 'medium', format: { type: 'json_schema', schema: EXPLAIN_SCHEMA } },
      }),
    };
  }
  if (model.provider === 'openai') {
    return {
      url: `${host}/v1/responses`,
      headers,
      body: JSON.stringify({
        model: model.id,
        input: [
          { role: 'system', content: prompt.system },
          { role: 'user', content: prompt.user },
        ],
        reasoning: { effort: 'medium' },
        text: { format: { type: 'json_schema', name: 'explanations', schema: EXPLAIN_SCHEMA, strict: true } },
        max_output_tokens: maxOut,
        store: false,
      }),
    };
  }
  return {
    url: `${host}/v1beta/models/${model.id}:generateContent`,
    headers,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: prompt.system }] },
      contents: [{ role: 'user', parts: [{ text: prompt.user }] }],
      generationConfig: {
        maxOutputTokens: maxOut,
        responseFormat: { text: { mimeType: 'APPLICATION_JSON', schema: EXPLAIN_SCHEMA } },
        thinkingConfig: { thinkingLevel: 'MEDIUM' },
      },
    }),
  };
}

export function keyHeader(provider: ProviderId, key: string): Record<string, string> {
  if (provider === 'claude') return { 'x-api-key': key };
  if (provider === 'openai') return { Authorization: `Bearer ${key}` };
  return { 'x-goog-api-key': key };
}

/** The free list of models, asked (GET) to check a key. */
export function checkCall(provider: ProviderId): string {
  if (provider === 'claude') return `${HOSTS.claude}/v1/models?limit=1`;
  if (provider === 'openai') return `${HOSTS.openai}/v1/models`;
  return `${HOSTS.gemini}/v1beta/models?pageSize=1`;
}

export type AiProblem =
  | 'offline'
  | 'key'
  | 'busy'
  | 'limit'
  | 'quota'
  | 'refused'
  | 'cut'
  | 'bad'
  | 'server'
  | 'timeout'
  | 'budget'
  | 'approved'
  | 'today'
  | 'no-key'
  | 'no-store';

export function problemOfStatus(_provider: ProviderId, status: number): AiProblem {
  if (status === 401 || status === 403) return 'key';
  if (status === 402) return 'quota';
  if (status === 429) return 'busy';
  if (status === 408 || status >= 500) return 'server';
  return 'bad';
}

/** Turned down before anything was made, so nothing is charged. A gateway that gave up waiting (408, 502, 504) says no such thing. */
export const chargesNothing = (status: number): boolean => (status >= 300 && status < 500 && status !== 408) || status === 500 || status === 503 || status === 529;

/** What a refusal's body adds to its status, by the few codes known here. The body can quote the key, so nothing of it comes out. */
export function problemOfError(provider: ProviderId, status: number, body: unknown): AiProblem {
  const error = (body as { error?: Loose } | null)?.error;
  if (provider === 'openai' && (error?.code === 'insufficient_quota' || error?.type === 'insufficient_quota')) return 'quota';
  if (provider === 'claude' && status === 400 && typeof error?.message === 'string' && /credit balance/i.test(error.message)) return 'quota';
  if (provider === 'gemini' && status === 400 && objects(error?.details).some((d) => d.reason === 'API_KEY_INVALID')) return 'key';
  return problemOfStatus(provider, status);
}

export interface AiAnswer {
  text: string | null;
  usage: { input: number; output: number } | null;
  problem: AiProblem | null;
}

type Loose = Record<string, any>;

const isCount = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const usageOf = (input: unknown, output: unknown): AiAnswer['usage'] => (isCount(input) && isCount(output) ? { input, output } : null);
const objects = (value: unknown): Loose[] => (Array.isArray(value) ? value.filter((v) => v !== null && typeof v === 'object') : []);

const done = (text: string, problem: AiProblem | null, usage: AiAnswer['usage']): AiAnswer => {
  const why = problem ?? (text ? null : 'bad');
  return { text: why ? null : text, usage, problem: why };
};

function readClaude(json: Loose): AiAnswer {
  const u = json.usage;
  const usage = u && isCount(u.input_tokens) ? usageOf(u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0), u.output_tokens) : null;
  // Thinking blocks come before the text.
  const text = objects(json.content).filter((b) => b.type === 'text').pop()?.text;
  const stop = json.stop_reason;
  const problem = stop === 'end_turn' ? null : stop === 'max_tokens' ? 'cut' : stop === 'refusal' ? 'refused' : 'bad';
  return done(typeof text === 'string' ? text : '', problem, usage);
}

function readOpenAi(json: Loose): AiAnswer {
  const usage = usageOf(json.usage?.input_tokens, json.usage?.output_tokens);
  const parts = objects(json.output).filter((o) => o.type === 'message').flatMap((o) => objects(o.content));
  const text = parts.map((p) => (p.type === 'output_text' && typeof p.text === 'string' ? p.text : '')).join('');
  const problem = parts.some((p) => p.type === 'refusal') ? 'refused' : json.status === 'completed' ? null : json.status === 'incomplete' ? 'cut' : 'bad';
  return done(text, problem, usage);
}

const GEMINI_REFUSALS: ReadonlySet<unknown> = new Set(['SAFETY', 'RECITATION', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII']);

function readGemini(json: Loose): AiAnswer {
  const u = json.usageMetadata;
  const out = u && (isCount(u.candidatesTokenCount) || isCount(u.thoughtsTokenCount)) ? (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) : null;
  const usage = usageOf(u?.promptTokenCount, out);
  const first = objects(json.candidates)[0];
  const text = objects(first?.content?.parts)
    .map((p) => (p.thought !== true && typeof p.text === 'string' ? p.text : ''))
    .join('');
  const finish = first?.finishReason;
  const problem = json.promptFeedback?.blockReason || GEMINI_REFUSALS.has(finish) ? 'refused' : finish === 'STOP' ? null : finish === 'MAX_TOKENS' ? 'cut' : 'bad';
  return done(text, problem, usage);
}

export function readAnswer(provider: ProviderId, json: unknown): AiAnswer {
  if (json === null || typeof json !== 'object') return { text: null, usage: null, problem: 'bad' };
  return provider === 'claude' ? readClaude(json) : provider === 'openai' ? readOpenAi(json) : readGemini(json);
}

/** What is wrong with a key as typed, before anything is sent: another service's, an admin key, or not a key at all. */
export function keyLooksWrong(provider: ProviderId, key: string): 'other' | 'admin' | 'shape' | null {
  const k = key.trim();
  if (k.length < 20 || k.length > 300 || !/^[\x21-\x7e]+$/.test(k)) return 'shape';
  if (k.startsWith('sk-ant-admin') || k.startsWith('sk-admin-')) return 'admin';
  if (provider === 'claude') return k.startsWith('sk-ant-') ? null : 'other';
  if (provider === 'openai') return k.startsWith('sk-') && !k.startsWith('sk-ant-') ? null : 'other';
  return k.startsWith('sk-') ? 'other' : null;
}
