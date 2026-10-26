/**
 * Text for speech, shared with Onigi Reader (which speaks with the browser's voices). Dictionary reading
 * notation -> speakable kana: は.れる -> はれる (okurigana dot), -び -> び (affix dash), せい / セイ unchanged.
 */
export function speakableReading(reading: string): string {
  return reading.replace(/[.\-－]/g, '');
}
