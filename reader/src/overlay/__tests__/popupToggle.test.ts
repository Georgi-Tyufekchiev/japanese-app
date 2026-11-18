import { describe, expect, it } from 'vitest';
import { clickWord, closeMove, pressedOnWord } from '../popupToggle';

const a = { cue: 1, piece: 2 };
const b = { cue: 1, piece: 3 };

describe('a click on a word', () => {
  it('opens the popup and pauses a playing video', () => {
    expect(clickWord(null, a, true, false)).toEqual({ popup: a, video: 'pause', pausedForPopup: true });
  });
  it('opens without touching a video that was already paused', () => {
    expect(clickWord(null, a, false, false)).toEqual({ popup: a, video: 'none', pausedForPopup: false });
  });
  it('treats the same word in the lyrics panel as another place: it switches, it does not close', () => {
    const inPanel = { ...a, place: 'panel' as const };
    expect(clickWord(a, inPanel, false, true)).toEqual({ popup: inPanel, video: 'none', pausedForPopup: true });
    expect(clickWord(inPanel, inPanel, false, true)).toEqual({ popup: null, video: 'play', pausedForPopup: false });
    expect(clickWord({ ...a, place: 'line' }, a, false, true).popup).toBeNull();
  });
  it('closes on the same word and plays on, only if the overlay paused', () => {
    expect(clickWord(a, a, false, true)).toEqual({ popup: null, video: 'play', pausedForPopup: false });
    expect(clickWord(a, a, false, false)).toEqual({ popup: null, video: 'none', pausedForPopup: false });
  });
  it('switches to another word without playing, keeping who paused', () => {
    expect(clickWord(a, b, false, true)).toEqual({ popup: b, video: 'none', pausedForPopup: true });
    expect(clickWord(a, b, false, false)).toEqual({ popup: b, video: 'none', pausedForPopup: false });
  });
  it('closeMove (Esc) plays on only after a pause of its own', () => {
    expect(closeMove(true).video).toBe('play');
    expect(closeMove(false).video).toBe('none');
  });
  it('knows a press that landed on a word, by position', () => {
    const word = { closest: (sel: string) => (sel === '.onigi-token' ? word : null) } as unknown as Element;
    const other = { closest: () => null } as unknown as Element;
    expect(pressedOnWord({ elementFromPoint: () => word }, 1, 1)).toBe(true);
    expect(pressedOnWord({ elementFromPoint: () => other }, 1, 1)).toBe(false);
    expect(pressedOnWord({ elementFromPoint: () => null }, 1, 1)).toBe(false);
    expect(pressedOnWord(null, 1, 1)).toBe(false);
  });
});

describe('the same word clicked twice through openPopup', () => {
  it('opens and pauses, then closes and plays on', async () => {
    const { setPlayer } = await import('../player');
    const { useOverlay } = await import('../store');
    const { openPopup } = await import('../popup');
    let paused = false;
    const calls: string[] = [];
    setPlayer({ paused: () => paused, pause: () => ((paused = true), calls.push('pause')), play: () => ((paused = false), calls.push('play')) } as never);
    openPopup(3, 1);
    expect(useOverlay.getState().popup).toEqual({ cue: 3, piece: 1, place: 'line' });
    openPopup(3, 1);
    expect(useOverlay.getState().popup).toBeNull();
    expect(calls).toEqual(['pause', 'play']);
  });
});
