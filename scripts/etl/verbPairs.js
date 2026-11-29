'use strict';

const fs = require('fs');
const path = require('path');
const { isKanji } = require('./text');

/**
 * Intransitive / transitive verb pairs (自動詞・他動詞: 開く ↔ 開ける, 壊れる ↔ 壊す), derived from JMdict.
 *
 * Two verbs pair up when they are written with the same kanji, the first is only intransitive and the second only
 * transitive (first sense; a verb JMdict tags both ways is no pair by shape, 開く[ひらく] / 閉じる / 待つ / 喜ぶ), their
 * readings differ only by one of the regular pair endings below, and the intransitive is not the potential of the
 * transitive (持てる "to be able to hold"). Both words must be common (less common partners are mostly passives and
 * causatives: 呼ばれる, 走らす); an `include` override may name a less common one (揺れる ↔ 揺らす). What the rules
 * can't decide is kept in data/verbPairOverrides.json.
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
  ['areru', 'v1', 'eru', 'v1'], // 分かれる ↔ 分ける
  ['aru', 'v5', 'aeru', 'v1'], // 捕まる ↔ 捕まえる
  ['ieru', 'v1', 'iru', 'v1'], // 見える ↔ 見る, 煮える ↔ 煮る
  ['koeru', 'v1', 'ku', 'v5'], // 聞こえる ↔ 聞く
];

/** The kept corrections: { exclude: [[a, b]], include: [[intransitive, transitive]], reasons }, words as "開く:あく". */
const OVERRIDES_FILE = path.join(__dirname, 'data', 'verbPairOverrides.json');

function loadVerbPairOverrides(file = OVERRIDES_FILE) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'));
  return { exclude: raw.exclude ?? [], include: raw.include ?? [] };
}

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

/** The first sense says "to be able to ..." (持てる): the potential of another verb, not its intransitive. */
const isPotential = (glosses) => /^to be able to /.test(glosses[0] ?? '');

/**
 * @param {{id: number, word: string, reading: string, conjugation: string | null, common?: boolean,
 *          senses: {pos: string[], glosses?: string[]}[]}[]} words every word (a word without `common` counts as common)
 * @param {{exclude: string[][], include: string[][]}} [overrides] words as "word:reading"; one naming a word that is
 *   not in `words` throws, so the file can't rot
 * @returns {{intransitiveId: number, transitiveId: number}[]}
 */
function buildVerbPairs(words, overrides = { exclude: [], include: [] }) {
  const byKanji = new Map();
  const byRef = new Map();
  for (const w of words) {
    byRef.set(`${w.word}:${w.reading}`, w);
    const cls = verbClass(w.conjugation);
    const kanji = leadingKanji(w.word);
    const romaji = kunreiRomaji(w.reading);
    if (!cls || !kanji || !romaji) continue;
    const sense = w.senses[0];
    const pos = sense?.pos ?? [];
    const verb = {
      id: w.id,
      cls,
      romaji,
      vi: pos.includes('vi') && !pos.includes('vt'),
      vt: pos.includes('vt') && !pos.includes('vi'),
      potential: isPotential(sense?.glosses ?? []),
      common: w.common !== false,
    };
    if (!byKanji.has(kanji)) byKanji.set(kanji, []);
    byKanji.get(kanji).push(verb);
  }

  const idOf = (ref) => {
    const w = byRef.get(ref);
    if (!w) throw new Error(`verbPairOverrides.json names ${ref}, which is not in the dictionary`);
    return w.id;
  };
  const excluded = new Set();
  for (const [a, b] of overrides.exclude) {
    excluded.add(`${idOf(a)}:${idOf(b)}`);
    excluded.add(`${idOf(b)}:${idOf(a)}`);
  }

  const pairs = [];
  const seen = new Set();
  for (const verbs of byKanji.values()) {
    for (const a of verbs) {
      if (!a.vi || a.potential) continue;
      for (const b of verbs) {
        if (a === b || !b.vt || !a.common || !b.common) continue;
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
        if (matches && !seen.has(key) && !excluded.has(key)) {
          seen.add(key);
          pairs.push({ intransitiveId: a.id, transitiveId: b.id });
        }
      }
    }
  }
  for (const [a, b] of overrides.include) {
    const key = `${idOf(a)}:${idOf(b)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pairs.push({ intransitiveId: idOf(a), transitiveId: idOf(b) });
  }
  return pairs;
}

module.exports = { buildVerbPairs, loadVerbPairOverrides, kunreiRomaji, leadingKanji };
