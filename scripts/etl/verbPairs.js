'use strict';

const { isKanji } = require('./text');

/**
 * Intransitive / transitive verb pairs (自動詞・他動詞: 開く ↔ 開ける, 壊れる ↔ 壊す), derived from JMdict.
 *
 * Two verbs pair up when they are written with the same kanji, the first is intransitive and the second
 * transitive (first sense), and their readings differ only by one of the regular pair endings below.
 * Readings are compared in Kunrei romaji, where the endings are regular (立つ tatu ↔ 立てる tateru).
 */

/**
 * [intransitive ending, its class, transitive ending, its class]; 'v5' = godan, 'v1' = ichidan.
 * Examples are intransitive ↔ transitive.
 */
const PAIR_ENDINGS = [
  ['aru', 'v5', 'eru', 'v1'], // 上がる ↔ 上げる, 始まる ↔ 始める
  ['waru', 'v5', 'eru', 'v1'], // 変わる ↔ 変える, 伝わる ↔ 伝える
  ['aru', 'v5', 'u', 'v5'], // 刺さる ↔ 刺す, 繋がる ↔ 繋ぐ
  ['u', 'v5', 'eru', 'v1'], // 開く ↔ 開ける, 立つ ↔ 立てる
  ['eru', 'v1', 'u', 'v5'], // 割れる ↔ 割る, 焼ける ↔ 焼く
  ['reru', 'v1', 'su', 'v5'], // 壊れる ↔ 壊す, 倒れる ↔ 倒す
  ['ru', 'v5', 'su', 'v5'], // 返る ↔ 返す, 残る ↔ 残す
  ['u', 'v5', 'asu', 'v5'], // 乾く ↔ 乾かす, 減る ↔ 減らす
  ['iru', 'v1', 'asu', 'v5'], // 伸びる ↔ 伸ばす, 生きる ↔ 生かす
  ['iru', 'v1', 'osu', 'v5'], // 起きる ↔ 起こす, 落ちる ↔ 落とす
  ['eru', 'v1', 'asu', 'v5'], // 出る ↔ 出す, 溶ける ↔ 溶かす
  ['eru', 'v1', 'yasu', 'v5'], // 冷える ↔ 冷やす, 増える ↔ 増やす
  ['ru', 'v5', 'seru', 'v1'], // 乗る ↔ 乗せる, 寄る ↔ 寄せる
  ['ieru', 'v1', 'esu', 'v5'], // 消える ↔ 消す
];

const ROMAJI = {
  あ: 'a', い: 'i', う: 'u', え: 'e', お: 'o',
  か: 'ka', き: 'ki', く: 'ku', け: 'ke', こ: 'ko', が: 'ga', ぎ: 'gi', ぐ: 'gu', げ: 'ge', ご: 'go',
  さ: 'sa', し: 'si', す: 'su', せ: 'se', そ: 'so', ざ: 'za', じ: 'zi', ず: 'zu', ぜ: 'ze', ぞ: 'zo',
  た: 'ta', ち: 'ti', つ: 'tu', て: 'te', と: 'to', だ: 'da', ぢ: 'zi', づ: 'zu', で: 'de', ど: 'do',
  な: 'na', に: 'ni', ぬ: 'nu', ね: 'ne', の: 'no',
  は: 'ha', ひ: 'hi', ふ: 'hu', へ: 'he', ほ: 'ho', ば: 'ba', び: 'bi', ぶ: 'bu', べ: 'be', ぼ: 'bo',
  ぱ: 'pa', ぴ: 'pi', ぷ: 'pu', ぺ: 'pe', ぽ: 'po',
  ま: 'ma', み: 'mi', む: 'mu', め: 'me', も: 'mo',
  や: 'ya', ゆ: 'yu', よ: 'yo',
  ら: 'ra', り: 'ri', る: 'ru', れ: 're', ろ: 'ro',
  わ: 'wa', を: 'o', ん: 'n',
};
const SMALL_Y = { ゃ: 'ya', ゅ: 'yu', ょ: 'yo' };

/** Kunrei romaji of a hiragana reading (っ doubles the next consonant); null if it has other characters. */
function kunreiRomaji(reading) {
  let out = '';
  let double = false;
  for (const ch of reading) {
    if (ch === 'っ') {
      double = true;
      continue;
    }
    if (SMALL_Y[ch]) {
      if (!out) return null;
      out = out.slice(0, -1) + SMALL_Y[ch];
      continue;
    }
    const syllable = ROMAJI[ch];
    if (!syllable) return null;
    out += double ? syllable[0] + syllable : syllable;
    double = false;
  }
  return out;
}

/** 'v5' for godan codes, 'v1' for ichidan; null for every other verb class. */
function verbClass(code) {
  if (!code) return null;
  if (/^v5/.test(code)) return 'v5';
  if (/^v1/.test(code)) return 'v1';
  return null;
}

/** The kanji the word starts with (開 for 開く, 片付 for 片付ける); '' for kana-only words. */
function leadingKanji(word) {
  const chars = Array.from(word);
  const end = chars.findIndex((ch) => !isKanji(ch) && ch !== '々');
  return chars.slice(0, end === -1 ? chars.length : end).join('');
}

/**
 * @param {{id: number, word: string, reading: string, conjugation: string | null,
 *          senses: {pos: string[]}[]}[]} words
 * @returns {{intransitiveId: number, transitiveId: number}[]}
 */
function buildVerbPairs(words) {
  const byKanji = new Map();
  for (const w of words) {
    const cls = verbClass(w.conjugation);
    const kanji = leadingKanji(w.word);
    const romaji = kunreiRomaji(w.reading);
    if (!cls || !kanji || !romaji) continue;
    const pos = w.senses[0]?.pos ?? [];
    const verb = { id: w.id, cls, romaji, vi: pos.includes('vi'), vt: pos.includes('vt') };
    if (!byKanji.has(kanji)) byKanji.set(kanji, []);
    byKanji.get(kanji).push(verb);
  }

  const pairs = [];
  const seen = new Set();
  for (const verbs of byKanji.values()) {
    for (const a of verbs) {
      if (!a.vi) continue;
      for (const b of verbs) {
        if (a === b || !b.vt) continue;
        const matches = PAIR_ENDINGS.some(
          ([viEnd, viCls, vtEnd, vtCls]) =>
            a.cls === viCls &&
            b.cls === vtCls &&
            a.romaji.endsWith(viEnd) &&
            b.romaji.endsWith(vtEnd) &&
            a.romaji.slice(0, -viEnd.length) === b.romaji.slice(0, -vtEnd.length) &&
            a.romaji.slice(0, -viEnd.length) !== '',
        );
        const key = `${a.id}:${b.id}`;
        if (matches && !seen.has(key)) {
          seen.add(key);
          pairs.push({ intransitiveId: a.id, transitiveId: b.id });
        }
      }
    }
  }
  return pairs;
}

module.exports = { buildVerbPairs, kunreiRomaji, leadingKanji };
