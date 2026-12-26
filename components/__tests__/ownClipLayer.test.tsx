// The learner's own video behind a card: silent beside the song, started again when iOS holds it, and gone when the card is.
import { act } from 'react';
import { createRoot } from 'test-renderer';

import { OwnClipLayer } from '@/components/songs/reels/OwnClipLayer';

type Listener = (payload: object) => void;
const mockListeners = new Map<string, Listener>();
const mockPlayer = { play: jest.fn(), pause: jest.fn(), muted: false, loop: false, currentTime: 0, duration: 20, audioMixingMode: 'auto' };
jest.mock('expo', () => ({
  requireOptionalNativeModule: () => ({}),
  useEventListener: (_player: unknown, name: string, listener: Listener) => void mockListeners.set(name, listener),
}));
jest.mock('expo-video', () => {
  const { useState } = jest.requireActual('react') as typeof import('react');
  return {
    VideoView: 'VideoView',
    useVideoPlayer: (_source: string, setup: (p: object) => void) =>
      useState(() => {
        setup(mockPlayer);
        return mockPlayer;
      })[0],
  };
});
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const frame = { x: 0, y: 0, width: 393, height: 699 };
const props = { frame, playing: true, loop: true, onShown: jest.fn(), onFailed: jest.fn() };
const a = { id: 'a', file: 'file:///a.mp4' };
const say = (name: string, payload: object = {}) => act(async () => mockListeners.get(name)?.(payload));
let root: ReturnType<typeof createRoot>;
const show = (over: object = {}) => act(async () => root.render(<OwnClipLayer {...props} clip={a} {...over} />));

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockPlayer.currentTime = 0;
  root = createRoot();
  await show();
});
afterEach(async () => {
  await act(async () => root.unmount());
  jest.useRealTimers();
});

it('is silent, never takes the sound from the song, and shows once it moves', async () => {
  expect(mockPlayer).toMatchObject({ muted: true, audioMixingMode: 'mixWithOthers', loop: true });
  expect(props.onShown).not.toHaveBeenCalled();
  await say('timeUpdate', { currentTime: 0.3 });
  expect(props.onShown).toHaveBeenLastCalledWith('a');
});

it('pauses with the learner; held by iOS it is started again, three times at most', async () => {
  mockPlayer.play.mockClear();
  for (let i = 0; i < 5; i++) {
    await say('playingChange', { isPlaying: false });
    await act(async () => jest.advanceTimersByTime(1000));
  }
  expect(mockPlayer.play).toHaveBeenCalledTimes(3);
  await show({ playing: false });
  expect(mockPlayer.pause).toHaveBeenCalled();
  mockPlayer.play.mockClear();
  await say('playingChange', { isPlaying: false });
  await act(async () => jest.advanceTimersByTime(1000));
  expect(mockPlayer.play).not.toHaveBeenCalled();
});

it('goes on where it was when its card comes back, and says when nothing shows or it cannot play', async () => {
  await say('timeUpdate', { currentTime: 7 });
  await show({ clip: { id: 'b', file: 'file:///b.mp4' } });
  expect(props.onShown).toHaveBeenLastCalledWith(null);
  expect(mockPlayer.currentTime).toBe(0);
  await show();
  expect(mockPlayer.currentTime).toBe(7);
  await say('statusChange', { status: 'error' });
  expect(props.onFailed).toHaveBeenCalledWith('a');
});
