import { describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

import { clampShare, PANEL_SHARE_DEFAULT, PANEL_SHARE_MAX, PANEL_SHARE_MIN, shareFromPointer, shareWidth } from '../panelWidth';

describe('the panels’ width', () => {
  it('starts at 30% and is kept between 20% and 50%', () => {
    expect(PANEL_SHARE_DEFAULT).toBe(0.3);
    expect(clampShare(0.1)).toBe(PANEL_SHARE_MIN);
    expect(clampShare(0.8)).toBe(PANEL_SHARE_MAX);
    expect(clampShare(0.333333)).toBe(0.333);
    expect(clampShare('wide')).toBe(PANEL_SHARE_DEFAULT);
    expect(clampShare(NaN)).toBe(PANEL_SHARE_DEFAULT);
  });

  it('follows the pointer from the panel’s right edge, and clamps a drag past either end', () => {
    // A 2560 px window, the panel's right edge at its edge: the pointer at 1792 is 768 px from it, 30%.
    expect(shareFromPointer(1792, 2560, 2560)).toBe(0.3);
    expect(shareFromPointer(2400, 2560, 2560)).toBe(PANEL_SHARE_MIN);
    expect(shareFromPointer(100, 2560, 2560)).toBe(PANEL_SHARE_MAX);
    // A side column with 24 px of padding keeps the handle under the pointer.
    expect(shareFromPointer(1792, 2536, 2560, 24)).toBe(0.3);
    expect(shareFromPointer(0, 0, 0)).toBe(PANEL_SHARE_DEFAULT);
  });

  it('is written as vw for CSS outside a shadow root', () => {
    expect(shareWidth(0.3)).toBe('30vw');
    expect(shareWidth(0.325)).toBe('32.5vw');
  });
});
