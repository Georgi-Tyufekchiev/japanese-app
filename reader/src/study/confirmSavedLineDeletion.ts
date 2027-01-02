import { hasClipFor } from '../clips/clipIndex';

/** Native confirmation dialogs are keyboard and screen reader accessible. Keep the sync and local audio effects explicit. */
export async function confirmSavedLineDeletion(
  key: string,
  hasRecording: (key: string) => Promise<boolean> = hasClipFor,
  confirm: (message: string) => boolean = (message) => window.confirm(message),
): Promise<boolean> {
  const recorded = await hasRecording(key);
  const message = recorded
    ? 'Delete this saved line? The deletion syncs to your other devices, and its PC-only recording will also be deleted.'
    : 'Delete this saved line? The deletion syncs to your other devices.';
  return confirm(message);
}
