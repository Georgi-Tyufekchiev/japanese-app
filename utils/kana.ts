export function katakanaToHiragana(text: string): string {
  return text.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
}

// Longest-match romaji table (Hepburn + common IME spellings).
const ROMAJI: Record<string, string> = {
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  sa: 'さ', si: 'し', shi: 'し', su: 'す', se: 'せ', so: 'そ',
  ta: 'た', ti: 'ち', chi: 'ち', tu: 'つ', tsu: 'つ', te: 'て', to: 'と',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', hu: 'ふ', fu: 'ふ', he: 'へ', ho: 'ほ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', wo: 'を',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ',
  sha: 'しゃ', shu: 'しゅ', sho: 'しょ', sya: 'しゃ', syu: 'しゅ', syo: 'しょ',
  cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ',
  nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ',
  mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ',
  gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  ja: 'じゃ', ju: 'じゅ', jo: 'じょ', jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ', zya: 'じゃ', zyu: 'じゅ', zyo: 'じょ',
  bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
  '-': 'ー',
};

const VOWELS = new Set(['a', 'i', 'u', 'e', 'o']);

/**
 * Converts romaji to hiragana ("gakkou" -> "がっこう", "kan'ji" -> "かんじ").
 * Returns null if any part is not valid romaji, so English words are not misread as readings.
 */
export function romajiToHiragana(input: string): string | null {
  const text = input.toLowerCase();
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    // Doubled consonant -> small tsu (but "nn" is ん).
    if (next === ch && ch !== 'n' && /[bcdfghjkmpqrstvwxyz]/.test(ch)) {
      out += 'っ';
      i += 1;
      continue;
    }
    // ん: "n'", "nn", or n not followed by a vowel or y. In "onna"/"shinnen" the second n
    // starts the next syllable, so only the first n is consumed.
    if (ch === 'n') {
      if (next === "'") {
        out += 'ん';
        i += 2;
        continue;
      }
      if (next === 'n') {
        const afterNext = text[i + 2];
        out += 'ん';
        i += afterNext !== undefined && (VOWELS.has(afterNext) || afterNext === 'y') ? 1 : 2;
        continue;
      }
      if (next === undefined || (!VOWELS.has(next) && next !== 'y')) {
        out += 'ん';
        i += 1;
        continue;
      }
    }
    const match = [3, 2, 1].map((n) => text.slice(i, i + n)).find((chunk) => ROMAJI[chunk] !== undefined);
    if (!match) return null;
    out += ROMAJI[match];
    i += match.length;
  }
  return out.length > 0 ? out : null;
}
