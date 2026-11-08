import { SubtitleError } from './types';

/** Bytes, not characters: a file this big is not a subtitle file (pc-reader.md 10.2). */
export const MAX_FILE_BYTES = 8 * 1024 * 1024;

const SAMPLE = 4096;

/** Full-width Japanese text counts for a decoding, a replacement character or half-width katakana against it. */
function score(text: string): number {
  let points = 0;
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code === 0xfffd) points -= 5;
    else if (code >= 0xff61 && code <= 0xff9f) points -= 2;
    else if ((code >= 0x3040 && code <= 0x30ff) || (code >= 0x4e00 && code <= 0x9fff)) points += 1;
  }
  return points;
}

/** UTF-16 without a byte-order mark: every other byte of ASCII-heavy text is zero, which side says the order. */
function guessUtf16(bytes: Uint8Array): 'utf-16le' | 'utf-16be' | null {
  const n = Math.min(bytes.length, SAMPLE) & ~1;
  if (n < 4) return null;
  let evenZero = 0;
  let oddZero = 0;
  for (let i = 0; i < n; i += 2) {
    if (bytes[i] === 0) evenZero++;
    if (bytes[i + 1] === 0) oddZero++;
  }
  const pairs = n / 2;
  if (oddZero > pairs * 0.3 && evenZero < pairs * 0.05) return 'utf-16le';
  if (evenZero > pairs * 0.3 && oddZero < pairs * 0.05) return 'utf-16be';
  return null;
}

/**
 * The text of a subtitle file's bytes (docs/pc-reader.md 6.5): files from fansub groups come as UTF-8 (with or
 * without a BOM), UTF-16 or the old Japanese encodings. A byte-order mark decides; otherwise strict UTF-8 first (a
 * wrong guess fails loudly on any non-ASCII text), then UTF-16 by its zero bytes, then whichever of Shift_JIS and
 * EUC-JP reads as more Japanese.
 */
export function decodeSubtitleBytes(bytes: Uint8Array): string {
  if (bytes.length > MAX_FILE_BYTES) throw new SubtitleError('This file is too large to be a subtitle file.');
  const strip = (text: string) => text.replace(/^﻿/, '');
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return strip(new TextDecoder('utf-8').decode(bytes));
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return strip(new TextDecoder('utf-16le').decode(bytes));
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return strip(new TextDecoder('utf-16be').decode(bytes));
  const wide = guessUtf16(bytes);
  if (wide) return strip(new TextDecoder(wide).decode(bytes));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    // Not clean UTF-8.
  }
  // Edited fansub files often have a stray byte or two in otherwise valid UTF-8: that is UTF-8, not Shift_JIS.
  const lenient = new TextDecoder('utf-8').decode(bytes);
  const broken = lenient.split('\ufffd').length - 1;
  if (broken <= Math.max(3, lenient.length * 0.005)) return lenient;
  let best = '';
  let bestScore = -Infinity;
  for (const label of ['shift_jis', 'euc-jp']) {
    const text = new TextDecoder(label).decode(bytes);
    const s = score(text);
    if (s > bestScore) {
      best = text;
      bestScore = s;
    }
  }
  return best;
}
