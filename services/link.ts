import bundledDictionaryVersion from '@/assets/dict-version.json';
import { requireOptionalNativeModule } from 'expo';
import { File, Paths } from 'expo-file-system';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { createUserDataSnapshot } from '@/services/db';
import {
  checkCompat,
  decodeLinkMessage,
  encodeLinkMessage,
  localCompat,
  parseLinkSnapshot,
  type LinkMessage,
  type ReceivedLinkMessage,
} from '@/services/db/syncCompat';
import { applyIncoming, getSyncSettings, syncAfterSessions, updateSyncSettings } from '@/services/sync';
import { decodeFrame, encodeFrame, isPrivateAddress, LINK_PORT } from '@/utils/link';

/**
 * The home Wi-Fi link with Onigi Reader on the PC (docs/pc-reader.md 5.4, 10.4). While the app is in front and the
 * link is on, the native module listens on `LINK_PORT`; the reader connects (a browser can't listen) from the
 * home network and sends its data as a `snapshot`. No pairing: it is the learner's own network. This side merges it like an iPad's sync
 * (`applyIncoming`: held during a review, a safety copy first) and sends the result back. Native code only moves
 * bytes; frames are UTF-8 JSON `LinkMessage`s (utils/link.ts, services/db/syncCompat.ts), as in the reader.
 */

interface LinkNative {
  linkStart(port: number): Promise<void>;
  linkStop(): Promise<void>;
  linkSend(path: string, id: string): Promise<void>;
  linkClose(id: string): void;
  linkAddresses(): string[];
  addListener(event: 'onLinkConnection', listener: (e: { id: string; state: 'open' | 'closed'; address: string }) => void): { remove(): void };
  addListener(event: 'onLinkFrame', listener: (e: { id: string; path: string }) => void): { remove(): void };
  /** `listener`: the listener itself failed (not one connection or send). */
  addListener(event: 'onLinkError', listener: (e: { message: string; listener?: boolean }) => void): { remove(): void };
}

const kanjiSync = requireOptionalNativeModule<LinkNative>('KanjiSync');
// A build from before the link has the module without these.
const native = typeof kanjiSync?.linkStart === 'function' ? kanjiSync : null;

/** Whether this build can link with Onigi Reader (the installed app, with its native module). */
export const canLink = native !== null;

const READER = 'Onigi Reader';
const deviceName = () => (Platform.OS === 'ios' && Platform.isPad ? 'iPad' : 'iPhone');
const compat = () => localCompat(bundledDictionaryVersion.version);

// ---------------------------------------------------------------------------
// State (for the Sync card)
// ---------------------------------------------------------------------------

export type LinkStatus = 'off' | 'unavailable' | 'listening' | 'connected' | 'error';

interface LinkState {
  status: LinkStatus;
  message: string | null;
  /** This device's addresses, to type into the reader. */
  addresses: string[];
  set: (changes: Partial<Omit<LinkState, 'set'>>) => void;
}

export const useLinkStore = create<LinkState>()((set) => ({
  status: canLink ? 'off' : 'unavailable',
  message: null,
  addresses: [],
  set: (changes) => set(changes),
}));

// ---------------------------------------------------------------------------
// Connections
// ---------------------------------------------------------------------------

/** Open connections from the reader, by the native module's id. */
const connections = new Set<string>();
let listening = false;
let listeners: { remove(): void }[] = [];
/** Native events are handled one at a time, in order: a merge takes a moment. */
let events: Promise<void> = Promise.resolve();
const inOrder = (task: () => Promise<void>, onError: () => void) => {
  events = events.then(task).catch(onError);
};

function idleStatus(): LinkStatus {
  return connections.size > 0 ? 'connected' : 'listening';
}

async function sendMessage(id: string, message: LinkMessage): Promise<void> {
  if (!native) return;
  const file = new File(Paths.cache, `link-out-${Date.now()}-${Math.random().toString(36).slice(2)}.bin`);
  file.create({ overwrite: true });
  file.writeSync(encodeFrame(encodeLinkMessage(message)));
  try {
    await native.linkSend(file.uri.replace(/^file:\/\//, ''), id);
  } finally {
    // The module reads the file before linkSend returns.
    if (file.exists) file.delete();
  }
}

function close(id: string): void {
  connections.delete(id);
  native?.linkClose(id);
}

function onOpen(id: string, address: string): void {
  // Only the home network.
  if (!isPrivateAddress(address)) {
    native?.linkClose(id);
    return;
  }
  connections.add(id);
  // The message stays: a refusal explained there would otherwise flicker away on every retry.
  useLinkStore.getState().set({ status: 'connected' });
}

async function onFrame(id: string, path: string): Promise<void> {
  const file = new File(`file://${path}`);
  const bytes = await file.bytes();
  if (file.exists) file.delete();
  if (!connections.has(id)) return;
  let message: ReceivedLinkMessage;
  try {
    message = decodeLinkMessage(decodeFrame(bytes));
  } catch (error) {
    close(id);
    useLinkStore.getState().set({ status: 'error', message: error instanceof Error ? error.message : String(error) });
    return;
  }
  const result = checkCompat(compat(), message.compat, { mine: 'KanjiApp', theirs: READER });
  if (!result.ok) {
    useLinkStore.getState().set({ status: 'error', message: result.message });
    if (message.type !== 'refused') {
      await sendMessage(id, { type: 'refused', device: deviceName(), compat: compat() }).catch(() => undefined);
    }
    return;
  }
  if (message.type === 'refused' || !message.snapshot) return;
  let snapshot;
  try {
    snapshot = parseLinkSnapshot(message);
  } catch (error) {
    useLinkStore.getState().set({ status: 'error', message: error instanceof Error ? error.message : String(error) });
    return;
  }
  await applyIncoming({
    source: 'link',
    type: message.type,
    device: READER,
    snapshot,
    reply: (merged) => sendMessage(id, { type: 'merged', device: deviceName(), compat: compat(), snapshot: merged }),
    done: (error) =>
      useLinkStore.getState().set(
        error
          ? { status: 'error', message: error instanceof Error ? error.message : String(error) }
          : { status: idleStatus(), message: result.note },
      ),
  });
}

/** Sync now: sends this device's data to the reader, if it is connected; it replies with the merge. */
export async function linkSyncNow(): Promise<void> {
  if (connections.size === 0) return;
  const snapshot = await createUserDataSnapshot();
  for (const id of [...connections]) {
    await sendMessage(id, { type: 'snapshot', device: deviceName(), compat: compat(), snapshot });
  }
}

// ---------------------------------------------------------------------------
// Listening while in front
// ---------------------------------------------------------------------------

async function stopListening(): Promise<void> {
  for (const id of [...connections]) close(id);
  if (listening) await native?.linkStop();
  listening = false;
}

/** In front: only `active` and `background` count, so a brief `inactive` (Control Center, Face ID) changes nothing. */
let foreground = AppState.currentState !== 'background';
/** Starts and stops run one at a time, in order: a quick background and back can't leave the listener stopped. */
let lifecycle: Promise<void> = Promise.resolve();
/** After the listener fails (the port taken, the network changing), it is started again after this long. */
const RESTART_MS = 5_000;

async function updateListening(): Promise<void> {
  if (!native) return;
  const { linkEnabled } = await getSyncSettings();
  if (!linkEnabled || !foreground) {
    await stopListening();
    if (!linkEnabled) useLinkStore.getState().set({ status: 'off', addresses: [] });
    return;
  }
  if (listeners.length === 0) {
    listeners = [
      native.addListener('onLinkConnection', (e) => {
        if (e.state === 'open') return inOrder(async () => onOpen(e.id, e.address), () => close(e.id));
        inOrder(async () => {
          close(e.id);
          if (listening) useLinkStore.getState().set({ status: idleStatus() });
        }, () => undefined);
      }),
      native.addListener('onLinkFrame', (e) => inOrder(() => onFrame(e.id, e.path), () => close(e.id))),
      native.addListener('onLinkError', (e) => {
        useLinkStore.getState().set({ message: e.message });
        if (e.listener) {
          // The listener itself stopped: start it again in a moment.
          listening = false;
          setTimeout(() => void startLink().catch(() => undefined), RESTART_MS);
        }
      }),
    ];
  }
  if (!listening) await native.linkStart(LINK_PORT);
  listening = true;
  useLinkStore.getState().set({ status: idleStatus(), addresses: native.linkAddresses() });
}

/** Starts listening if the link is on and the app is in front; stops otherwise. */
export function startLink(): Promise<void> {
  lifecycle = lifecycle.then(updateListening).catch(() => undefined);
  return lifecycle;
}

/** Turns the link on or off (Settings → Onigi Reader). */
export async function setLinkEnabled(on: boolean): Promise<void> {
  await updateSyncSettings({ linkEnabled: on });
  useLinkStore.getState().set({ message: null });
  await startLink();
}

let appStateListener: { remove(): void } | null = null;
let linkedAfterSessions = false;

/** At startup: listen while the app is in front, stop in the background (iOS would suspend it anyway). */
export function initLink(): void {
  if (!native) return;
  void startLink();
  // The reviews of a session reach the reader as soon as it ends, not only the next time the app opens.
  if (!linkedAfterSessions) syncAfterSessions(linkSyncNow);
  linkedAfterSessions = true;
  appStateListener?.remove();
  appStateListener = AppState.addEventListener('change', (state) => {
    if (state !== 'active' && state !== 'background') return;
    foreground = state === 'active';
    void startLink();
  });
}
