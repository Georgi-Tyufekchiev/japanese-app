/**
 * "The stored settings may have changed" (a restore, a merge, a sync). The app registers what reads them again at
 * start-up (`applyStoredSettings`, app/_layout.tsx), so the code that only announces it loads in Node too.
 */
let listener: (() => Promise<void>) | null = null;

export function onStoredSettingsChanged(read: () => Promise<void>): void {
  listener = read;
}

/** Resolves once they are read again; does nothing before the app has registered. */
export async function announceStoredSettingsChanged(): Promise<void> {
  await listener?.();
}
