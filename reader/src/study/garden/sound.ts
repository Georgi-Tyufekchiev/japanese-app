import { useEffect, useRef } from 'react';

import type { Season } from '@/utils/garden';

import type { TimeOfDay, Weather } from './life';

/**
 * The garden's sound (docs/pc-garden.md 5): off by default, a 🔈 in the header, remembered per PC. Everything is synthesized
 * with the Web Audio API (no files): the bamboo fountain's clack, a wind chime, rain, crickets on a warm night, a purr.
 * Quiet on purpose; it never plays unless the learner turned it on, and stops when the garden is closed.
 */
export interface GardenAudio {
  clack(): void;
  chime(): void;
  purr(): void;
  /** The hanko pressed into the postcard: a soft thump on paper. */
  stamp(): void;
  /** A page of the stamp book turning. */
  page(): void;
  rain(on: boolean): void;
  crickets(on: boolean): void;
  close(): void;
}

const KEY = 'onigi.garden.sound';

export function loadSound(): boolean {
  try {
    return localStorage.getItem(KEY) === 'on';
  } catch {
    return false;
  }
}

export function saveSound(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {
    // Not remembered; it simply starts off next time.
  }
}

export function createGardenAudio(): GardenAudio | null {
  const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  const ctx = new Ctx();
  const master = ctx.createGain();
  master.gain.value = 0.7;
  master.connect(ctx.destination);
  // A page that restored "on" has had no click yet: the browser keeps the audio suspended until the first one.
  const resume = () => void ctx.resume();
  resume();
  window.addEventListener('pointerdown', resume, { once: true });

  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const env = (gain: GainNode, peak: number, attack: number, decay: number) => {
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  };

  let rainNode: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  let cricketNode: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;
  const fade = (gain: GainNode, to: number) => gain.gain.linearRampToValueAtTime(to, ctx.currentTime + 1.5);

  return {
    clack() {
      // A short knock of bamboo on stone: a burst of band-passed noise and a low "tok".
      const burst = ctx.createBufferSource();
      burst.buffer = noise;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 1700;
      band.Q.value = 2.5;
      const g = ctx.createGain();
      env(g, 0.35, 0.004, 0.09);
      burst.connect(band).connect(g).connect(master);
      burst.start(ctx.currentTime, Math.random());
      burst.stop(ctx.currentTime + 0.14);
      const tok = ctx.createOscillator();
      tok.frequency.value = 430;
      const tg = ctx.createGain();
      env(tg, 0.22, 0.003, 0.12);
      tok.connect(tg).connect(master);
      tok.start();
      tok.stop(ctx.currentTime + 0.18);
    },
    stamp() {
      // A low thump (a seal pressed on a pad of paper) and a short dull rub of noise.
      const thump = ctx.createOscillator();
      thump.frequency.setValueAtTime(140, ctx.currentTime);
      thump.frequency.exponentialRampToValueAtTime(48, ctx.currentTime + 0.12);
      const tg = ctx.createGain();
      env(tg, 0.5, 0.004, 0.2);
      thump.connect(tg).connect(master);
      thump.start();
      thump.stop(ctx.currentTime + 0.3);
      const rub = ctx.createBufferSource();
      rub.buffer = noise;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 500;
      const rg = ctx.createGain();
      env(rg, 0.18, 0.006, 0.09);
      rub.connect(low).connect(rg).connect(master);
      rub.start(ctx.currentTime, Math.random());
      rub.stop(ctx.currentTime + 0.12);
    },
    page() {
      // Paper: a soft rush of high band-passed noise.
      const rush = ctx.createBufferSource();
      rush.buffer = noise;
      const band = ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.value = 3200;
      band.Q.value = 0.7;
      const g = ctx.createGain();
      env(g, 0.14, 0.05, 0.16);
      rush.connect(band).connect(g).connect(master);
      rush.start(ctx.currentTime, Math.random());
      rush.stop(ctx.currentTime + 0.3);
    },
    chime() {
      const base = [2093, 2349, 2637, 3136][Math.floor(Math.random() * 4)];
      for (const [i, ratio] of [1, 1.5].entries()) {
        const osc = ctx.createOscillator();
        osc.frequency.value = base * ratio;
        const g = ctx.createGain();
        env(g, 0.05 / (i + 1), 0.005, 1.8);
        osc.connect(g).connect(master);
        osc.start(ctx.currentTime + i * 0.12);
        osc.stop(ctx.currentTime + 2.2);
      }
    },
    purr() {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 62;
      const low = ctx.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 220;
      const g = ctx.createGain();
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 24;
      const depth = ctx.createGain();
      depth.gain.value = 0.03;
      lfo.connect(depth).connect(g.gain);
      env(g, 0.06, 0.4, 2.2);
      osc.connect(low).connect(g).connect(master);
      osc.start();
      lfo.start();
      osc.stop(ctx.currentTime + 3);
      lfo.stop(ctx.currentTime + 3);
    },
    rain(on) {
      if (on && !rainNode) {
        const src = ctx.createBufferSource();
        src.buffer = noise;
        src.loop = true;
        const hi = ctx.createBiquadFilter();
        hi.type = 'highpass';
        hi.frequency.value = 900;
        const lo = ctx.createBiquadFilter();
        lo.type = 'lowpass';
        lo.frequency.value = 6500;
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        src.connect(hi).connect(lo).connect(gain).connect(master);
        src.start();
        fade(gain, 0.05);
        rainNode = { src, gain };
      } else if (!on && rainNode) {
        const node = rainNode;
        rainNode = null;
        fade(node.gain, 0.0001);
        setTimeout(() => node.src.stop(), 1700);
      }
    },
    crickets(on) {
      if (on && !cricketNode) {
        const osc = ctx.createOscillator();
        osc.frequency.value = 4400;
        const gain = ctx.createGain();
        gain.gain.value = 0;
        const lfo = ctx.createOscillator();
        lfo.type = 'square';
        lfo.frequency.value = 13;
        const depth = ctx.createGain();
        depth.gain.value = 0.007;
        lfo.connect(depth).connect(gain.gain);
        osc.connect(gain).connect(master);
        osc.start();
        lfo.start();
        cricketNode = { osc, lfo, gain };
      } else if (!on && cricketNode) {
        const node = cricketNode;
        cricketNode = null;
        node.osc.stop();
        node.lfo.stop();
      }
    },
    close() {
      window.removeEventListener('pointerdown', resume);
      rainNode?.src.stop();
      cricketNode?.osc.stop();
      cricketNode?.lfo.stop();
      void ctx.close();
    },
  };
}

/**
 * Plays the garden's sound while `on`: rain on a rainy day, crickets on a summer or autumn night, a wind chime now and then on a
 * windy day or once the chime is home. Returns what the drawing calls: the fountain's clack and Tama's purr.
 */
export function useGardenSound({
  on,
  weather,
  time,
  season,
  hasChime,
}: {
  on: boolean;
  weather: Weather;
  time: TimeOfDay;
  season: Season;
  hasChime: boolean;
}): { clack: () => void; purr: () => void; stamp: () => void; page: () => void } {
  const audio = useRef<GardenAudio | null>(null);

  useEffect(() => {
    if (!on) return;
    audio.current = createGardenAudio();
    return () => {
      audio.current?.close();
      audio.current = null;
    };
  }, [on]);

  useEffect(() => {
    audio.current?.rain(on && weather === 'rain');
  }, [on, weather]);

  useEffect(() => {
    audio.current?.crickets(on && time === 'night' && (season === 'summer' || season === 'autumn'));
  }, [on, time, season]);

  useEffect(() => {
    if (!on || (weather !== 'wind' && !hasChime)) return;
    let id = 0;
    const next = () => {
      id = window.setTimeout(() => {
        audio.current?.chime();
        next();
      }, (weather === 'wind' ? 12_000 : 30_000) + Math.random() * 25_000);
    };
    next();
    return () => clearTimeout(id);
  }, [on, weather, hasChime]);

  return {
    clack: () => audio.current?.clack(),
    purr: () => audio.current?.purr(),
    stamp: () => audio.current?.stamp(),
    page: () => audio.current?.page(),
  };
}
