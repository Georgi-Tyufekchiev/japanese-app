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

/**
 * Matches the furigana a kanji receives inside a word against its dictionary readings.
 * `following` is the text after the kanji in the word, used to pick the kun'yomi whose
 * okurigana fits (晴らす -> は.らす rather than は.れる).
 * Returns { kanjiReading, readingType } where kanjiReading is the dictionary form
 * (e.g. 'ニチ' or 'は.れる') or the raw furigana if it matches no listed reading.
 */
function matchReading(kanji, rt, following) {
  for (const on of kanji.onyomi) {
    const base = katakanaToHiragana(on.replace(/-/g, ''));
    if (readingSurfaceForms(base).has(rt)) return { kanjiReading: on, readingType: 'on' };
  }
  let best = null;
  let bestScore = -1;
  for (const kun of kanji.kunyomi) {
    const [stem, okurigana = ''] = kun.replace(/-/g, '').split('.');
    if (!stem || !readingSurfaceForms(stem).has(rt)) continue;
    // 3+ = okurigana appears verbatim, 2 = matches up to a conjugated final kana (生み vs う.む),
    // 1 = no okurigana and none in the word, 0 = stem only.
    const isHiraganaAt = (i) => isHiragana(following.slice(i));
    let score = 0;
    if (okurigana && following.startsWith(okurigana)) {
      score = 3 + okurigana.length;
    } else if (okurigana && following.startsWith(okurigana.slice(0, -1)) && isHiraganaAt(okurigana.length - 1)) {
      score = 2;
    } else if (!okurigana && !isHiraganaAt(0)) {
      score = 1;
    }
    if (score > bestScore) {
      best = kun;
      bestScore = score;
    }
  }
  if (best) return { kanjiReading: best, readingType: 'kun' };
  return { kanjiReading: rt, readingType: null };
}

module.exports = { parseFurigana, buildFuriganaSegments, matchReading };
