/**
 * The speed a line's clip plays at (docs/pc-reader.md 4.7): full, three quarters or half, the voice kept at its own
 * pitch (`stretch.ts`). One choice for this PC, kept in the extension's local storage and carried in the PC file; set
 * beside ▶ in Study, used there and by ▶ in the overlay.
 */
export const CLIP_SPEED_KEY = 'onigi-reader:clip-speed';
export const CLIP_SPEEDS = [1, 0.75, 0.5] as const;
export type ClipSpeed = (typeof CLIP_SPEEDS)[number];

/** The kept value; anything else is full speed. */
export const readClipSpeed = (value: unknown): ClipSpeed => (CLIP_SPEEDS as readonly unknown[]).includes(value) ? (value as ClipSpeed) : 1;

/** The next speed, for the button that cycles them. */
export const nextClipSpeed = (speed: ClipSpeed): ClipSpeed => CLIP_SPEEDS[(CLIP_SPEEDS.indexOf(speed) + 1) % CLIP_SPEEDS.length];

/** "1×", "0.75×", "0.5×". */
export const clipSpeedLabel = (speed: ClipSpeed): string => `${speed}×`;
