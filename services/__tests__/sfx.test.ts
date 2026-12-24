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
  playClear,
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

  it('plays the one hit tone, quietly, from the start', () => {
    playHit();
    playHit();
    expect(played()).toHaveLength(1);
    const [player] = played();
    expect(player.volume).toBe(SFX_VOLUME);
    expect(player.seekTo).toHaveBeenCalledWith(0);
    expect(player.play).toHaveBeenCalledTimes(2);
  });

  it('plays nothing when sound is off, but still buzzes unless haptics are off too', () => {
    setSfxEnabled(false);
    playHit();
    playMiss();
    playClear();
    playTick(true);
    expect(played()).toHaveLength(0);
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.notificationAsync).toHaveBeenCalledTimes(2);
    setHapticsEnabled(false);
    playHit();
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  });

  it('buzzes: light on a hit, error on a miss, success on a clear, none on a tick', () => {
    playHit();
    playMiss();
    playClear();
    playTick(false);
    playTick(true);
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
      playHit();
      playMiss();
      playClear();
      playTick(true);
        releaseSfx();
    }).not.toThrow();
    mockThrowOnCreate = false;
    (Haptics.impactAsync as jest.Mock).mockImplementationOnce(() => {
      throw new Error('no engine');
    });
    (Haptics.notificationAsync as jest.Mock).mockImplementationOnce(() => Promise.reject(new Error('no engine')));
    expect(() => {
      playHit();
      playMiss();
    }).not.toThrow();
    await Promise.resolve();
  });

  it('prepares the audio session once and frees the players on release', async () => {
    prepareSfx();
    await new Promise((r) => setTimeout(r, 0));
    expect(mockEnsureAudioMode).toHaveBeenCalledTimes(1);
    expect(mockPlayers.length).toBe(5);
    releaseSfx();
    expect(mockPlayers.every((p) => p.remove.mock.calls.length === 1)).toBe(true);
    playTick(false);
    expect(played()).toHaveLength(1);
  });
});
