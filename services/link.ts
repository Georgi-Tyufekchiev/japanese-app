import bundledDictionaryVersion from '@/assets/dict-version.json';
import { requireOptionalNativeModule } from 'expo';
import { getRandomBytes } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { createUserDataSnapshot } from '@/services/db';
import { checkCompat, decodeLinkMessage, encodeLinkMessage, localCompat, type LinkMessage } from '@/services/db/syncCompat';
import { applyIncoming, getSyncSettings, syncAfterSessions, updateSyncSettings } from '@/services/sync';
import {
  HANDSHAKE_TIMEOUT_MS,
  HandshakeGuard,
  isPrivateAddress,
  LINK_PORT,
  LinkError,
  LinkSession,
  newPairingSecret,
  PAUSE_MS,
} from '@/utils/link';

/**
 * The home Wi-Fi link with Onigi Reader on the PC (docs/pc-reader.md 5.4, 10.4). While the app is in front and the
 * link is on, the native module listens on `LINK_PORT`; the reader connects (a browser can't listen), proves it
 * knows the pairing secret, and sends its data as a `snapshot`. This side merges it like an iPad's sync
 * (`applyIncoming`: held during a review, a safety copy first) and sends the result back. Native code only moves
 * bytes; the handshake and the encryption are utils/link.ts, the same code the reader runs.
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

/** Whether this build can link with Onigi Reader (the installed app; not Expo Go). */
export const canLink = native !== null;

const SECRET_KEY = 'onigi-link-secret';
const READER = 'Onigi Reader';
const deviceName = () => (Platform.OS === 'ios' && Platform.isPad ? 'iPad' : 'iPhone');
const random = (n: number) => getRandomBytes(n);
const compat = () => localCompat(bundledDictionaryVersion.version);

// ---------------------------------------------------------------------------
// State (for the Sync card)
// ---------------------------------------------------------------------------

export type LinkStatus = 'off' | 'unavailable' | 'listening' | 'connected' | 'paused' | 'error';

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
// The pairing secret (Keychain only: never in settings, backups or sync, 10.5)
// ---------------------------------------------------------------------------

/** The pairing secret, made the first time. */
export async function getPairingSecret(): Promise<string> {
  const stored = await SecureStore.getItemAsync(SECRET_KEY);
  if (stored) return stored;
  return renewPairingSecret();
}

/** A new secret: the reader must be given it again, and connections with the old one end. */
export async function renewPairingSecret(): Promise<string> {
  const secret = newPairingSecret(random);
  await SecureStore.setItemAsync(SECRET_KEY, secret, { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY });
  for (const id of [...connections.keys()]) native?.linkClose(id);
  return secret;
}

// ---------------------------------------------------------------------------
// Connections
// ---------------------------------------------------------------------------

interface Connection {
  session: LinkSession;
  timer: ReturnType<typeof setTimeout> | null;
}

const connections = new Map<string, Connection>();
let guard = new HandshakeGuard();
let listening = false;
let listeners: { remove(): void }[] = [];
/** Native events are handled one at a time, in order: a frame can arrive while its connection is being set up. */
let events: Promise<void> = Promise.resolve();
const inOrder = (task: () => Promise<void>, onError: () => void) => {
  events = events.then(task).catch(onError);
};

function idleStatus(): LinkStatus {
  return [...connections.values()].some((c) => c.session.ready) ? 'connected' : 'listening';
}

async function sendFrame(id: string, bytes: Uint8Array): Promise<void> {
  if (!native) return;
  const file = new File(Paths.cache, `link-out-${Date.now()}-${Math.random().toString(36).slice(2)}.bin`);
  file.create({ overwrite: true });
  file.writeSync(bytes);
  try {
    await native.linkSend(file.uri.replace(/^file:\/\//, ''), id);
  } finally {
    // The module reads the file before linkSend returns.
    if (file.exists) file.delete();
  }
}

function sendMessage(id: string, session: LinkSession, message: LinkMessage): Promise<void> {
  return sendFrame(id, session.seal(encodeLinkMessage(message)));
}

/** A failed handshake: counted, and enough of them pause or turn off the listener (10.4). */
async function handshakeFailed(): Promise<void> {
  const verdict = guard.fail(Date.now());
  if (verdict === 'off') {
    await updateSyncSettings({ linkEnabled: false });
    void startLink();
    useLinkStore.getState().set({
      status: 'off',
      message: 'Turned off after many failed connection attempts. Turn it on again to keep linking.',
    });
  } else if (verdict === 'pause') {
    void startLink();
    useLinkStore.getState().set({ status: 'paused', message: 'Paused for a minute after failed connection attempts.' });
    setTimeout(() => void startLink(), PAUSE_MS);
  }
}

function close(id: string): void {
  const connection = connections.get(id);
  if (connection?.timer) clearTimeout(connection.timer);
  connections.delete(id);
  native?.linkClose(id);
}

async function onOpen(id: string, address: string): Promise<void> {
  if (!isPrivateAddress(address) || guard.paused(Date.now())) {
    native?.linkClose(id);
    return;
  }
  const session = new LinkSession('phone', await getPairingSecret(), random);
  // A connection that doesn't finish the handshake in time is closed (not counted: a port scan isn't a guess).
  const timer = setTimeout(() => {
    if (!connections.get(id)?.session.ready) close(id);
  }, HANDSHAKE_TIMEOUT_MS);
  connections.set(id, { session, timer });
}

async function onFrame(id: string, path: string): Promise<void> {
  const file = new File(`file://${path}`);
  const bytes = await file.bytes();
  if (file.exists) file.delete();
  const connection = connections.get(id);
  if (!connection) return;
  const { session } = connection;
  let text: string | undefined;
  try {
    const wasReady = session.ready;
    const result = session.receive(bytes);
    if (result.reply) await sendFrame(id, result.reply);
    if (!wasReady && session.ready) {
      if (connection.timer) clearTimeout(connection.timer);
      connection.timer = null;
      useLinkStore.getState().set({ status: 'connected', message: null });
    }
    text = result.message;
  } catch (error) {
    close(id);
    if (error instanceof LinkError && (error.kind === 'auth' || error.kind === 'protocol') && !session.ready) {
      await handshakeFailed();
    }
    return;
  }
  if (text !== undefined) await onMessage(id, session, text);
}

async function onMessage(id: string, session: LinkSession, text: string): Promise<void> {
  let message: LinkMessage;
  try {
    message = decodeLinkMessage(text);
  } catch (error) {
    useLinkStore.getState().set({ status: 'error', message: error instanceof Error ? error.message : String(error) });
    return;
  }
  const result = checkCompat(compat(), message.compat, { mine: 'KanjiApp', theirs: READER });
  if (!result.ok) {
    useLinkStore.getState().set({ status: 'error', message: result.message });
    if (message.type !== 'refused') {
      await sendMessage(id, session, { type: 'refused', device: deviceName(), compat: compat() }).catch(() => undefined);
    }
    return;
  }
  if (message.type === 'refused' || !message.snapshot) return;
  await applyIncoming({
    source: 'link',
    type: message.type,
    device: READER,
    snapshot: message.snapshot,
    reply: (merged) => sendMessage(id, session, { type: 'merged', device: deviceName(), compat: compat(), snapshot: merged }),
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
  const ready = [...connections.entries()].filter(([, c]) => c.session.ready);
  if (ready.length === 0) return;
  const snapshot = await createUserDataSnapshot();
  for (const [id, { session }] of ready) {
    await sendMessage(id, session, { type: 'snapshot', device: deviceName(), compat: compat(), snapshot });
  }
}

// ---------------------------------------------------------------------------
// Listening while in front
// ---------------------------------------------------------------------------

async function stopListening(): Promise<void> {
  for (const id of [...connections.keys()]) close(id);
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
  if (!linkEnabled || !foreground || guard.paused(Date.now())) {
    await stopListening();
    if (!linkEnabled) useLinkStore.getState().set({ status: 'off', addresses: [] });
    return;
  }
  if (listeners.length === 0) {
    listeners = [
      native.addListener('onLinkConnection', (e) => {
        if (e.state === 'open') return inOrder(() => onOpen(e.id, e.address), () => close(e.id));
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
  await getPairingSecret();
  if (!listening) await native.linkStart(LINK_PORT);
  listening = true;
  useLinkStore.getState().set({ status: idleStatus(), addresses: native.linkAddresses() });
}

/** Starts listening if the link is on and the app is in front; stops otherwise. */
export function startLink(): Promise<void> {
  lifecycle = lifecycle.then(updateListening).catch(() => undefined);
  return lifecycle;
}

/** Turns the link on or off (Settings → Sync). Turning it on again resets the failed-attempt count. */
export async function setLinkEnabled(on: boolean): Promise<void> {
  await updateSyncSettings({ linkEnabled: on });
  if (on) {
    guard = new HandshakeGuard();
    useLinkStore.getState().set({ message: null });
  }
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
