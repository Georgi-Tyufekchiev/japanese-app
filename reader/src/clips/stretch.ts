/**
 * A clip played slower without its voice going deeper (docs/pc-reader.md 4.7, replay speed): WSOLA, a time-stretch
 * that lays short windowed pieces of the sound at a new spacing, each piece chosen within 10 ms of where it should be
 * so its waveform lines up with the one before (no warble). Web Audio's own `playbackRate` would lower the pitch, and an
 * <audio> element (which keeps it) may be refused by a site's media policy in the overlay. Pure, so it is tested
 * without audio.
 *
 * `rate` is the speed: 0.75 plays the clip in 4/3 of its time. The same positions serve every channel, so stereo stays
 * in phase.
 */
export function stretchChannels(channels: readonly Float32Array[], rate: number, sampleRate: number): Float32Array<ArrayBuffer>[] {
  const input = channels[0];
  if (!input || rate === 1 || !(rate > 0) || input.length === 0) return channels.map((c) => c.slice());
  // 40 ms pieces overlapping by half: a periodic Hann window at that spacing sums to exactly 1.
  const size = 2 * Math.max(16, Math.round((sampleRate * 0.04) / 2));
  const hop = size / 2;
  const tolerance = Math.max(2, Math.round(sampleRate * 0.01));
  const window = new Float32Array(size);
  for (let i = 0; i < size; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size);
  // The positions are chosen on the channels mixed, so a sound in one channel only still lines up.
  const mix = channels.length === 1 ? input : mixDown(channels);
  const length = input.length;
  const outLength = Math.ceil(length / rate);
  const outs = channels.map(() => new Float32Array(outLength + size));
  let previous = 0;
  for (let k = 0; k * hop < outLength; k++) {
    const nominal = Math.round(k * hop * rate);
    const position = k === 0 ? 0 : bestMatch(mix, nominal, previous + hop, hop, tolerance);
    const at = k * hop;
    channels.forEach((channel, c) => {
      const out = outs[c];
      for (let i = 0; i < size; i++) {
        const j = position + i;
        if (j >= 0 && j < length) out[at + i] += channel[j] * window[i];
      }
    });
    previous = position;
  }
  return outs.map((out) => out.slice(0, outLength));
}

function mixDown(channels: readonly Float32Array[]): Float32Array {
  const mix = new Float32Array(channels[0].length);
  for (const channel of channels) for (let i = 0; i < mix.length; i++) mix[i] += channel[i] / channels.length;
  return mix;
}

/**
 * The start near `nominal` (within `tolerance`) whose sound best continues the piece laid before: the normalised
 * correlation of its first `overlap` samples with those that followed the previous piece (`natural`). Every second
 * offset and every fourth sample, which is plenty at speech frequencies and keeps a 20 s clip quick.
 */
function bestMatch(mix: Float32Array, nominal: number, natural: number, overlap: number, tolerance: number): number {
  let best = nominal;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let offset = -tolerance; offset <= tolerance; offset += 2) {
    const start = nominal + offset;
    if (start < 0 || start >= mix.length) continue;
    let sum = 0;
    let energy = 1e-9;
    for (let i = 0; i < overlap; i += 4) {
      const a = mix[start + i] ?? 0;
      const b = mix[natural + i] ?? 0;
      sum += a * b;
      energy += a * a;
    }
    const score = sum / Math.sqrt(energy);
    if (score > bestScore) {
      bestScore = score;
      best = start;
    }
  }
  return best;
}
