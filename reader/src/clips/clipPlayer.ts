import { openClipDirectory, readClip } from './clipStore';
import { clipGain } from './level';
import { stretchChannels } from './stretch';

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

/**
 * Plays the bytes of a WebM / Opus clip, at `speed` (1 as recorded; slower keeps the voice's pitch, `stretch.ts`).
 * Rejects when they cannot be decoded.
 */
export async function playClipBytes(bytes: Uint8Array, speed = 1): Promise<void> {
  stopClip();
  context ??= new AudioContext();
  await context.resume();
  const decoded = await context.decodeAudioData(bytes.slice().buffer);
  let buffer = decoded;
  if (speed !== 1) {
    const channels = Array.from({ length: decoded.numberOfChannels }, (_, c) => decoded.getChannelData(c));
    const stretched = stretchChannels(channels, speed, decoded.sampleRate);
    buffer = context.createBuffer(stretched.length, stretched[0].length, decoded.sampleRate);
    stretched.forEach((data, c) => buffer.copyToChannel(data, c));
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  // At one moderate level, not the full level the capture took it at (`level.ts`).
  const gain = context.createGain();
  gain.gain.value = clipGain(Array.from({ length: decoded.numberOfChannels }, (_, c) => decoded.getChannelData(c)));
  source.connect(gain).connect(context.destination);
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
