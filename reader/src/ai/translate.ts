import type { SentenceBreakdown } from '@/services/db/breakdown';
import { asGiven } from '@/utils/everydaySense';
import type { Piece } from '@/utils/sentence';
import { sentenceCard } from '@/utils/sentenceCard';
import { stripRuby } from '@/utils/ruby';

/**
 * The local AI's one job (docs/breakdown.md 5 Q6, D6): a natural English line for a Japanese line that has none of
 * its own. Everything else on the sentence card comes from code. The model runs in Ollama on this PC; this file is the
 * pure part (prompt, request, answer, settings, messages), `background.ts` makes the call and keeps the answers.
 */

export const OLLAMA_URL = 'http://127.0.0.1:11434';

/**
 * Bumped whenever the prompt changes: kept translations are keyed by it, so a new prompt never serves an old answer.
 * Not bumped on 13 November 2026 when the prompt began to carry the parse's heads (and a wrong "describes" lookup was fixed):
 * on 20 lines the answers were the same in 17 and reworded in 3 (docs/breakdown.md 6.6), and a bump would drop every kept
 * translation, prepared songs included.
 */
export const PROMPT_VERSION = 1;

export interface AiModel {
  id: string;
  label: string;
  detail: string;
}

/** The models spike S6 kept (breakdown.md 5.1, runs 3–4). */
export const AI_MODELS: readonly AiModel[] = [
  { id: 'gemma4:26b', label: 'Gemma 4 26B', detail: 'Better, songs above all · about 2 s a line · 18 GB loaded' },
  { id: 'gemma4:e4b', label: 'Gemma 4 E4B (light)', detail: 'Under 0.5 s a line · about 7 GB · a little less exact' },
];

export interface AiSettings {
  enabled: boolean;
  model: string;
  /** Processor threads the model may use when it spills off the graphics card (half of a 16-thread CPU). */
  threads: number;
}

export const AI_THREADS_RANGE = [2, 16] as const;
export const DEFAULT_AI_SETTINGS: AiSettings = { enabled: false, model: AI_MODELS[0].id, threads: 6 };
export const AI_SETTINGS_KEY = 'onigi-reader:ai';

/** Stored settings, checked: anything missing or odd falls back to the default. */
export function readAiSettings(stored: unknown): AiSettings {
  const s = (stored ?? {}) as Partial<AiSettings>;
  const threads = Number.isInteger(s.threads) && s.threads! >= AI_THREADS_RANGE[0] && s.threads! <= AI_THREADS_RANGE[1] ? s.threads! : DEFAULT_AI_SETTINGS.threads;
  return {
    enabled: s.enabled === true,
    model: AI_MODELS.some((m) => m.id === s.model) ? s.model! : DEFAULT_AI_SETTINGS.model,
    threads,
  };
}

// ── The prompt (spike S6 run 3: translate.js and run.js `prompt`, ported as they were measured) ──────────────────

export const SYSTEM = `You translate one Japanese line (from a show, a song or a conversation) into natural English for a learner.
You also get an analysis made by code (sentence type, phrases, notes) and a word-by-word breakdown; use them to read the line correctly, except where a piece is "unknown" or split oddly: then go by the line itself.
Return JSON with one field, translation: one natural English sentence (or two short ones if the line has two). Keep the meaning exact: negatives, who does what to whom, and words like only, still, already. No notes, no quotes around it.`;

export const MAX_TRANSLATION = 200;
export const SCHEMA = { type: 'object', properties: { translation: { type: 'string', maxLength: MAX_TRANSLATION } }, required: ['translation'] };

/**
 * The worked example the model is shown first: the prompt for 俺はもう誰にも負けない。 and its answer. As spike S6 ran it,
 * plus the 誰にも note the card has had since; `prompt.integration.test.ts` keeps it equal to what the code builds.
 */
export const EXAMPLE_PROMPT =
  'Line: 俺はもう誰にも負けない。\nType: A statement · plain\nPhrases:\n- 俺は: topic (as for …) ("I")\n- もう: adverb ("already")\n- 誰にも: to … too ("who")\n- 負けない: main verb ("don\'t lose")\nNotes already shown:\n- 誰にも + negative ✓: no one, not (to) anyone.\n- もう: With a past form: already. With a negative: no longer, not any more.\nBreakdown:\n1. 俺: 俺 (おれ); senses: [0] I; me\n2. は: grammar, topic: as for …\n3. もう: もう (もう); senses: [0] already; yet; by now; now [1] soon; shortly; before long; presently [2] further; more; again; another [3] jeez; geez; gee; boy [4] truly; really; extremely\n4. 誰: 誰 (だれ); senses: [0] who\n5. にも: grammar, to … too\n6. 負けない: 負ける (まける); form: Negative; senses: [0] to lose; to be defeated; to be beaten [1] to give in (to); to yield; to succumb; to give way [2] to be inferior (to); to be second (to); to be outdone (by) [3] to get a rash (from); to come out in a rash [4] to reduce the price; to give a discount; to throw in (something extra) for free';
export const EXAMPLE_ANSWER = JSON.stringify({ translation: "I won't lose to anyone anymore." });

/** The meanings in the dictionary's own order (`settleWords` puts the one the line means first): the prompt was measured with it. */
const inDictionaryOrder = (piece: Piece): Piece =>
  piece.kind === 'word' ? { ...piece, match: { ...piece.match, word: { ...piece.match.word, senses: [...asGiven(piece.match.word.senses)] } } } : piece;

/** The line as the model reads it: the code-made card (type, phrases, notes) and the breakdown with its senses. */
export function translationPrompt(line: SentenceBreakdown): string {
  // With the parse (`line.phrases`) what a phrase describes is what it depends on, not the next noun (docs/breakdown.md 6.6).
  const given = line.pieces.map(inDictionaryOrder);
  const card = sentenceCard(line.text, given, { phrases: line.phrases });
  const phrases = card.phrases
    .map((p) => {
      // `describes` is an index into the card's phrases (not a piece index).
      const describes = p.describes === null ? null : (card.phrases[p.describes]?.text ?? null);
      return `- ${p.text}: ${p.label}${p.english ? ` ("${p.english}")` : ''}${describes ? `, describes ${describes}` : ''}`;
    })
    .join('\n');
  const notes = card.notes.length ? card.notes.map((n) => `- ${n}`).join('\n') : '- (none)';
  const pieces = given
    .filter((p) => p.kind !== 'punctuation')
    .map((p, i) => {
      if (p.kind === 'word') {
        const w = p.match.word;
        const steps = p.match.steps.length ? `; form: ${p.match.steps.join(' > ')}` : '';
        const senses = w.senses
          .slice(0, 5)
          .map((s, index) => `[${index}] ${s.glosses.slice(0, 4).join('; ')}`)
          .join(' ');
        return `${i + 1}. ${p.text}: ${w.word} (${w.reading})${steps}; senses: ${senses}`;
      }
      if (p.kind === 'grammar') return `${i + 1}. ${p.text}: grammar, ${stripRuby(p.grammar.meaning)}`;
      return `${i + 1}. ${p.text}: unknown`;
    });
  return `Line: ${line.text}\nType: ${card.type.label}\nPhrases:\n${phrases}\nNotes already shown:\n${notes}\nBreakdown:\n${pieces.join('\n')}`;
}

/**
 * How long Ollama may keep the model loaded after a request, **only as a net**: the background script unloads it as soon
 * as the learner's translations are done (`ollama.ts`), and this is what frees the memory if the browser stops that
 * script before it can. Never Ollama's own default (5 minutes), and never a long wait: 26B is about 18 GB.
 */
export const KEEP_ALIVE = '2m';

/** The request that frees the model's memory now (Ollama: a generate with no prompt and `keep_alive: 0`). */
export const unloadBody = (model: string) => ({ model, keep_alive: 0 });

/**
 * The model's options, the same for every line: Ollama loads the model again when a request's
 * context size or threads differ from those it was loaded with (another half minute for 26B).
 */
export const modelOptions = (settings: AiSettings) => ({ temperature: 0, seed: 42, num_ctx: 4096, num_thread: settings.threads });

/** Ollama's /api/chat body: temperature 0 and a fixed seed, so the same line gives the same English. */
export function chatBody(settings: AiSettings, prompt: string) {
  return {
    model: settings.model,
    stream: false,
    think: false,
    format: SCHEMA,
    keep_alive: KEEP_ALIVE,
    options: modelOptions(settings),
    messages: [
      { role: 'system', content: SYSTEM },
      { role: 'user', content: EXAMPLE_PROMPT },
      { role: 'assistant', content: EXAMPLE_ANSWER },
      { role: 'user', content: prompt },
    ],
  };
}

/** The English from Ollama's answer, or null when it isn't a usable line. */
export function readTranslation(answer: unknown): string | null {
  const content = (answer as { message?: { content?: unknown } } | null)?.message?.content;
  if (typeof content !== 'string') return null;
  let translation: unknown;
  try {
    translation = (JSON.parse(content) as { translation?: unknown }).translation;
  } catch {
    return null;
  }
  if (typeof translation !== 'string') return null;
  const clean = translation.replace(/\s+/g, ' ').trim();
  // Japanese left in the English means the model echoed the line instead of translating it.
  if (!clean || clean.length > MAX_TRANSLATION || /[぀-ヿ一-鿿]{3}/.test(clean)) return null;
  return clean;
}

/** Where a kept translation lives in `storage.local`: per model and prompt version, so either changing makes it anew. */
export const translationKey = (model: string, text: string) => `onigi-reader:ai:${model}:${PROMPT_VERSION}:${text}`;

// ── Messages between the pages and the background script ─────────────────────────────────────────────────────

export const AI_TRANSLATE_MESSAGE = 'onigi-reader:ai-translate';
/** Stops what the AI is doing now (a card's Stop, a batch's Stop); the model is then freed like after any run. */
export const AI_CANCEL_MESSAGE = 'onigi-reader:ai-cancel';
export const AI_TEST_MESSAGE = 'onigi-reader:ai-test';

const MAX_LINE = 500;
const MAX_PROMPT = 12_000;

export interface AiTranslateRequest {
  type: typeof AI_TRANSLATE_MESSAGE;
  text: string;
  prompt: string;
}

/** Why there is no translation. `refused`: Ollama doesn't allow the extension (OLLAMA_ORIGINS). */
export type AiProblem = 'off' | 'unreachable' | 'refused' | 'no-model' | 'failed' | 'cancelled';
export type AiAnswer = { ok: true; translation: string; model: string } | { ok: false; problem: AiProblem };

/** A request from a page, checked: lengths and types, never trusted as it comes. */
export function readAiRequest(data: unknown): AiTranslateRequest | null {
  const m = data as Partial<AiTranslateRequest> | null;
  if (!m || m.type !== AI_TRANSLATE_MESSAGE) return null;
  if (typeof m.text !== 'string' || !m.text.trim() || m.text.length > MAX_LINE) return null;
  if (typeof m.prompt !== 'string' || !m.prompt.startsWith(`Line: ${m.text}\n`) || m.prompt.length > MAX_PROMPT) return null;
  return { type: AI_TRANSLATE_MESSAGE, text: m.text, prompt: m.prompt };
}

/** What the learner is told for each problem (the card and Settings). */
export const PROBLEM_TEXT: Record<AiProblem, string> = {
  off: 'Translation by AI is off (Settings).',
  unreachable: 'Ollama isn’t running on this PC.',
  refused: 'Ollama refused Onigi Reader: it has to be named in OLLAMA_ORIGINS (Settings).',
  'no-model': 'The model isn’t in Ollama yet: run ollama pull with its name (Settings).',
  failed: 'The AI gave no usable translation.',
  cancelled: 'Stopped.',
};

/**
 * The same, for a sentence card on a video (F14): one quiet line with no setup detail, which belongs in Settings
 * (where `PROBLEM_TEXT` is shown in full). Nothing for `off`: the card shows no AI line then.
 */
export const CARD_PROBLEM_TEXT: Record<AiProblem, string> = {
  off: '',
  unreachable: 'No translation: Ollama isn’t running on this PC.',
  refused: 'No translation: the AI isn’t set up yet (Settings).',
  'no-model': 'No translation: the AI’s model isn’t installed yet (Settings).',
  failed: PROBLEM_TEXT.failed,
  cancelled: '',
};
