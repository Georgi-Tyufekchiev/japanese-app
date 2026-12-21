const mockPlayers: { source: unknown; volume: number; play: jest.Mock; seekTo: jest.Mock; remove: jest.Mock }[] = [];
let mockThrowOnCreate = false;

jest.mock('expo-audio', () => ({
  createAudioPlayer: (source: unknown) => {
    if (mockThrowOnCreate) throw new Error('no native module');
    const player = { source, volume: 1, play: jest.fn(), seekTo: jest.fn(() => Promise.resolve()), remove: jest.fn() };
    mockPlayers.push(player);
    return player;
  },
}));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Success: 'success', Error: 'error' },
}));
const mockEnsureAudioMode = jest.fn(() => Promise.resolve());
jest.mock('@/utils/speech', () => ({ ensureAudioMode: () => mockEnsureAudioMode() }));

import * as Haptics from 'expo-haptics';

import {
  hitSoundName,
  playClear,
  playEcho,
  playHit,
  playMiss,
  playTick,
  prepareSfx,
  releaseSfx,
  setHapticsEnabled,
  setSfxEnabled,
  SFX_VOLUME,
} from '../sfx';

const played = () => mockPlayers.filter((p) => p.play.mock.calls.length > 0);

describe('sfx', () => {
  beforeEach(() => {
    releaseSfx();
    mockPlayers.length = 0;
    mockThrowOnCreate = false;
    setSfxEnabled(true);
    setHapticsEnabled(true);
    jest.clearAllMocks();
  });

  it('maps the combo to a hit file, clamped 1-10, and fever to its own', () => {
    expect(hitSoundName(1, false)).toBe('hit-1');
    expect(hitSoundName(7, false)).toBe('hit-7');
    expect(hitSoundName(10, false)).toBe('hit-10');
    expect(hitSoundName(25, false)).toBe('hit-10');
    expect(hitSoundName(0, false)).toBe('hit-1');
    expect(hitSoundName(-3, false)).toBe('hit-1');
    expect(hitSoundName(NaN, false)).toBe('hit-1');
    expect(hitSoundName(12, true)).toBe('hit-fever');
  });

  it('plays the chosen tone, quietly, from the start', () => {
    playHit(3, false);
    expect(played()).toHaveLength(1);
    const [player] = played();
    expect(player.volume).toBe(SFX_VOLUME);
    expect(player.seekTo).toHaveBeenCalledWith(0);
    // three combo steps are three different files
    playHit(4, false);
    playHit(4, true);
    // players are made in file order: hit-1 ... hit-10 (0-9), hit-fever (10), miss (11)...
    expect(mockPlayers.map((p) => p.play.mock.calls.length > 0)).toEqual([
      false, false, true, true, false, false, false, false, false, false, true, false, false, false, false, false,
    ]);
  });

  it('plays nothing when sound is off, but still buzzes unless haptics are off too', () => {
    setSfxEnabled(false);
    playHit(1, false);
    playMiss();
    playClear();
    playTick(true);
    playEcho();
    expect(played()).toHaveLength(0);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(2);
    setHapticsEnabled(false);
    playHit(1, false);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  });

  it('buzzes: light on a hit, error on a miss, success on a clear, none on a tick', () => {
    playHit(1, false);
    playMiss();
    playClear();
    playTick(false);
    playTick(true);
    playEcho();
    expect(Haptics.impactAsync).toHaveBeenCalledWith('light');
    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(1, 'error');
    expect(Haptics.notificationAsync).toHaveBeenNthCalledWith(2, 'success');
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(2);
  });

  it('never throws, with players that fail, a missing native module or haptics that fail', async () => {
    mockThrowOnCreate = true;
    expect(() => {
      prepareSfx();
      playHit(2, false);
      playMiss();
      playClear();
      playTick(true);
      playEcho();
      releaseSfx();
    }).not.toThrow();
    mockThrowOnCreate = false;
    (Haptics.impactAsync as jest.Mock).mockImplementationOnce(() => {
      throw new Error('no engine');
    });
    (Haptics.notificationAsync as jest.Mock).mockImplementationOnce(() => Promise.reject(new Error('no engine')));
    expect(() => {
      playHit(1, false);
      playMiss();
    }).not.toThrow();
    await Promise.resolve();
  });

  it('prepares the audio session once and frees the players on release', async () => {
    prepareSfx();
    await new Promise((r) => setTimeout(r, 0));
    expect(mockEnsureAudioMode).toHaveBeenCalledTimes(1);
    expect(mockPlayers.length).toBe(16);
    releaseSfx();
    expect(mockPlayers.every((p) => p.remove.mock.calls.length === 1)).toBe(true);
    playTick(false);
    expect(played()).toHaveLength(1);
  });
});
