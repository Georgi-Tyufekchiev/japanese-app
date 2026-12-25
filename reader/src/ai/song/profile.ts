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

const read = (posted: Posted) => ('json' in posted ? ((posted.json ?? {}) as Record<string, unknown>) : null);
const failed = (posted: Posted) => ({ problem: 'problem' in posted ? posted.problem : ('failed' as const) });

/** The model's exact tag as Ollama lists it now. */
async function installed(model: string, ollama: Pick<Ollama, 'get'>): Promise<{ tag: Tag } | { problem: ProfileProblem }> {
  const tags = await ollama.get('/api/tags', METADATA_TIMEOUT_MS);
  const list = read(tags)?.models;
  if (!Array.isArray(list)) return failed(tags);
  const tag = (list as (Tag | null)[]).find((t) => t?.name === model);
  return tag ? { tag } : { problem: 'no-model' };
}

/** The installed version, or why it can't be said. */
async function ollamaVersion(ollama: Pick<Ollama, 'get'>): Promise<{ version: string } | { problem: ProfileProblem }> {
  const posted = await ollama.get('/api/version', METADATA_TIMEOUT_MS);
  const answered = read(posted);
  if (!answered) return failed(posted);
  const version = answered.version;
  return typeof version === 'string' && version ? { version } : { problem: 'no-profile' };
}

/**
 * Asked after each reply, before it is kept: is this still the model the run pinned? The digest covers its template and
 * parameters. A tag switched away and back during the one request can't be seen.
 */
export async function stillPinned(profile: Profile, ollama: Pick<Ollama, 'get'>): Promise<'ok' | 'changed' | { problem: ProfileProblem }> {
  const found = await installed(profile.model, ollama);
  if ('problem' in found) return found;
  const { digest, remote_host, remote_model } = found.tag;
  if (remote_host || remote_model || digest !== profile.digest) return 'changed';
  const now = await ollamaVersion(ollama);
  if ('problem' in now) return now;
  return now.version === profile.ollama ? 'ok' : 'changed';
}

export async function resolveProfile(
  settings: AiSettings,
  ollama: Pick<Ollama, 'get' | 'post'>,
  now: number,
): Promise<{ profile: Profile } | { problem: ProfileProblem }> {
  const found = await installed(settings.model, ollama);
  if ('problem' in found) return found;
  const { tag } = found;
  const digest = tag.digest;
  if (tag.remote_host || tag.remote_model || typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) return { problem: 'no-profile' };

  const show = await ollama.post('/api/show', { model: settings.model }, METADATA_TIMEOUT_MS);
  const shown = read(show);
  if (!shown) return failed(show);
  const answered = await ollamaVersion(ollama);
  if ('problem' in answered) return answered;
  const { version } = answered;

  const [template, prompt, schema] = await Promise.all([
    sha256Json([shown.template, shown.parameters, shown.system, shown.renderer, shown.parser].map((v) => v ?? null)),
    sha256Json([SONG_PROMPT_VERSION, SONG_SYSTEM, 'previous|target|next']),
    sha256Json(SCHEMA),
  ]);
  const options = { ...modelOptions(settings), num_predict: SONG_NUM_PREDICT };
  const key = await sha256Json(['jp-profile-v1', digest, settings.model, template, version, prompt, schema, options, false, 'en', 'nfc-v1']);
  return {
    profile: { key, model: settings.model, digest, ollama: version, template, prompt, schema, options, think: false, language: 'en', normalization: 'nfc-v1', createdAt: now },
  };
}
