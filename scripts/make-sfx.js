/**
 * Synthesises the gap game's sounds (docs/songs.md 12) into assets/sfx/*.wav: 16-bit mono 44.1 kHz, short, gentle
 * envelopes, peak about -12 dBFS. A port of the WebAudio tones in prototypes/songs/c-game.js (tone, soundHit,
 * soundMiss, soundClear, soundTick, soundEcho) and hitFrequency in c-gaps.js. Plain Node, no packages:
 *   npm run sfx:build
 * The WAVs are committed; run this only to change a tone.
 */
const fs = require('fs');
const path = require('path');

const RATE = 44100;
const PEAK = Math.pow(10, -12 / 20); // -12 dBFS
const FLOOR = 0.0001;
const OUT_DIR = path.join(__dirname, '..', 'assets', 'sfx');

const PENTATONIC = [0, 2, 4, 7, 9];

/** Hz of the hit tone: steps up a major pentatonic scale with the combo (1-10), two octaves at most. */
function hitFrequency(combo) {
  const n = Math.min(Math.max((combo || 1) - 1, 0), 9);
  const semis = PENTATONIC[n % 5] + 12 * Math.floor(n / 5);
  return 261.63 * Math.pow(2, semis / 12);
}

const wave = {
  sine: (p) => Math.sin(2 * Math.PI * p),
  triangle: (p) => (2 / Math.PI) * Math.asin(Math.sin(2 * Math.PI * p)),
};

/** Adds one tone into the buffer: exponential 10 ms attack from -80 dB, exponential decay to -80 dB at `dur`. */
function tone(buf, freq, delay, dur, type, peak, endFreq) {
  const start = Math.round(delay * RATE);
  const n = Math.round(dur * RATE);
  const attack = 0.01;
  let phase = 0;
  for (let i = 0; i < n && start + i < buf.length; i++) {
    const t = i / RATE;
    const f = endFreq ? freq * Math.pow(endFreq / freq, t / dur) : freq;
    phase += f / RATE;
    const g = t < attack
      ? FLOOR * Math.pow(peak / FLOOR, t / attack)
      : peak * Math.pow(FLOOR / peak, (t - attack) / (dur - attack));
    // a few samples of linear fade at the very end so the file never ends on a step
    const tail = Math.min(1, (n - 1 - i) / 64);
    buf[start + i] += wave[type](phase % 1) * g * tail;
  }
}

function render(length, build) {
  const buf = new Float64Array(Math.round(length * RATE));
  build((...args) => tone(buf, ...args));
  let max = 0;
  for (const v of buf) max = Math.max(max, Math.abs(v));
  const scale = max > 0 ? PEAK / max : 1;
  return buf.map((v) => v * scale);
}

function toWav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); // PCM
  head.writeUInt16LE(1, 22); // mono
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}

const sounds = {};

for (let combo = 1; combo <= 10; combo++) {
  sounds[`hit-${combo}`] = render(0.3, (t) => {
    const f = hitFrequency(combo);
    t(f, 0, 0.16, 'sine', 1);
    t(f * 2, 0, 0.1, 'sine', 0.25);
  });
}
// Fever (combo 10 and over): brighter, a triangle on top and a short high sparkle after
sounds['hit-fever'] = render(0.3, (t) => {
  const f = hitFrequency(10);
  t(f, 0, 0.16, 'sine', 1);
  t(f * 2, 0, 0.1, 'sine', 0.25);
  t(f * 3, 0, 0.14, 'triangle', 0.4);
  t(f * 4, 0.05, 0.12, 'sine', 0.3);
  t(f * 6, 0.1, 0.09, 'sine', 0.18);
});
sounds.miss = render(0.3, (t) => t(110, 0, 0.22, 'triangle', 0.9, 70));
sounds.clear = render(0.4, (t) => {
  [0, 4, 7].forEach((semi, n) => t(523.25 * Math.pow(2, semi / 12), n * 0.075, 0.2, 'sine', 0.8));
});
sounds.tick = render(0.2, (t) => t(440, 0, 0.12, 'sine', 0.7));
sounds.go = render(0.3, (t) => t(880, 0, 0.22, 'sine', 0.7));
sounds.echo = render(0.2, (t) => {
  t(1046.5, 0, 0.09, 'sine', 0.45);
  t(1568, 0.06, 0.12, 'sine', 0.3);
});

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const [name, samples] of Object.entries(sounds)) {
  fs.writeFileSync(path.join(OUT_DIR, `${name}.wav`), toWav(samples));
}
console.log(`wrote ${Object.keys(sounds).length} files to ${OUT_DIR}`);
