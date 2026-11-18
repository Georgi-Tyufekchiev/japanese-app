import { requireOptionalNativeModule } from 'expo';

import type { TouchKind } from '@/utils/ink';

/** Native side (modules/kanji-input): only in the installed app, never in the tests. */
interface KanjiInputModule {
  startTouchTracking(): Promise<void>;
  touchKind(x: number, y: number): 'pencil' | 'finger' | null;
  recognizeText(uri: string): Promise<string[]>;
}

const native = requireOptionalNativeModule<KanjiInputModule>('KanjiInput');

/** Whether touches can be told apart (Apple Pencil or finger) and text read from images. */
export const hasNativeInput = native !== null;

let pencilSeen = false;

/** Starts watching touches so `touchKind` can answer; a no-op without the module. */
export function startPencilTracking(): void {
  native?.startTouchTracking().catch(() => undefined);
}

/** Pencil or finger for a touch at this page point, or null when unknown (no module, or not found). */
export function touchKind(pageX: number, pageY: number): TouchKind {
  if (!native) return null;
  try {
    const kind = native.touchKind(pageX, pageY);
    if (kind === 'pencil') pencilSeen = true;
    return kind;
  } catch {
    return null;
  }
}

/** Whether Apple Pencil has touched the screen since the app started. */
export function hasSeenPencil(): boolean {
  return pencilSeen;
}

/** The lines of Japanese text in an image file, in reading order (Vision, on the device). */
export async function recognizeText(uri: string): Promise<string[]> {
  if (!native) throw new Error('Reading text from images needs the installed app.');
  return native.recognizeText(uri);
}
