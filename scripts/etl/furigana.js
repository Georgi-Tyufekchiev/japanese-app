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

/** How well a kun'yomi's okurigana fits the text after the kanji (docs/example-words.md 3.2). */
function okuriganaScore(okurigana, following) {
  const k = okurigana.length - 1;
  const nextIsHiragana = (i) => isHiragana(following.slice(i));
  if (okurigana && following.startsWith(okurigana)) return 3 + okurigana.length;
  if (k > 0 && following.startsWith(okurigana.slice(0, k)) && (nextIsHiragana(k) || okurigana.endsWith('る'))) {
    return 2 + 0.1 * k;
  }
  if (k === 0 && conjugates(okurigana, following.slice(0, 1))) return 2;
  if (!okurigana) return nextIsHiragana(0) ? 0.5 : 1;
  if (k === 0 && nextIsHiragana(0)) return 0.2; // the old empty-prefix match, a last resort
  return 0;
}

// The 連用形 kana of each godan ending, and the kana an ichidan stem ends in (e-row and i-row).
const I_ROW = { う: 'い', く: 'き', ぐ: 'ぎ', す: 'し', つ: 'ち', ぬ: 'に', ぶ: 'び', む: 'み', る: 'り' };
const ICHIDAN_STEM_END = 'えけげせぜてでねへべぺめれいきぎしじちぢにひびぴみり';

/**
 * The forms a kun verb or adjective takes at the head of a noun, its okurigana absorbed (売上 うり of う.る,
 * 引当 ひき of ひ.く, 受付 うけ of う.ける): the godan 連用形, the ichidan stem, an adjective's stem.
 * Only forms longer than the bare stem: the stem itself is the usual match.
 */
function absorbedForms(stem, okurigana) {
  const full = stem + okurigana;
  const last = full.slice(-1);
  const before = full.slice(-2, -1);
  const forms = [];
  if (I_ROW[last]) forms.push(full.slice(0, -1) + I_ROW[last]);
  if ((last === 'る' && ICHIDAN_STEM_END.includes(before)) || last === 'い') forms.push(full.slice(0, -1));
  return forms.filter((form) => form.length > stem.length);
}

/**
 * The score of one kun'yomi for the furigana `rt`, or null when it doesn't fit. The usual match is the bare stem
 * (with rendaku and gemination). With `absorbed` (when no kun'yomi's stem matches), the furigana may instead carry
 * the whole listed reading (引当: あて of あ.て, 0.6), part of the okurigana with the rest after the kanji (詰らない:
 * つま of つ.まる, scored as the rest's own fit), or the okurigana absorbed into a noun (売上: うり of う.る, 0.4).
 */
function kunScore(kun, rt, following, atStart, absorbed) {
  const [stem, okurigana = ''] = kun.replace(/-/g, '').split('.');
  if (!stem) return null;
  let score = null;
  if (!absorbed) {
    if (readingSurfaceForms(stem).has(rt)) score = okuriganaScore(okurigana, following);
  } else if (okurigana) {
    if (readingSurfaceForms(stem + okurigana).has(rt)) score = 0.6; // the whole reading as listed (引当: あて of あ.て)
    for (let j = 1; j < okurigana.length && score === null; j++) {
      if (!readingSurfaceForms(stem + okurigana.slice(0, j)).has(rt)) continue;
      const rest = okuriganaScore(okurigana.slice(j), following);
      if (rest >= 2) score = rest;
    }
    if (score === null && absorbedForms(stem, okurigana).some((form) => readingSurfaceForms(form).has(rt))) {
      score = 0.4;
    }
  }
  if (score === null) return null;
  if (kun.startsWith('-') && atStart) score -= 1;
  if (kun.endsWith('-') && following === '') score -= 1;
  return score;
}

/**
 * When a kun'yomi wins over a matching on'yomi: its okurigana fits the kana after the kanji (a score of 2 and up:
 * 死ぬ し.ぬ, 差し引く さ.し), but a conjugated fit (exactly 2) not before a particle (死の灰, 解放の神学), and not
 * after a kanji read with its on'yomi (必死になって, 九死に一生: an on'yomi compound stays one) unless the furigana is
 * voiced (無駄死に じ, 胴差し ざ: rendaku marks a kun'yomi compound).
 */
const KUN_OVER_ON = 2;
const PARTICLES = 'のにがをはもとでへや';
const kunOverOn = (score, following, afterOn) =>
  !afterOn && (score > KUN_OVER_ON || (score === KUN_OVER_ON && !PARTICLES.includes(following.charAt(0))));

/**
 * Matches the furigana a kanji receives inside a word against its dictionary readings.
 * `following` is the text after the kanji in the word, used to pick the kun'yomi whose
 * okurigana fits (晴らす -> は.らす rather than は.れる); `atStart` is true when the kanji
 * starts the word, which decides the affix markers (-で a suffix, あい- a prefix).
 * Returns { kanjiReading, readingType } where kanjiReading is the dictionary form
 * (e.g. 'ニチ' or 'は.れる') or the raw furigana if it matches no listed reading.
 * The scoring is in docs/example-words.md 3.2; the highest wins and the first in KANJIDIC order on a tie.
 * A matching on'yomi wins unless a kun'yomi's okurigana fits the kana that follow (`kunOverOn`); `afterOn` is true
 * when the character before is a kanji bound to its on'yomi.
 */
function matchReading(kanji, rt, following, atStart = false, afterOn = false) {
  const on = kanji.onyomi.find((reading) =>
    readingSurfaceForms(katakanaToHiragana(reading.replace(/-/g, ''))).has(rt),
  );
  let best = null;
  let bestScore = -Infinity;
  for (const absorbed of [false, true]) {
    for (const kun of kanji.kunyomi) {
      const score = kunScore(kun, rt, following, atStart, absorbed);
      if (score !== null && score > bestScore) {
        best = kun;
        bestScore = score;
      }
    }
    if (best) break;
  }
  const voiced = on && rt.charAt(0) !== katakanaToHiragana(on.replace(/-/g, '')).charAt(0);
  if (best && (!on || kunOverOn(bestScore, following, afterOn && !voiced))) {
    return { kanjiReading: best, readingType: 'kun' };
  }
  if (on) return { kanjiReading: on, readingType: 'on' };
  return { kanjiReading: rt, readingType: null };
}

// Characters with no kana of their own in the spelling count with the kanji: 々, 〆, ヶ, digits, Latin letters.
const isKana = (ch) => /[ぁ-ゖァ-ヺー]/.test(ch) && ch !== 'ヶ' && ch !== 'ヵ';
const sameKana = (a, b) => katakanaToHiragana(a) === katakanaToHiragana(b);
const MAX_ALIGNMENTS = 20;

/** Ways to split the kana array `sounds` into `count` non-empty strings (at most MAX_ALIGNMENTS). */
function splits(sounds, count) {
  const out = [];
  const walk = (from, acc) => {
    if (out.length >= MAX_ALIGNMENTS) return;
    if (acc.length === count - 1) {
      if (from < sounds.length) out.push([...acc, sounds.slice(from).join('')]);
      return;
    }
    for (let end = from + 1; end < sounds.length; end++) walk(end, [...acc, sounds.slice(from, end).join('')]);
  };
  walk(0, []);
  return out;
}

/**
 * Furigana segments ({ start, end, rt }, as parseFurigana's) for a word JmdictFurigana has no line for, or null when
 * the reading can't be placed. The spelling's kana are anchors in the reading (可愛がる: かわい over 可愛, then が る;
 * 真っ赤: ま, っ, か); each run between them takes its part of the reading. A run of several kanji is split per kanji
 * when exactly one split matches every kanji's KANJIDIC readings (matchReading), otherwise it keeps one segment.
 * When the anchors allow several placements, the one with the most matched kanji wins; a tie is null.
 */
function alignFurigana(word, reading, kanjiByLiteral) {
  const chars = Array.from(word);
  const sounds = Array.from(reading);
  if (chars.every(isKana)) return null;
  const units = [];
  chars.forEach((ch, i) => {
    const last = units[units.length - 1];
    if (isKana(ch)) units.push({ start: i, end: i, kana: ch });
    else if (last && last.kana === undefined) last.end = i;
    else units.push({ start: i, end: i });
  });

  const placements = [];
  const walk = (u, r, parts) => {
    if (placements.length >= MAX_ALIGNMENTS) return;
    if (u === units.length) {
      if (r === sounds.length) placements.push(parts);
      return;
    }
    const unit = units[u];
    if (unit.kana !== undefined) {
      if (r < sounds.length && sameKana(sounds[r], unit.kana)) walk(u + 1, r + 1, parts);
      return;
    }
    for (let end = r + 1; end <= sounds.length; end++) walk(u + 1, end, [...parts, sounds.slice(r, end)]);
  };
  walk(0, 0, []);
  if (placements.length === 0) return null;

  // A run's segments and how many of its kanji matched a dictionary reading.
  const runSegments = (unit, rt) => {
    const literals = chars.slice(unit.start, unit.end + 1);
    const whole = { segments: [{ start: unit.start, end: unit.end, rt: rt.join('') }], typed: 0 };
    const kanji = literals.map((ch) => kanjiByLiteral.get(ch));
    if (kanji.some((k) => !k)) return whole;
    const fits = (parts) =>
      parts.every((part, i) => {
        const at = unit.start + i;
        return matchReading(kanji[i], part, chars.slice(at + 1).join(''), at === 0).readingType !== null;
      });
    if (literals.length === 1) return { ...whole, typed: fits([rt.join('')]) ? 1 : 0 };
    const good = splits(rt, literals.length).filter(fits);
    if (good.length !== 1) return whole;
    return {
      segments: good[0].map((part, i) => ({ start: unit.start + i, end: unit.start + i, rt: part })),
      typed: literals.length,
    };
  };

  const scored = placements.map((parts) => {
    const runs = units.filter((unit) => unit.kana === undefined).map((unit, i) => runSegments(unit, parts[i]));
    return { segments: runs.flatMap((run) => run.segments), typed: runs.reduce((sum, run) => sum + run.typed, 0) };
  });
  const top = Math.max(...scored.map((placement) => placement.typed));
  const best = scored.filter((placement) => placement.typed === top);
  return best.length === 1 ? best[0].segments : null;
}

module.exports = { parseFurigana, buildFuriganaSegments, matchReading, alignFurigana };
