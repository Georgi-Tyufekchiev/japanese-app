/**
 * How loud a clip plays (docs/pc-reader.md 4.7). `captureStream()` takes the video's sound before the site's volume
 * slider, so a clip came out at full level however low the learner had YouTube; songs, mastered loud, most of all. The
 * clip is brought to one moderate level instead: its loudness (the root mean square of its louder half, so the pauses
 * around a line don't count) set to `TARGET_RMS`, and never so much that a peak passes `MAX_PEAK`. Pure, so it is
 * tested without audio.
 */
export const TARGET_RMS = 0.05;
export const MAX_PEAK = 0.5;

/** The gain to play a clip at (1 for silence). */
export function clipGain(channels: readonly Float32Array[]): number {
  const length = channels[0]?.length ?? 0;
  if (length === 0) return 1;
  // Loudness in blocks of 512 samples (about 10 ms); the louder half of the blocks is the line itself.
  const block = 512;
  const energies: number[] = [];
  let peak = 0;
  for (let start = 0; start < length; start += block) {
    let sum = 0;
    let count = 0;
    for (const channel of channels)
      for (let i = start; i < Math.min(length, start + block); i++) {
        const v = channel[i];
        sum += v * v;
        count++;
        if (Math.abs(v) > peak) peak = Math.abs(v);
      }
    energies.push(sum / Math.max(1, count));
  }
  energies.sort((a, b) => b - a);
  const loud = energies.slice(0, Math.max(1, Math.ceil(energies.length / 2)));
  const rms = Math.sqrt(loud.reduce((s, e) => s + e, 0) / loud.length);
  if (rms < 1e-5 || peak === 0) return 1;
  return Math.min(TARGET_RMS / rms, MAX_PEAK / peak);
}
