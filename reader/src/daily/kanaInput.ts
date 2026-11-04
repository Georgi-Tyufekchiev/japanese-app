import { romajiToHiragana } from '@/utils/kana';

/**
 * What the learner typed as kana, for answers that are readings (docs/daily-games.md 3.2, 3.3): romaji becomes hiragana
 * as in KanjiApp's search, kana the IME produced stays as it is. Null while it isn't a reading yet (half a syllable).
 */
export function toKana(input: string): string | null {
  const text = input.trim();
  if (text === '') return '';
  if (/^[\x00-\x7f]+$/.test(text)) return romajiToHiragana(text);
  return text;
}
