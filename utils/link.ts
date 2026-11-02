import { gcm } from '@noble/ciphers/aes.js';
import { equalBytes } from '@noble/ciphers/utils.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js';

/**
 * The home Wi-Fi link between KanjiApp and Onigi Reader (docs/pc-reader.md 5.4, 10.4): the pairing secret, the
 * handshake and the encrypted frames. One implementation for both apps, so the phone's native module only moves
 * bytes. Randomness is passed in (expo-crypto on the phone, WebCrypto on the PC): Hermes has no WebCrypto.
 *
 * Handshake, every frame a small JSON object as UTF-8 bytes (the PC always connects, the phone listens):
 *   PC → phone   { t: 'hello', v, n }        n: the PC's 16 random bytes (hex)
 *   phone → PC   { t: 'challenge', v, n }    the phone's 16 random bytes
 *   PC → phone   { t: 'proof', p }           HMAC(K, 'pc' ‖ nPC ‖ nPhone)
 *   phone → PC   { t: 'proof', p }           HMAC(K, 'phone' ‖ nPC ‖ nPhone), sent only after checking the PC's
 * K comes from the secret (HKDF), so neither side sends it; fresh nonces each time stop replays. Then every frame
 * is AES-GCM under a key per direction (HKDF of K and both nonces), its nonce the frame's number, which the
 * receiver expects in order: nothing can be read, changed, replayed or reordered.
 */

export const LINK_PORT = 8765;
const VERSION = 1;
/** A frame this size or larger is refused before it is decrypted (10.4). */
export const MAX_FRAME_BYTES = 50 * 1024 * 1024;
/** A connection that hasn't finished the handshake by then is closed. */
export const HANDSHAKE_TIMEOUT_MS = 10_000;

export type Random = (length: number) => Uint8Array;

// ---------------------------------------------------------------------------
// The pairing secret
// ---------------------------------------------------------------------------

/** 32 characters, 5 bits each, none that look alike (no I, O, 0, 1): 16 of them are 80 bits. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SECRET_LENGTH = 16;

/** A new secret, shown on the phone as XXXX-XXXX-XXXX-XXXX. */
export function newPairingSecret(random: Random): string {
  const bytes = random(SECRET_LENGTH);
  const chars = Array.from(bytes, (b) => ALPHABET[b & 31]);
  return [0, 4, 8, 12].map((i) => chars.slice(i, i + 4).join('')).join('-');
}

/** The secret as typed (any case, dashes and spaces optional, O and I read as 0 and 1 are not in it), or null. */
export function normalizePairingSecret(text: string): string | null {
  const chars = text.toUpperCase().replace(/[\s-]/g, '');
  if (chars.length !== SECRET_LENGTH || [...chars].some((c) => !ALPHABET.includes(c))) return null;
  return [0, 4, 8, 12].map((i) => chars.slice(i, i + 4)).join('-');
}

// ---------------------------------------------------------------------------
// Addresses
// ---------------------------------------------------------------------------

/** The reader connects only to the home network: private IPv4 ranges and `.local` names (10.4). */
export function isPrivateHost(host: string): boolean {
  const name = host.trim().toLowerCase();
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.local$/.test(name)) return true;
  const parts = name.split('.');
  if (parts.length !== 4 || parts.some((p) => !/^\d{1,3}$/.test(p) || Number(p) > 255)) return false;
  const [a, b] = parts.map(Number);
  return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
}

/** The phone's check of who connected: a private IPv4 address (also IPv4-mapped), or IPv6 link-local or unique local. */
export function isPrivateAddress(address: string): boolean {
  const ip = address.trim().toLowerCase().replace(/%.*$/, '');
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) return isPrivateHost(mapped[1]);
  if (ip.includes(':')) return /^fe[89ab][0-9a-f]:/.test(ip) || /^f[cd][0-9a-f]{2}:/.test(ip);
  return /^[\d.]+$/.test(ip) && isPrivateHost(ip);
}

// ---------------------------------------------------------------------------
// The session
// ---------------------------------------------------------------------------

export type LinkRole = 'phone' | 'pc';

/** `auth`: the other side doesn't know the secret; the phone counts these (`HandshakeGuard`). */
export class LinkError extends Error {
  readonly kind: 'auth' | 'protocol' | 'tamper' | 'size';

  constructor(kind: LinkError['kind'], message: string) {
    super(message);
    this.name = 'LinkError';
    this.kind = kind;
  }
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const text = (s: string) => encoder.encode(s);

function pairingKey(secret: string): Uint8Array {
  const normalized = normalizePairingSecret(secret);
  if (!normalized) throw new LinkError('protocol', 'Not a pairing secret.');
  return hkdf(sha256, text(normalized.replace(/-/g, '')), text('onigi-link v1'), text('pairing'), 32);
}

/** The message number as a 12-byte nonce: 4 zero bytes, then 8 bytes big-endian (no BigInt: not sure on Hermes). */
function nonceFor(counter: number): Uint8Array {
  const nonce = new Uint8Array(12);
  const view = new DataView(nonce.buffer);
  view.setUint32(4, Math.floor(counter / 2 ** 32));
  view.setUint32(8, counter >>> 0);
  return nonce;
}

function parseHandshake(frame: Uint8Array): Record<string, unknown> {
  if (frame.length > 1024) throw new LinkError('protocol', 'Handshake frame too large.');
  try {
    const value: unknown = JSON.parse(decoder.decode(frame));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  } catch {
    // Not JSON: refused below.
  }
  throw new LinkError('protocol', 'Not a handshake frame.');
}

function hexField(body: Record<string, unknown>, key: string, bytes: number): Uint8Array {
  const value = body[key];
  if (typeof value !== 'string' || !new RegExp(`^[0-9a-f]{${bytes * 2}}$`).test(value)) {
    throw new LinkError('protocol', `Bad handshake field ${key}.`);
  }
  return hexToBytes(value);
}

/**
 * One connection's state. `receive` takes every incoming frame: during the handshake it returns the reply to
 * send, after it the decrypted message. It throws `LinkError` on anything wrong; the connection must then close.
 */
export class LinkSession {
  private readonly key: Uint8Array;
  private readonly mine: Uint8Array;
  private theirs: Uint8Array | null = null;
  private step: 'start' | 'hello-sent' | 'challenge-sent' | 'proof-sent' | 'ready' = 'start';
  private sendKey: Uint8Array | null = null;
  private receiveKey: Uint8Array | null = null;
  private sent = 0;
  private received = 0;
  readonly role: LinkRole;

  constructor(role: LinkRole, secret: string, random: Random) {
    this.role = role;
    this.key = pairingKey(secret);
    this.mine = random(16);
  }

  get ready(): boolean {
    return this.step === 'ready';
  }

  /** The PC's first frame. */
  hello(): Uint8Array {
    if (this.role !== 'pc' || this.step !== 'start') throw new LinkError('protocol', 'Only the PC says hello, once.');
    this.step = 'hello-sent';
    return this.frame({ t: 'hello', v: VERSION, n: bytesToHex(this.mine) });
  }

  receive(frame: Uint8Array): { reply?: Uint8Array; message?: string } {
    if (frame.length >= MAX_FRAME_BYTES) throw new LinkError('size', 'This message is too large.');
    if (this.step === 'ready') return { message: this.open(frame) };
    const body = parseHandshake(frame);
    if (this.role === 'phone' && this.step === 'start') {
      if (body.t !== 'hello' || body.v !== VERSION) throw new LinkError('protocol', 'Expected hello (version 1).');
      this.theirs = hexField(body, 'n', 16);
      this.step = 'challenge-sent';
      return { reply: this.frame({ t: 'challenge', v: VERSION, n: bytesToHex(this.mine) }) };
    }
    if (this.role === 'pc' && this.step === 'hello-sent') {
      if (body.t !== 'challenge' || body.v !== VERSION) throw new LinkError('protocol', 'Expected a challenge.');
      this.theirs = hexField(body, 'n', 16);
      this.step = 'proof-sent';
      return { reply: this.frame({ t: 'proof', p: bytesToHex(this.proof('pc')) }) };
    }
    if (body.t !== 'proof' || (this.role === 'phone' ? this.step !== 'challenge-sent' : this.step !== 'proof-sent')) {
      throw new LinkError('protocol', 'Unexpected handshake frame.');
    }
    const other: LinkRole = this.role === 'phone' ? 'pc' : 'phone';
    if (!equalBytes(hexField(body, 'p', 32), this.proof(other))) {
      throw new LinkError('auth', 'The other side does not know the pairing secret.');
    }
    this.becomeReady();
    return this.role === 'phone' ? { reply: this.frame({ t: 'proof', p: bytesToHex(this.proof('phone')) }) } : {};
  }

  /** Encrypts a message for the other side (only once ready). */
  seal(message: string): Uint8Array {
    if (!this.sendKey) throw new LinkError('protocol', 'The handshake has not finished.');
    const sealed = gcm(this.sendKey, nonceFor(this.sent)).encrypt(text(message));
    this.sent += 1;
    return sealed;
  }

  private open(frame: Uint8Array): string {
    if (!this.receiveKey) throw new LinkError('protocol', 'The handshake has not finished.');
    let plain: Uint8Array;
    try {
      plain = gcm(this.receiveKey, nonceFor(this.received)).decrypt(frame);
    } catch {
      throw new LinkError('tamper', 'A message was changed, replayed or out of order.');
    }
    this.received += 1;
    return decoder.decode(plain);
  }

  private nonces(): Uint8Array {
    if (!this.theirs) throw new LinkError('protocol', 'No challenge yet.');
    return this.role === 'pc' ? concatBytes(this.mine, this.theirs) : concatBytes(this.theirs, this.mine);
  }

  private proof(of: LinkRole): Uint8Array {
    return hmac(sha256, this.key, concatBytes(text(of), this.nonces()));
  }

  private becomeReady(): void {
    const salt = this.nonces();
    const toPhone = hkdf(sha256, this.key, salt, text('pc->phone'), 32);
    const toPc = hkdf(sha256, this.key, salt, text('phone->pc'), 32);
    this.sendKey = this.role === 'pc' ? toPhone : toPc;
    this.receiveKey = this.role === 'pc' ? toPc : toPhone;
    this.step = 'ready';
  }

  private frame(body: object): Uint8Array {
    return text(JSON.stringify(body));
  }
}

// ---------------------------------------------------------------------------
// Brute force (the phone's listener)
// ---------------------------------------------------------------------------

const PAUSE_AFTER = 5;
const PAUSE_WINDOW_MS = 60_000;
export const PAUSE_MS = 60_000;
const OFF_AFTER = 20;

/**
 * Failed handshakes on the phone: 5 within a minute pause the listener for a minute, 20 since the link was turned
 * on turn it off until the learner turns it on again (10.4).
 */
export class HandshakeGuard {
  private failures: number[] = [];
  private total = 0;
  private pausedUntil = 0;

  fail(now: number): 'ok' | 'pause' | 'off' {
    this.total += 1;
    this.failures = [...this.failures.filter((t) => now - t < PAUSE_WINDOW_MS), now];
    if (this.total >= OFF_AFTER) return 'off';
    if (this.failures.length >= PAUSE_AFTER) {
      this.failures = [];
      this.pausedUntil = now + PAUSE_MS;
      return 'pause';
    }
    return 'ok';
  }

  paused(now: number): boolean {
    return now < this.pausedUntil;
  }
}
