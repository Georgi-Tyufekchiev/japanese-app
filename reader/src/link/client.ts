import type { BackupSnapshot } from '@/services/db/backupFormat';
import { checkCompat, decodeLinkMessage, encodeLinkMessage, type LinkMessage, type SyncCompat } from '@/services/db/syncCompat';
import { HANDSHAKE_TIMEOUT_MS, isPrivateHost, LINK_PORT, LinkError, LinkSession, type Random } from '@/utils/link';

/**
 * Onigi Reader's side of the home Wi-Fi link (docs/pc-reader.md 5.4, 10.4): connects to KanjiApp, which listens
 * while it is open on the phone, runs the shared handshake (utils/link.ts), sends this PC's data as a `snapshot`
 * and applies the `merged` reply; while connected it also answers the phone's Sync now. Sockets, storage and the
 * merge are passed in, so the tests run it against a fake phone in Node.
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
  random: Random;
  compat: SyncCompat;
  snapshot(): Promise<BackupSnapshot>;
  /** Saves a safety copy and merges the phone's data in; returns the merged snapshot. */
  apply(remote: BackupSnapshot): Promise<BackupSnapshot>;
  /** Called after data was applied, so open pages load again. */
  applied?(): void;
}

/**
 * How a connection ended. `rejected`: the handshake failed, so the secret (or the address) is wrong: the loop
 * stops trying until the learner changes them, or the phone would turn its link off after 20 attempts.
 */
export type LinkOutcome =
  | { kind: 'synced'; at: string; note: string | null }
  | { kind: 'unreachable' }
  | { kind: 'rejected'; message: string }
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
 * One connection: handshake, one sync, then stays open (answering the phone's Sync now) until the phone closes it
 * (the app went to the background). `onSynced` reports each sync while it stays open. Resolves with the last outcome.
 */
export function runLinkConnection(
  url: string,
  secret: string,
  deps: LinkDeps,
  onSynced?: (outcome: LinkOutcome) => void,
): Promise<LinkOutcome> {
  return new Promise((resolve) => {
    const session = new LinkSession('pc', secret, deps.random);
    const socket = deps.connect(url);
    socket.binaryType = 'arraybuffer';
    let opened = false;
    /** The PC's only handshake reply is its proof. */
    let proofSent = false;
    let outcome: LinkOutcome | null = null;
    let finished = false;
    let work: Promise<void> = Promise.resolve();

    const finish = (result: LinkOutcome) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      try {
        socket.close();
      } catch {
        // Already closed.
      }
      resolve(result);
    };
    let timer = setTimeout(() => finish({ kind: 'unreachable' }), CONNECT_TIMEOUT_MS);

    const send = (message: LinkMessage) => socket.send(session.seal(encodeLinkMessage(message)));
    const synced = (note: string | null) => {
      outcome = { kind: 'synced', at: new Date().toISOString(), note };
      onSynced?.(outcome);
    };

    const onMessage = async (text: string) => {
      const message = decodeLinkMessage(text);
      const result = checkCompat(deps.compat, message.compat, { mine: DEVICE, theirs: 'KanjiApp' });
      if (!result.ok) {
        if (message.type !== 'refused') send({ type: 'refused', device: DEVICE, compat: deps.compat });
        return finish({ kind: 'refused', message: result.message });
      }
      if (message.type === 'refused' || !message.snapshot) return;
      const merged = await deps.apply(message.snapshot);
      deps.applied?.();
      if (message.type === 'snapshot') send({ type: 'merged', device: DEVICE, compat: deps.compat, snapshot: merged });
      synced(result.note);
    };

    socket.onopen = () => {
      opened = true;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!session.ready) finish({ kind: 'failed', message: 'KanjiApp did not answer the handshake.' });
      }, HANDSHAKE_TIMEOUT_MS);
      socket.send(session.hello());
    };
    socket.onmessage = (event) => {
      const bytes = asBytes(event.data);
      if (!bytes) return finish({ kind: 'failed', message: 'KanjiApp sent something unexpected.' });
      // One frame at a time, in order: a merge takes a moment.
      work = work.then(async () => {
        if (finished) return;
        try {
          const wasReady = session.ready;
          const result = session.receive(bytes);
          if (result.reply) {
            socket.send(result.reply);
            proofSent = true;
          }
          if (!wasReady && session.ready) {
            clearTimeout(timer);
            send({ type: 'snapshot', device: DEVICE, compat: deps.compat, snapshot: await deps.snapshot() });
          }
          if (result.message !== undefined) await onMessage(result.message);
        } catch (error) {
          if (error instanceof LinkError && (error.kind === 'auth' || !session.ready)) {
            return finish({ kind: 'rejected', message: 'This is not the paired KanjiApp: check the address and the pairing secret.' });
          }
          finish({ kind: 'failed', message: error instanceof Error ? error.message : String(error) });
        }
      });
    };
    socket.onerror = () => undefined;
    socket.onclose = () => {
      void work.then(() => {
        if (!opened) return finish({ kind: 'unreachable' });
        // The phone closes a connection whose proof it refused: after the proof, that means the secret.
        if (!session.ready && proofSent) return finish({ kind: 'rejected', message: 'KanjiApp refused the pairing secret.' });
        if (!session.ready) return finish({ kind: 'failed', message: 'KanjiApp closed the connection.' });
        finish(outcome ?? { kind: 'failed', message: 'The connection ended before the sync finished.' });
      });
    };
  });
}
