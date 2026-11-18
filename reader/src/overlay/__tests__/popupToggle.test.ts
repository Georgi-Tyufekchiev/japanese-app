import { describe, expect, it } from 'vitest';
import { clickWord, closeMove, isWordPress, markWordPress } from '../popupToggle';

const a = { cue: 1, piece: 2 };
const b = { cue: 1, piece: 3 };

describe('a click on a word', () => {
  it('opens the popup and pauses a playing video', () => {
    expect(clickWord(null, a, true, false)).toEqual({ popup: a, video: 'pause', pausedForPopup: true });
  });
  it('opens without touching a video that was already paused', () => {
    expect(clickWord(null, a, false, false)).toEqual({ popup: a, video: 'none', pausedForPopup: false });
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
  it('knows which pointer press landed on a word', () => {
    markWordPress(42);
    expect(isWordPress(42)).toBe(true);
    expect(isWordPress(43)).toBe(false);
  });
});
