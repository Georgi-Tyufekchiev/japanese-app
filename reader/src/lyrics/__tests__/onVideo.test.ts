import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import { readPreference } from '../../data/pcFile';
import { lineOnVideoShown, LYRICS_ON_VIDEO_KEY, readLineOnVideo } from '../onVideo';

const base = { song: { source: 'lrclib' as const }, timing: 'Line' as const, preference: true, fullPanelShown: false };

describe('the line over the video for lyrics', () => {
  it('shows for lyrics with line or word timing', () => {
    expect(lineOnVideoShown(base)).toBe(true);
    expect(lineOnVideoShown({ ...base, timing: 'Word' })).toBe(true);
    expect(lineOnVideoShown({ ...base, song: { source: 'file' } })).toBe(true);
  });
  it('shows nothing for lyrics with no times, no lyrics, Apple Music, or when it is turned off', () => {
    expect(lineOnVideoShown({ ...base, timing: 'None' })).toBe(false);
    expect(lineOnVideoShown({ ...base, song: null })).toBe(false);
    expect(lineOnVideoShown({ ...base, song: { source: 'apple' } })).toBe(false);
    expect(lineOnVideoShown({ ...base, preference: false })).toBe(false);
  });
  it('gives way to the large full-screen lyrics', () => {
    expect(lineOnVideoShown({ ...base, fullPanelShown: true })).toBe(false);
  });
  it('is on unless the kept value says false', () => {
    expect(readLineOnVideo(undefined)).toBe(true);
    expect(readLineOnVideo('no')).toBe(true);
    expect(readLineOnVideo(false)).toBe(false);
    expect(readLineOnVideo(true)).toBe(true);
  });
  it('is carried in the PC file as a boolean preference', () => {
    expect(readPreference(LYRICS_ON_VIDEO_KEY, false)).toBe(false);
    expect(readPreference(LYRICS_ON_VIDEO_KEY, true)).toBe(true);
    expect(readPreference(LYRICS_ON_VIDEO_KEY, 'off')).toBeUndefined();
  });
});
