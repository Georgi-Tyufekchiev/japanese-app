import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({ browser: {} }));

const keepClip = vi.fn();
const mineLine = vi.fn();
vi.mock('../../clips/recorder', () => ({ keepClip: (...args: unknown[]) => keepClip(...args) }));
vi.mock('../lineId', () => ({ mineId: (cueIndex: number) => `youtube:v:${cueIndex}` }));
vi.mock('../save', () => ({
  mineLine: (cueIndex: number) => mineLine(cueIndex),
  minedKeysHere: async () => new Set<string>(),
  minedLineKey: () => null,
  unmineLine: async () => undefined,
}));

import { mineCue } from '../mine';
import { useOverlay } from '../store';

describe('mining a line (＋ or X)', () => {
  beforeEach(() => {
    keepClip.mockClear();
    mineLine.mockReset();
    useOverlay.setState({ mined: {}, minedNote: null });
  });

  it('keeps the sound of a line it saved', async () => {
    mineLine.mockResolvedValue({ key: 'k1', created: true });
    expect(await mineCue(1)).toBe(true);
    expect(keepClip).toHaveBeenCalledWith(1, 'k1');
    expect(useOverlay.getState().minedNote).toEqual({ id: 'youtube:v:1', key: 'k1' });
  });

  it('leaves the clip of a line saved before as it is', async () => {
    mineLine.mockResolvedValue({ key: 'k2', created: false });
    expect(await mineCue(2)).toBe(true);
    expect(keepClip).not.toHaveBeenCalled();
    expect(useOverlay.getState().mined).toEqual({ 'youtube:v:2': 'k2' });
    expect(useOverlay.getState().minedNote).toBeNull();
  });
});
