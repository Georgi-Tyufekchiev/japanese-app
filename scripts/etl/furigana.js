'use strict';

const { isHiragana, isKanji, katakanaToHiragana, readingSurfaceForms } = require('./text');

/** Map<"word|reading", Array<{ start, end, rt }>> from JmdictFurigana.txt (`text|reading|0:に;1-2:ほん`). */
function parseFurigana(text) {
  const map = new Map();
  for (const line of text.split('\n')) {
    const [word, reading, spec] = line.split('|');
    if (!spec) continue;
    const segments = spec.split(';').map((part) => {
      const [range, rt] = part.split(':');
      const [start, end = start] = range.split('-').map(Number);
      return { start, end, rt };
    });
    map.set(`${word}|${reading}`, segments);
  }
  return map;
}

/**
 * Splits a word into ruby segments: kanji runs carry a `reading`, kana runs do not.
 *   学校 + [0:がっ, 1:こう]  -> [{text:'学', reading:'がっ'}, {text:'校', reading:'こう'}]
 *   晴れる + [0:は]          -> [{text:'晴', reading:'は'}, {text:'れる'}]
 *   今日 + [0-1:きょう]      -> [{text:'今日', reading:'きょう'}]  (jukujikun spans both)
 * Without alignment data, the whole word gets the whole reading.
 */
function buildFuriganaSegments(word, reading, segments) {
  const chars = Array.from(word);
  if (!segments || segments.length === 0) {
    return chars.some(isKanji) ? [{ text: word, reading }] : [{ text: word }];
  }
  const out = [];
  const pushText = (text) => {
    if (!text) return;
    const last = out[out.length - 1];
    if (last && last.reading === undefined) last.text += text;
    else out.push({ text });
  };
  let cursor = 0;
  for (const seg of [...segments].sort((a, b) => a.start - b.start)) {
    pushText(chars.slice(cursor, seg.start).join(''));
    out.push({ text: chars.slice(seg.start, seg.end + 1).join(''), reading: seg.rt });
    cursor = seg.end + 1;
  }
  pushText(chars.slice(cursor).join(''));
  return out;
}

// Which kana a conjugation puts after an okurigana of one kana: the same row (む -> み), っ after う/つ/る,
// ん after ぬ/ぶ/む, い after く/ぐ/る.
const KANA_ROWS = [
  'あいうえお', 'かきくけこがぎぐげご', 'さしすせそざじずぜぞ', 'たちつてとだぢづでど', 'なにぬねの',
  'はひふへほばびぶべぼぱぴぷぺぽ', 'まみむめも', 'やゆよ', 'らりるれろ', 'わゐゑをん',
];
const rowOf = (kana) => KANA_ROWS.findIndex((row) => row.includes(kana));

/** True when `next` is the kana a conjugation puts after the one-kana okurigana `last` (出る -> 出かける). */
function conjugates(last, next) {
  if (!isHiragana(next)) return false;
  if (last === 'い' || last === 'る') return true; // adjectives, ichidan verbs: any kana follows
  if (rowOf(last) !== -1 && rowOf(last) === rowOf(next)) return true;
  if (next === 'っ' && 'うつる'.includes(last)) return true;
  if (next === 'ん' && 'ぬぶむ'.includes(last)) return true;
  return next === 'い' && 'くぐる'.includes(last);
}

/**
 * Matches the furigana a kanji receives inside a word against its dictionary readings.
 * `following` is the text after the kanji in the word, used to pick the kun'yomi whose
 * okurigana fits (晴らす -> は.らす rather than は.れる); `atStart` is true when the kanji
 * starts the word, which decides the affix markers (-で a suffix, あい- a prefix).
 * Returns { kanjiReading, readingType } where kanjiReading is the dictionary form
 * (e.g. 'ニチ' or 'は.れる') or the raw furigana if it matches no listed reading.
 * The scoring is in docs/example-words.md 3.2; the highest wins and the first in KANJIDIC order on a tie.
 */
function matchReading(kanji, rt, following, atStart = false) {
  for (const on of kanji.onyomi) {
    const base = katakanaToHiragana(on.replace(/-/g, ''));
    if (readingSurfaceForms(base).has(rt)) return { kanjiReading: on, readingType: 'on' };
  }
  let best = null;
  let bestScore = -Infinity;
  const nextIsHiragana = (i) => isHiragana(following.slice(i));
  for (const kun of kanji.kunyomi) {
    const [stem, okurigana = ''] = kun.replace(/-/g, '').split('.');
    if (!stem || !readingSurfaceForms(stem).has(rt)) continue;
    const k = okurigana.length - 1;
    let score = 0;
    if (okurigana && following.startsWith(okurigana)) {
      score = 3 + okurigana.length;
    } else if (k > 0 && following.startsWith(okurigana.slice(0, k)) && (nextIsHiragana(k) || okurigana.endsWith('る'))) {
      score = 2 + 0.1 * k;
    } else if (k === 0 && conjugates(okurigana, following.slice(0, 1))) {
      score = 2;
    } else if (!okurigana) {
      score = nextIsHiragana(0) ? 0.5 : 1;
    } else if (k === 0 && nextIsHiragana(0)) {
      score = 0.2; // the old empty-prefix match, a last resort
    }
    if (kun.startsWith('-') && atStart) score -= 1;
    if (kun.endsWith('-') && following === '') score -= 1;
    if (score > bestScore) {
      best = kun;
      bestScore = score;
    }
  }
  if (best) return { kanjiReading: best, readingType: 'kun' };
  return { kanjiReading: rt, readingType: null };
}

module.exports = { parseFurigana, buildFuriganaSegments, matchReading };
