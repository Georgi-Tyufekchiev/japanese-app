import { describe, expect, it, vi } from 'vitest';

import { confirmSavedLineDeletion } from '../confirmSavedLineDeletion';

describe('saved line deletion confirmation', () => {
  it('explains synced deletion and PC recording removal, and returns the choice', async () => {
    const confirm = vi.fn(() => true);

    await expect(confirmSavedLineDeletion('line-1', async () => true, confirm)).resolves.toBe(true);

    expect(confirm).toHaveBeenCalledWith(
      'Delete this saved line? The deletion syncs to your other devices, and its PC-only recording will also be deleted.',
    );
  });

  it('explains synced deletion when there is no recording, and preserves cancel', async () => {
    const confirm = vi.fn(() => false);

    await expect(confirmSavedLineDeletion('line-2', async () => false, confirm)).resolves.toBe(false);

    expect(confirm).toHaveBeenCalledWith('Delete this saved line? The deletion syncs to your other devices.');
  });
});
