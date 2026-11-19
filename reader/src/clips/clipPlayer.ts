import { apiClient } from '../db/apiClient';
import { fromBase64 } from './base64';
import { openClipDirectory, readClip } from './clipStore';

/**
 * Plays a saved line's clip (docs/pc-reader.md 4.7). Decoded and played through Web Audio rather than an <audio>
 * element, so a site's media policy (a content security policy that names what a page may play) cannot stop it in the
 * overlay. One clip at a time: a new one stops the one playing.
 */
let context: AudioContext | null = null;
let playing: AudioBufferSourceNode | null = null;

export function stopClip(): void {
  try {
    playing?.stop();
  } catch {
    // Already ended.
  }
  playing = null;
}

/** Plays the bytes of a WebM / Opus clip. Rejects when they cannot be decoded. */
export async function playClipBytes(bytes: Uint8Array): Promise<void> {
  stopClip();
  context ??= new AudioContext();
  await context.resume();
  const buffer = await context.decodeAudioData(bytes.slice().buffer);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.onended = () => {
    if (playing === source) playing = null;
  };
  playing = source;
  source.start();
}

/** A clip read straight from this extension's file system: for extension pages (Study). */
export async function loadClipHere(key: string): Promise<Uint8Array | null> {
  try {
    return await readClip(await openClipDirectory(), key);
  } catch {
    return null;
  }
}

const api = apiClient();

/** A clip asked of the extension's database page: for the overlay on a site, whose page cannot see this file system. */
export async function loadClipThroughApi(key: string): Promise<Uint8Array | null> {
  try {
    const data = await api({ call: 'getClip', key });
    return data ? fromBase64(data) : null;
  } catch {
    return null;
  }
}
