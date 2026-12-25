import { requireOptionalNativeModule } from 'expo';
import type * as SecureStore from 'expo-secure-store';

import { getAiState, setAiState } from '@/services/db/explanations';
import type { ProviderId } from '@/utils/explain';

/**
 * The learner's own API keys, in the iPhone's keychain and nowhere else. No function here hands a key to the app: only
 * `withKey`, for the request that carries it (send.ts). Without the keychain there is no storing a key at all.
 */

type Store = typeof SecureStore;

const PROVIDERS: readonly ProviderId[] = ['gemini', 'claude', 'openai'];
const nameOf = (p: ProviderId): string => `ai-key-${p}`;
const options = (s: Store) => ({ keychainAccessible: s.WHEN_UNLOCKED_THIS_DEVICE_ONLY });

/** Null in a build without the module: asked first, because requiring a missing native module reports a fatal error. */
function secureStore(): Store | null {
  try {
    if (!requireOptionalNativeModule('ExpoSecureStore')) return null;
    return require('expo-secure-store') as Store;
  } catch {
    return null;
  }
}

let clearing: Promise<void> | null = null;

/**
 * The keychain outlives an uninstall and the ledger does not, so the first use on an install deletes every key: a reinstall
 * can't restart the limit with an old key. One at a time, so a key being saved is never deleted after it.
 */
function clearOnFirstUse(s: Store): Promise<void> {
  clearing ??= (async () => {
    if ((await getAiState('keys_cleared')) !== null) return;
    for (const p of PROVIDERS) await s.deleteItemAsync(nameOf(p), options(s));
    await setAiState('keys_cleared', new Date().toISOString());
  })().finally(() => {
    clearing = null;
  });
  return clearing;
}

/** The store, cleared; null when it cannot be used. */
async function ready(): Promise<Store | null> {
  const s = secureStore();
  if (!s) return null;
  try {
    await clearOnFirstUse(s);
    return s;
  } catch {
    return null;
  }
}

export const canStoreKeys = async (): Promise<boolean> => (await ready()) !== null;

export async function saveKey(p: ProviderId, key: string): Promise<boolean> {
  const s = await ready();
  if (!s) return false;
  try {
    await s.setItemAsync(nameOf(p), key.trim(), options(s));
    return true;
  } catch {
    return false;
  }
}

export async function removeKey(p: ProviderId): Promise<boolean> {
  const s = await ready();
  if (!s) return false;
  try {
    await s.deleteItemAsync(nameOf(p), options(s));
    return true;
  } catch {
    return false;
  }
}

export async function withKey<T>(p: ProviderId, task: (key: string) => Promise<T>): Promise<{ ok: true; value: T } | { ok: false; problem: 'no-key' | 'no-store' }> {
  const s = await ready();
  if (!s) return { ok: false, problem: 'no-store' };
  let key: string | null;
  try {
    key = await s.getItemAsync(nameOf(p), options(s));
  } catch {
    return { ok: false, problem: 'no-store' };
  }
  return key ? { ok: true, value: await task(key) } : { ok: false, problem: 'no-key' };
}

export async function hasKey(p: ProviderId): Promise<boolean> {
  const s = await ready();
  if (!s) return false;
  try {
    return !!(await s.getItemAsync(nameOf(p), options(s)));
  } catch {
    return false;
  }
}
