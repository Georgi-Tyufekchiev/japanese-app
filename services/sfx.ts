import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import { ensureAudioMode } from '@/utils/speech';

/**
 * The gap game's sound effects and haptics (docs/songs.md 12). The tones are synthesised by `npm run sfx:build`
 * (assets/sfx/*.wav); they play quietly and mix with the video in the web view (the audio session is set once in
 * `utils/speech.ts` `ensureAudioMode`, `mixWithOthers`). Every call is fire-and-forget and never throws: with no
 * native module (tests) or a failed player the game just goes on silently.
 */

/** Static requires: Metro bundles only what it can see. */
const FILES = {
  'hit-1': require('../assets/sfx/hit-1.wav'),
  'hit-2': require('../assets/sfx/hit-2.wav'),
  'hit-3': require('../assets/sfx/hit-3.wav'),
  'hit-4': require('../assets/sfx/hit-4.wav'),
  'hit-5': require('../assets/sfx/hit-5.wav'),
  'hit-6': require('../assets/sfx/hit-6.wav'),
  'hit-7': require('../assets/sfx/hit-7.wav'),
  'hit-8': require('../assets/sfx/hit-8.wav'),
  'hit-9': require('../assets/sfx/hit-9.wav'),
  'hit-10': require('../assets/sfx/hit-10.wav'),
  'hit-fever': require('../assets/sfx/hit-fever.wav'),
  miss: require('../assets/sfx/miss.wav'),
  clear: require('../assets/sfx/clear.wav'),
  tick: require('../assets/sfx/tick.wav'),
  go: require('../assets/sfx/go.wav'),
  echo: require('../assets/sfx/echo.wav'),
} as const;

export type SfxName = keyof typeof FILES;

/** Low, so the effects sit under the song. */
export const SFX_VOLUME = 0.35;

/** The hit sound for a combo (1-10, clamped; a fever hit has its own brighter one). */
export function hitSoundName(combo: number, fever: boolean): SfxName {
  if (fever) return 'hit-fever';
  const step = Math.min(10, Math.max(1, Math.round(Number.isFinite(combo) ? combo : 1)));
  return `hit-${step}` as SfxName;
}

let soundOn = true;
let hapticsOn = true;
let players: Partial<Record<SfxName, AudioPlayer>> | null = null;

export function setSfxEnabled(on: boolean): void {
  soundOn = on;
}

export function setHapticsEnabled(on: boolean): void {
  hapticsOn = on;
}

function load(): Partial<Record<SfxName, AudioPlayer>> {
  if (players) return players;
  const made: Partial<Record<SfxName, AudioPlayer>> = {};
  for (const name of Object.keys(FILES) as SfxName[]) {
    try {
      // Without keepAudioSessionActive expo-audio deactivates the shared audio session when a tone ends, and that can
      // pause the video in the web view (no play command follows: the game thinks it is running).
      const player = createAudioPlayer(FILES[name], { keepAudioSessionActive: true });
      player.volume = SFX_VOLUME;
      made[name] = player;
    } catch {
      // no player for this one: it stays silent
    }
  }
  players = made;
  return made;
}

/** Sets the audio session and loads the players, so the first effect is not late. Call when the game screen opens. */
export function prepareSfx(): void {
  void (async () => {
    await ensureAudioMode();
    load();
  })().catch(() => undefined);
}

function play(name: SfxName): void {
  if (!soundOn) return;
  try {
    const player = load()[name];
    if (!player) return;
    // the same tone again before it ended starts over
    void Promise.resolve(player.seekTo(0)).catch(() => undefined);
    player.play();
  } catch {
    // never let a sound break the game
  }
}

function buzz(run: () => Promise<void>): void {
  if (!hapticsOn) return;
  try {
    void run().catch(() => undefined);
  } catch {
    // no haptic engine
  }
}

export function playHit(combo: number, fever: boolean): void {
  play(hitSoundName(combo, fever));
  buzz(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

export function playMiss(): void {
  play('miss');
  buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
}

export function playClear(): void {
  play('clear');
  buzz(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}

/** The countdown: a low tick for 3-2-1, the high one for Go. No haptic. */
export function playTick(go: boolean): void {
  play(go ? 'go' : 'tick');
}

export function playEcho(): void {
  play('echo');
}

/** Frees the players (when the game screen closes); the next play loads them again. */
export function releaseSfx(): void {
  const held = players;
  players = null;
  if (!held) return;
  for (const player of Object.values(held)) {
    try {
      player?.remove();
    } catch {
      // already gone
    }
  }
}
