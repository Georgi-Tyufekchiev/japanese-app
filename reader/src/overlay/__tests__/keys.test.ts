import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({
  browser: {
    storage: { local: { get: async () => ({}), set: async () => undefined } },
    runtime: { sendMessage: async () => null, getManifest: () => ({ version: '0' }) },
  },
}));

// Saving reaches the database: not what is asked about here.
vi.mock('../mine', () => ({ isMined: () => false, mineCue: async () => true }));

import { useOverlay } from '../store';
import { KEY } from '../keyMap';
import { startKeys } from '../keys';
import { setPlayer, type PlayerControls } from '../player';
import { repeatLine } from '../repeat';

const video = { paused: vi.fn(() => false), pause: vi.fn(), play: vi.fn(), seek: vi.fn(), time: () => 1500, source: () => ({ site: 'youtube', kind: 'youtube', videoId: 'v', title: 't', show: null }) } as unknown as PlayerControls;
const cues = [
  { startMs: 1000, endMs: 3000, text: '雨です。' },
  { startMs: 5000, endMs: 7000, text: '行きましょう。' },
];

let press: (key: string, more?: Partial<KeyboardEvent>) => boolean;
let stop: () => void = () => undefined;

beforeEach(() => {
  vi.stubGlobal('window', {});
  vi.stubGlobal('document', { fullscreenElement: null });
  vi.stubGlobal('HTMLElement', class {});
  let listener: (event: unknown) => void = () => undefined;
  startKeys({ addEventListener: (_: unknown, __: unknown, run: (event: unknown) => void) => (listener = run), onInvalidated: (end: () => void) => (stop = end) } as never);
  press = (key, more) => {
    const preventDefault = vi.fn();
    listener({ key, target: null, preventDefault, stopImmediatePropagation: () => undefined, ...more });
    return preventDefault.mock.calls.length > 0;
  };
  setPlayer(video);
  useOverlay.setState({ cues, index: 0, popup: null, explained: null, keysShown: false, savePicker: false, mined: {}, englishTrack: true, panelOpen: false, repeat: null });
});
afterEach(() => {
  stop();
  vi.unstubAllGlobals();
});

const EVERY_KEY = [...'abcdefghijklmnopqrstuvwxyz0123456789[]{}/?+-,. ', 'Escape', 'Enter', 'Backspace', 'Delete', 'Tab', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];

describe('the keys on a video or song', () => {
  it('are A S D E B X (and Esc when something of ours is open), and no others', () => {
    const taken = EVERY_KEY.filter((key) => {
      useOverlay.setState({ popup: null, explained: null, keysShown: false });
      return press(key);
    });
    expect(taken.sort()).toEqual(Object.values(KEY).sort());
    useOverlay.setState({ explained: 0 });
    expect(press('Escape')).toBe(true);
    useOverlay.setState({ keysShown: true });
    expect(press('Escape')).toBe(true);
  });

  it('leaves the site every key with a modifier, while composing, and with no lines', () => {
    for (const more of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }, { isComposing: true }]) for (const key of EVERY_KEY) expect(press(key, more)).toBe(false);
    useOverlay.setState({ cues: [] });
    for (const key of EVERY_KEY) expect(press(key)).toBe(false);
  });
});

describe('"Repeat this line 3 times" (the 鬼 menu)', () => {
  it('plays the line twice more, then lets the video go on', () => {
    vi.useFakeTimers();
    vi.mocked(video.seek).mockClear();
    repeatLine();
    expect(video.seek).toHaveBeenCalledTimes(1);
    for (let i = 0; i < 2; i++) {
      // The line ends.
      useOverlay.setState({ index: -1 });
      vi.advanceTimersByTime(2000);
      useOverlay.setState({ index: 0 });
    }
    expect(video.seek).toHaveBeenCalledTimes(3);
    useOverlay.setState({ index: -1 });
    expect(useOverlay.getState().repeat).toBeNull();
    vi.useRealTimers();
  });
});
