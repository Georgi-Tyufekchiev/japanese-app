import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import {
  createUserDataSnapshot,
  mergeAndApply,
  mergeAndApplyWithLocal,
  parseBackupData,
  parseBackupSnapshot,
  readSettingObject,
  writeSettingObject,
} from '@/services/db';
import type { BackupSnapshot } from '@/services/db';
import { trace } from '@/services/problemLog';
import { saveSafetyCopy } from '@/services/safetyCopies';
import { refreshWidgets } from '@/services/widget';
import { notifyDataChanged } from '@/store/dataRevision';
import { announceStoredSettingsChanged } from '@/store/storedSettings';

/**
 * Syncing the app between the learner's own devices (iPhone and iPad) on the local network, with Apple's
 * Multipeer Connectivity (modules/kanji-sync; installed app only). Devices with sync on find
 * each other; the merge itself is services/db/syncMerge.ts.
 *
 * Protocol: a device sends its data snapshot ("snapshot") when the two connect, when the app comes to the
 * front, or on Sync now; the receiver merges it, applies the result and sends that back ("merged"), which
 * the first applies in turn. Merging is commutative and idempotent, so the devices end up the same even
 * if both send at once. Nothing is applied while a review session is open: it waits until the session ends.
 */

interface KanjiSyncModule {
  start(deviceName: string, deviceId: string, codeHash: string): Promise<void>;
  stop(): Promise<void>;
  connected(): string[];
  send(path: string, name: string, to: string): Promise<void>;
  addListener(event: 'onPeer', listener: (e: { state: string; name: string; id: string }) => void): { remove(): void };
  addListener(event: 'onReceive', listener: (e: { name: string; path: string; from: string }) => void): { remove(): void };
  addListener(event: 'onError', listener: (e: { message: string }) => void): { remove(): void };
}

const native = requireOptionalNativeModule<KanjiSyncModule>('KanjiSync');

/** Whether this build can sync (the installed app, with its native module). */
export const canSync = native !== null;

// ---------------------------------------------------------------------------
// Settings (device-local: never synced, see DEVICE_LOCAL_SETTINGS)
// ---------------------------------------------------------------------------

const SETTINGS_KEY = 'sync';

export interface SyncSettings {
  enabled: boolean;
  lastSyncAt: string | null;
  /** The device synced with last ("iPad"). */
  lastPeer: string | null;
  /** The home Wi-Fi link with Onigi Reader (services/link.ts): no pairing, home network only. */
  linkEnabled: boolean;
}

export async function getSyncSettings(): Promise<SyncSettings> {
  const stored = await readSettingObject(SETTINGS_KEY);
  return {
    enabled: stored.enabled === true,
    lastSyncAt: typeof stored.lastSyncAt === 'string' ? stored.lastSyncAt : null,
    lastPeer: typeof stored.lastPeer === 'string' ? stored.lastPeer : null,
    linkEnabled: stored.linkEnabled === true,
  };
}

export async function updateSyncSettings(changes: Partial<SyncSettings>): Promise<SyncSettings> {
  const next = { ...(await getSyncSettings()), ...changes };
  await writeSettingObject(SETTINGS_KEY, next);
  useSyncStore.getState().setSettings(next);
  return next;
}

/** This device's id, kept in a file of its own so a backup restored from the other device can't copy it. */
function deviceId(): string {
  const file = new File(Paths.document, 'device-id.txt');
  if (file.exists) {
    const id = file.textSync().trim();
    if (id) return id;
  }
  const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  file.create({ overwrite: true });
  file.writeSync(id);
  return id;
}

// ---------------------------------------------------------------------------
// State (for the Settings card) and the review-session guard
// ---------------------------------------------------------------------------

export type SyncStatus = 'off' | 'unavailable' | 'looking' | 'connected' | 'syncing' | 'waiting' | 'error';

interface SyncState {
  settings: SyncSettings | null;
  status: SyncStatus;
  /** The other device's name while connected. */
  peerName: string | null;
  message: string | null;
  /** Open review sessions: a sync waits for them to end. */
  sessions: number;
  setSettings: (settings: SyncSettings) => void;
  set: (changes: Partial<Pick<SyncState, 'status' | 'peerName' | 'message'>>) => void;
}

export const useSyncStore = create<SyncState>()((set) => ({
  settings: null,
  status: canSync ? 'off' : 'unavailable',
  peerName: null,
  message: null,
  sessions: 0,
  setSettings: (settings) => set({ settings }),
  set: (changes) => set(changes),
}));

/** Run when the last open review session ends, after any sync that waited for it: the reviews just made go out. */
const afterSessionHandlers: (() => Promise<void>)[] = [];

/** Sends this device's data after each review session (Multipeer here, the link in services/link.ts). */
export function syncAfterSessions(send: () => Promise<void>): void {
  afterSessionHandlers.push(send);
}

/** Call when a review session opens; call the returned function when it closes. */
export function holdSync(): () => void {
  useSyncStore.setState((s) => ({ sessions: s.sessions + 1 }));
  return () => {
    useSyncStore.setState((s) => ({ sessions: Math.max(0, s.sessions - 1) }));
    const sendReviews = () => {
      if (useSyncStore.getState().sessions > 0) return;
      for (const send of afterSessionHandlers) void send().catch(() => undefined);
    };
    // A waiting sync goes first. The reviews are sent after it all the same: it answers only a `snapshot`, and only the
    // device that sent it (a second copy of the same data changes nothing there).
    if (pending.length === 0) sendReviews();
    else void applyPending().then(sendReviews);
  };
}

// ---------------------------------------------------------------------------
// Protocol
// ---------------------------------------------------------------------------

interface Message {
  type: 'snapshot' | 'merged';
  device: string;
  /** The app version that sent it: devices only sync on the same version (same dictionary and format). */
  app: string;
  snapshot: BackupSnapshot;
}

/** This build's version (app.json expo.version). */
const APP_VERSION = Constants.expoConfig?.version ?? 'unknown';
const deviceName = () => (Platform.OS === 'ios' && Platform.isPad ? 'iPad' : 'iPhone');

let myId = '';
let peers = new Map<string, string>(); // id -> name
/** Syncs waiting for a review session (or another merge) to end: the latest from each source. */
let pending: IncomingSync[] = [];
let busy = false;
let lastPeerEvent = 0;
let listeners: { remove(): void }[] = [];

const versionMessage = (device: string, app: string) =>
  `Install the same version on both devices: this one has ${APP_VERSION}, the ${device} ${app}.`;

/** Sends a message; `refused` (different app versions) carries no data. */
async function sendTo(to: string, type: Message['type'] | 'refused', snapshot: BackupSnapshot | null): Promise<void> {
  if (!native) return;
  // A name of its own, here and for the transfer: iOS refuses a second transfer under a name still in use ("an item
  // with the same name already exists"). The receiver reads the type from the content, not the name.
  const name = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`;
  const file = new File(Paths.cache, `sync-out-${name}`);
  file.create({ overwrite: true });
  // Written in full before the transfer starts (`write` returns before it has finished: a half-written file
  // reached the other device as data it could not read).
  file.writeSync(JSON.stringify({ type, device: deviceName(), app: APP_VERSION, snapshot }));
  try {
    await native.send(file.uri.replace(/^file:\/\//, ''), name, to);
  } finally {
    // The transfer copies the file; it can go once sent.
    setTimeout(() => {
      if (file.exists) file.delete();
    }, 60_000);
  }
}

/** When this device last sent its snapshot to each device: the triggers (connecting, coming to the front, a
 * review ending, Sync now) can fire together, and one snapshot is enough. */
const lastSent = new Map<string, number>();
const RESEND_AFTER_MS = 5_000;

/** Sends this device's snapshot to every connected device (or one). */
export async function syncNow(to?: string): Promise<void> {
  if (!native) return;
  const now = Date.now();
  const targets = (to ? [to] : native.connected()).filter((id) => now - (lastSent.get(id) ?? 0) >= RESEND_AFTER_MS);
  if (targets.length === 0) return;
  for (const id of targets) lastSent.set(id, now);
  useSyncStore.getState().set({ status: 'syncing', message: null });
  try {
    const snapshot = await createUserDataSnapshot();
    for (const id of targets) await sendTo(id, 'snapshot', snapshot);
  } catch (error) {
    // Not sent: the next trigger may try again at once.
    for (const id of targets) lastSent.delete(id);
    // A merge running meanwhile, or the device leaving, has set the status already.
    if (!busy && useSyncStore.getState().status === 'syncing') showSendFailure(error);
    throw error;
  }
  // The other device replies with the merged data (or a refusal); until then this one is just connected.
  if (useSyncStore.getState().status === 'syncing') useSyncStore.getState().set({ status: 'connected' });
}

/** Another version may not know every word of this one (or the other way round): never merge across. */
async function refuse(device: string, app: string, from: string): Promise<void> {
  useSyncStore.getState().set({ status: 'error', message: versionMessage(device, app) });
  await sendTo(from, 'refused', null).catch(() => undefined);
}

async function handle(message: Message, from: string): Promise<void> {
  await applyIncoming({
    source: from,
    type: message.type,
    device: message.device,
    snapshot: message.snapshot,
    reply: (merged) => sendTo(from, 'merged', merged),
  });
}

/** Data from another device or from Onigi Reader (services/link.ts), its versions already checked. */
export interface IncomingSync {
  /** Who sent it: a waiting sync is replaced only by a newer one from the same source. */
  source: string;
  type: 'snapshot' | 'merged';
  /** Shown as "Last synced with …". */
  device: string;
  snapshot: BackupSnapshot;
  /** Sends the merged result back (for a `snapshot`). */
  reply: (merged: BackupSnapshot) => Promise<void>;
  /** Called once it has been applied (or failed). */
  done?: (error: unknown) => void;
}

/** The status the card shows when no sync is running. */
function idleStatus(): SyncStatus {
  if (!useSyncStore.getState().settings?.enabled) return 'off';
  return native?.connected().length ? 'connected' : 'looking';
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * After a send that failed: back to connected, saying why, so Sync now can try again; or, when the device has left,
 * looking for it again (the two sync when it is back, so there is nothing to report).
 */
function showSendFailure(error: unknown): void {
  const status = idleStatus();
  useSyncStore.getState().set({ status, message: status === 'connected' ? errorText(error) : null });
}

/** Merges and applies incoming data, or keeps it until the open review session ends. */
export async function applyIncoming(incoming: IncomingSync): Promise<void> {
  if (useSyncStore.getState().sessions > 0 || busy) {
    // A review is open (or another merge is running): apply when it ends.
    pending = [...pending.filter((p) => p.source !== incoming.source), incoming];
    useSyncStore.getState().set({ status: 'waiting' });
    return;
  }
  busy = true;
  trace('sync started');
  useSyncStore.getState().set({ status: 'syncing', message: null });
  let failure: unknown = null;
  try {
    // Undo is always possible: the data as it was before this sync is kept as a safety copy. If it can't
    // be saved, the sync doesn't happen. A sync that changes nothing writes nothing, and saves no copy.
    const merged = await mergeAndApply(incoming.snapshot, { beforeApply: () => saveSafetyCopy('sync') });
    // Stored: the settings in memory are read again, and Today and Review show the merged data without waiting to be
    // opened again, whether or not the reply goes. No review is open (`holdSync`).
    await announceStoredSettingsChanged();
    notifyDataChanged();
    void refreshWidgets();
    try {
      if (incoming.type === 'snapshot') await incoming.reply(merged);
    } catch (e) {
      failure = e;
    }
    if (failure) {
      // This device has the other's data, but not the other way round: not a finished sync, so its time stays.
      showSendFailure(failure);
    } else {
      await updateSyncSettings({ lastSyncAt: new Date().toISOString(), lastPeer: incoming.device });
      useSyncStore.getState().set({ status: idleStatus() });
    }
  } catch (e) {
    failure = e;
    useSyncStore.getState().set({ status: 'error', message: errorText(e) });
  } finally {
    busy = false;
  }
  trace(failure ? 'sync failed' : 'sync ended');
  incoming.done?.(failure);
  await applyPending();
}

export interface MergeFileResult {
  /** Reviews the file added (the ones this device didn't have). */
  reviewsAdded: number;
  kanji: number;
  cards: number;
  lists: number;
  myWords: number;
}

/**
 * "Merge a file" (Settings → Backup): combines a backup file with this device's data exactly as a sync does
 * (reviews from both count, the newer change wins, deletions stick), instead of replacing it like a restore.
 * For files from another device or from Onigi Reader. Saves a safety copy first; returns null if no file was
 * picked. Older backup versions merge; a newer one is refused by the parser.
 */
export async function pickAndMergeBackup(): Promise<MergeFileResult | null> {
  const picked = await File.pickFileAsync({ mimeTypes: ['application/json'] });
  if (picked.canceled) return null;
  const remote = parseBackupSnapshot(await picked.result.text());
  if (busy) throw new Error('A sync is running. Try again in a moment.');
  busy = true;
  try {
    const { merged, local } = await mergeAndApplyWithLocal(remote, { beforeApply: () => saveSafetyCopy('sync') });
    const before = local.reviewLog.length;
    await announceStoredSettingsChanged();
    notifyDataChanged();
    void refreshWidgets();
    return {
      reviewsAdded: merged.reviewLog.length - before,
      kanji: merged.leitner.length,
      cards: merged.srsCards.length,
      lists: merged.customLists.length,
      myWords: merged.myWords.length,
    };
  } finally {
    busy = false;
    await applyPending();
  }
}

async function applyPending(): Promise<void> {
  if (pending.length === 0 || useSyncStore.getState().sessions > 0 || busy) return;
  const [next, ...rest] = pending;
  pending = rest;
  await applyIncoming(next);
}

/** Starts (or restarts) looking for the other device; stops when sync is off. */
export async function startSync(): Promise<void> {
  const settings = await getSyncSettings();
  useSyncStore.getState().setSettings(settings);
  if (!native) return;
  for (const l of listeners) l.remove();
  listeners = [];
  peers = new Map();
  if (!settings.enabled) {
    await native.stop();
    useSyncStore.getState().set({ status: 'off', peerName: null });
    return;
  }
  myId = deviceId();
  listeners = [
    native.addListener('onPeer', (e) => {
      lastPeerEvent = Date.now();
      if (e.state === 'connected') {
        peers.set(e.id, e.name);
        useSyncStore.getState().set({ status: 'connected', peerName: e.name });
        // One side starts, so they don't both send at once (harmless, but twice the work).
        if (myId < e.id) void syncNow(e.id).catch(() => undefined);
      } else if (e.state === 'disconnected' || e.state === 'lost') {
        peers.delete(e.id);
        if (peers.size === 0) useSyncStore.getState().set({ status: 'looking', peerName: null });
      }
    }),
    native.addListener('onReceive', (e) => {
      const file = new File(`file://${e.path}`);
      file
        .text()
        .then((text) => {
          if (file.exists) file.delete();
          const raw = JSON.parse(text) as { type?: string; device?: string; app?: string; snapshot?: unknown };
          if (raw.type === 'refused') {
            useSyncStore.getState().set({
              status: 'error',
              message: versionMessage(raw.device ?? 'other device', raw.app ?? 'an older version'),
            });
            return;
          }
          if (raw.type !== 'snapshot' && raw.type !== 'merged') return;
          const device = raw.device ?? 'other device';
          const app = raw.app ?? 'unknown';
          // The version first: a newer version's snapshot may not parse here, and the other device should hear why.
          if (app !== APP_VERSION) return refuse(device, app, e.from);
          const snapshot = parseBackupData(raw.snapshot);
          return handle({ type: raw.type, device, app, snapshot }, e.from);
        })
        .catch((error: unknown) =>
          useSyncStore.getState().set({ status: 'error', message: error instanceof Error ? error.message : String(error) }),
        );
    }),
    native.addListener('onError', (e) => useSyncStore.getState().set({ message: e.message })),
  ];
  // No pairing code (the learner's choice): every KanjiApp with sync on joins. The native module still matches
  // this value, so it is the same fixed one on every device.
  await native.start(deviceName(), myId, SYNC_GROUP);
  useSyncStore.getState().set({ status: 'looking' });
}

const SYNC_GROUP = 'kanjiapp';

/** Turns sync on or off; restarts the search. */
export async function configureSync(changes: Partial<Pick<SyncSettings, 'enabled'>>): Promise<void> {
  await updateSyncSettings(changes);
  await startSync();
}

let appStateListener: { remove(): void } | null = null;
let retryTimer: ReturnType<typeof setInterval> | null = null;
/** Longer than an invitation's 20 s timeout, so a retry never cuts one short. */
const RETRY_MS = 30_000;

/** Back in front: sync with a device still connected, or search again (iOS drops the session in the
 * background, and an invitation that failed while the other device was away is never retried). */
function resume(): void {
  if (!native || busy || useSyncStore.getState().status === 'off') return;
  if (native.connected().length > 0) void syncNow().catch(() => undefined);
  else void startSync().catch(() => undefined);
}

/** At startup: begin syncing if it is on, and sync again whenever the app comes back to the front. */
export function initSync(): void {
  if (!native) return;
  void startSync().catch(() => undefined);
  if (!afterSessionHandlers.includes(syncNow)) syncAfterSessions(syncNow);
  appStateListener?.remove();
  appStateListener = AppState.addEventListener('change', (state) => {
    if (state === 'active') resume();
  });
  if (retryTimer) clearInterval(retryTimer);
  // While no device answers, search again now and then, so two open devices always meet. Not while a
  // device was just seen: that invitation may still be on its way.
  retryTimer = setInterval(() => {
    const quiet = Date.now() - lastPeerEvent > RETRY_MS;
    if (AppState.currentState === 'active' && quiet && useSyncStore.getState().status === 'looking') {
      void startSync().catch(() => undefined);
    }
  }, RETRY_MS);
}
