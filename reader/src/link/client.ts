import type { BackupSnapshot } from '@/services/db/backupFormat';
import {
  checkCompat,
  decodeLinkMessage,
  encodeLinkMessage,
  parseLinkSnapshot,
  takesSongs,
  type LinkMessage,
  type SyncCompat,
} from '@/services/db/syncCompat';
import { decodeFrame, encodeFrame, isPrivateHost, LINK_PORT } from '@/utils/link';
import { readFromPhone, type SongsFromPc, type SongsFromPhone } from '@/utils/songWire';

/**
 * Onigi Reader's side of the home Wi-Fi link (docs/pc-reader.md 5.4): connects to KanjiApp, which listens while it
 * is open on the phone, sends this PC's data as a `snapshot` and applies the `merged` reply; while connected it also
 * answers the phone's Sync now. No pairing (the learner's choice): home network only. Sockets and the merge are
 * passed in, so the tests run it against a fake phone in Node.
 */

export const DEVICE = 'Onigi Reader';
/** How long a connection may take to open: an address with nothing behind it would otherwise hang for a while. */
export const CONNECT_TIMEOUT_MS = 5_000;

/** The parts of a WebSocket this uses (the browser's, or Node's in tests). */
export interface LinkSocket {
  binaryType: string;
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  send(data: Uint8Array): void;
  close(): void;
}

export interface LinkDeps {
  connect(url: string): LinkSocket;
  compat: SyncCompat;
  snapshot(): Promise<BackupSnapshot>;
  /** Saves a safety copy and merges the phone's data in; returns the merged snapshot. */
  apply(remote: BackupSnapshot): Promise<BackupSnapshot>;
  /** Called after data was applied, so open pages load again. */
  applied?(): void;
  /** Songs the phone wants in English (docs/songs.md 18). */
  songs?: LinkSongs;
}

export interface LinkSongs {
  /** Once per connection, after its first sync, and only for a phone that understands. */
  open(send: (message: SongsFromPc) => void): void;
  message(message: SongsFromPhone): void;
  closed(): void;
}

/** How a connection ended. */
export type LinkOutcome =
  | { kind: 'synced'; at: string; note: string | null }
  | { kind: 'unreachable' }
  | { kind: 'refused'; message: string }
  | { kind: 'failed'; message: string };

/** "192.168.1.23", "192.168.1.23:8765" or "iphone.local"; null if it isn't on the home network. */
export function linkUrl(address: string): string | null {
  const match = /^\s*([^\s:]+)(?::(\d{1,5}))?\s*$/.exec(address);
  if (!match || !isPrivateHost(match[1])) return null;
  return `ws://${match[1]}:${match[2] ?? LINK_PORT}`;
}

const asBytes = (data: unknown): Uint8Array | null =>
  data instanceof ArrayBuffer ? new Uint8Array(data) : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : null;

/**
 * One connection: one sync, then stays open (answering the phone's Sync now) until the phone closes it (the app
 * went to the background). `onSynced` reports each sync while it stays open. Resolves with the last outcome.
 */
export function runLinkConnection(
  url: string,
  deps: LinkDeps,
  onSynced?: (outcome: LinkOutcome) => void,
  /** Closes the connection (the link turned off, or a new address). */
  signal?: AbortSignal,
): Promise<LinkOutcome> {
  return new Promise((resolve) => {
    const socket = deps.connect(url);
    socket.binaryType = 'arraybuffer';
    let opened = false;
    let outcome: LinkOutcome | null = null;
    let finished = false;
    let songsOpen = false;
    let work: Promise<void> = Promise.resolve();

    const finish = (result: LinkOutcome) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (songsOpen) aboutSongs(() => deps.songs?.closed());
      try {
        socket.close();
      } catch {
        // Already closed.
      }
      resolve(result);
    };
    const timer = setTimeout(() => finish({ kind: 'unreachable' }), CONNECT_TIMEOUT_MS);
    signal?.addEventListener('abort', () => finish(outcome ?? { kind: 'unreachable' }));
    const send = (message: LinkMessage) => socket.send(encodeFrame(encodeLinkMessage(message)));
    /** Songs are beside the sync: nothing about them ends the connection or changes how it went. */
    const aboutSongs = (act: () => void) => {
      try {
        act();
      } catch {
        // The next `want` says it all again.
      }
    };
    const sendSongs = (songs: SongsFromPc) => {
      if (!finished) aboutSongs(() => send({ type: 'songs', device: DEVICE, compat: deps.compat, songs }));
    };

    const onMessage = async (text: string) => {
      const message = decodeLinkMessage(text);
      const result = checkCompat(deps.compat, message.compat, { mine: DEVICE, theirs: 'KanjiApp' });
      if (!result.ok) {
        if (message.type !== 'refused') send({ type: 'refused', device: DEVICE, compat: deps.compat });
        return finish({ kind: 'refused', message: result.message });
      }
      if (message.type === 'songs') {
        const songs = songsOpen ? readFromPhone(message.songs) : null;
        if (songs) aboutSongs(() => deps.songs?.message(songs));
        return;
      }
      if (message.type === 'refused' || !message.snapshot) return;
      // Parsed only after the compat check: a newer format must be refused with its message, not fail to parse.
      const merged = await deps.apply(parseLinkSnapshot(message));
      deps.applied?.();
      if (message.type === 'snapshot') send({ type: 'merged', device: DEVICE, compat: deps.compat, snapshot: merged });
      outcome = { kind: 'synced', at: new Date().toISOString(), note: result.note };
      onSynced?.(outcome);
      if (deps.songs && !songsOpen && !finished && takesSongs(message.compat)) {
        songsOpen = true;
        aboutSongs(() => deps.songs?.open(sendSongs));
      }
    };

    socket.onopen = () => {
      opened = true;
      clearTimeout(timer);
      work = work
        .then(async () => send({ type: 'snapshot', device: DEVICE, compat: deps.compat, snapshot: await deps.snapshot() }))
        .catch((error: unknown) => finish({ kind: 'failed', message: error instanceof Error ? error.message : String(error) }));
    };
    socket.onmessage = (event) => {
      const bytes = asBytes(event.data);
      if (!bytes) return finish({ kind: 'failed', message: 'KanjiApp sent something unexpected.' });
      // One message at a time, in order: a merge takes a moment.
      work = work.then(async () => {
        if (finished) return;
        try {
          await onMessage(decodeFrame(bytes));
        } catch (error) {
          finish({ kind: 'failed', message: error instanceof Error ? error.message : String(error) });
        }
      });
    };
    socket.onerror = () => undefined;
    socket.onclose = () => {
      void work.then(() => {
        if (!opened) return finish({ kind: 'unreachable' });
        finish(outcome ?? { kind: 'failed', message: 'The connection ended before the sync finished.' });
      });
    };
  });
}
