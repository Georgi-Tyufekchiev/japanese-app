/**
 * The home Wi-Fi link between KanjiApp and Onigi Reader (docs/pc-reader.md 5.4, 10.4). No pairing: it is the
 * learner's own home network (the learner's choice, 2 November 2026). Each frame is one `LinkMessage`
 * (services/db/syncCompat.ts) as UTF-8 JSON; both sides only talk to addresses on the home network.
 */

export const LINK_PORT = 8765;
/** A frame this size or larger is refused before it is read. */
export const MAX_FRAME_BYTES = 50 * 1024 * 1024;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const encodeFrame = (text: string): Uint8Array => encoder.encode(text);

export function decodeFrame(frame: Uint8Array): string {
  if (frame.length >= MAX_FRAME_BYTES) throw new Error('This message is too large.');
  return decoder.decode(frame);
}

/** The reader connects only to the home network: private IPv4 ranges and `.local` names. */
export function isPrivateHost(host: string): boolean {
  const name = host.trim().toLowerCase();
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.local$/.test(name)) return true;
  const parts = name.split('.');
  // No leading zeros: a browser reads "010" as octal (8), so "010.1.2.3" would pass as 10.x and reach 8.1.2.3.
  if (parts.length !== 4 || parts.some((p) => !/^(0|[1-9]\d{0,2})$/.test(p) || Number(p) > 255)) return false;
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
