import type { Ollama, Posted } from '../ollama';
import { modelOptions, SCHEMA, type AiProblem, type AiSettings } from '../translate';
import { sha256Json } from './keys';
import { SONG_NUM_PREDICT, SONG_PROMPT_VERSION, SONG_SYSTEM } from './request';
import type { Profile } from './store';

/**
 * The model as it is installed now, pinned (docs/batch-c-song-translation.md C3): read from Ollama's metadata after the
 * learner's click, and again before publishing. Loads no model, pulls nothing, and never picks another one.
 */

const METADATA_TIMEOUT_MS = 10_000;

/** `no-profile`: the model is there but what it is can't be pinned (a remote model, no digest). */
export type ProfileProblem = AiProblem | 'no-profile';

interface Tag {
  name?: unknown;
  digest?: unknown;
  remote_host?: unknown;
  remote_model?: unknown;
}

export async function resolveProfile(
  settings: AiSettings,
  ollama: Pick<Ollama, 'get' | 'post'>,
  now: number,
): Promise<{ profile: Profile } | { problem: ProfileProblem }> {
  const read = (posted: Posted) => ('json' in posted ? ((posted.json ?? {}) as Record<string, unknown>) : null);
  const failed = (posted: Posted) => ({ problem: 'problem' in posted ? posted.problem : ('failed' as const) });

  const tags = await ollama.get('/api/tags', METADATA_TIMEOUT_MS);
  const list = read(tags)?.models;
  if (!Array.isArray(list)) return failed(tags);
  const tag = (list as (Tag | null)[]).find((t) => t?.name === settings.model);
  if (!tag) return { problem: 'no-model' };
  const digest = tag.digest;
  if (tag.remote_host || tag.remote_model || typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) return { problem: 'no-profile' };

  const show = await ollama.post('/api/show', { model: settings.model }, METADATA_TIMEOUT_MS);
  const shown = read(show);
  if (!shown) return failed(show);
  const version = await ollama.get('/api/version', METADATA_TIMEOUT_MS);
  const answered = read(version);
  if (!answered) return failed(version);
  const ollamaVersion = answered.version;
  if (typeof ollamaVersion !== 'string' || !ollamaVersion) return { problem: 'no-profile' };

  const [template, prompt, schema] = await Promise.all([
    sha256Json([shown.template, shown.parameters, shown.system, shown.renderer, shown.parser].map((v) => v ?? null)),
    sha256Json([SONG_PROMPT_VERSION, SONG_SYSTEM, 'previous|target|next']),
    sha256Json(SCHEMA),
  ]);
  const options = { ...modelOptions(settings), num_predict: SONG_NUM_PREDICT };
  const key = await sha256Json(['jp-profile-v1', digest, settings.model, template, ollamaVersion, prompt, schema, options, false, 'en', 'nfc-v1']);
  return {
    profile: { key, model: settings.model, digest, ollama: ollamaVersion, template, prompt, schema, options, think: false, language: 'en', normalization: 'nfc-v1', createdAt: now },
  };
}
