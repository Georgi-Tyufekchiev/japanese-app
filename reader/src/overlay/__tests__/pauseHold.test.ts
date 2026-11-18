import { afterEach, describe, expect, it, vi } from 'vitest';

import { holdPause, isHeld, releasePause } from '../pauseHold';
import { setPlayer, type PlayerControls } from '../player';

function fakeVideo(playing: boolean) {
  const state = { paused: !playing, plays: 0, pauses: 0 };
  const controls: PlayerControls = {
    paused: () => state.paused,
    pause: () => {
      state.paused = true;
      state.pauses += 1;
    },
    play: () => {
      state.paused = false;
      state.plays += 1;
    },
    time: () => 0,
    seek: () => undefined,
    source: () => ({ site: 'test', show: null, videoId: null, title: '' }),
  };
  setPlayer(controls);
  return state;
}

afterEach(() => {
  releasePause('popup');
  releasePause('card');
  setPlayer(null);
  vi.useRealTimers();
});

describe('holding the video paused (the word popup and a line’s card)', () => {
  it('pauses a playing video and plays it on when the last reason goes', () => {
    const video = fakeVideo(true);
    holdPause('card');
    expect(video.paused).toBe(true);
    releasePause('card');
    expect(video.paused).toBe(false);
    expect(isHeld()).toBe(false);
  });

  it('leaves a video the learner had paused alone', () => {
    const video = fakeVideo(false);
    holdPause('card');
    releasePause('card');
    expect(video.paused).toBe(true);
    expect(video.plays).toBe(0);
  });

  it('keeps the video paused while a popup and a card are both open', () => {
    const video = fakeVideo(true);
    holdPause('card');
    holdPause('popup');
    releasePause('popup');
    expect(video.paused).toBe(true);
    releasePause('card');
    expect(video.paused).toBe(false);
    expect(video.pauses).toBe(1);
  });

  it('does not play and pause again when one card replaces another', () => {
    vi.useFakeTimers();
    const video = fakeVideo(true);
    holdPause('card');
    releasePause('card', true);
    holdPause('card');
    vi.runAllTimers();
    expect(video.paused).toBe(true);
    expect(video.plays).toBe(0);
  });
});
