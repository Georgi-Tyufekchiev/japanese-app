'use strict';

const MAX_LOOKALIKES_PER_KANJI = 8;
const MIN_SCORE = 1.5;

/** Stroke-shape signature, ignoring KanjiVG's a/b variant suffixes: 土 and 士 both give "㇐㇑㇐". */
function strokeSignature(strokeTypes) {
  return strokeTypes.map((t) => t.replace(/[a-z/]+$/, '')).join('');
}

function addTo(index, key, value) {
  if (key == null || key === '') return;
  if (!index.has(key)) index.set(key, []);
  index.get(key).push(value);
}

/** True when one stroke sequence equals the other plus one stroke at the start or end (日 -> 目, 白). */
function isOneStrokeExtension(a, b) {
  const [shorter, longer] = Array.from(a).length < Array.from(b).length ? [a, b] : [b, a];
  if (!shorter || Array.from(longer).length - Array.from(shorter).length !== 1) return false;
  return longer.startsWith(shorter) || longer.endsWith(shorter);
}

/**
 * Score for how confusable `other` is with `k`:
 *   4 x Jaccard similarity of all KanjiVG components   (未/末 share 一 and 木)
 *   +3 identical stroke-shape sequence                  (土/士/工 have no sub-components)
 *   +2 sequence differs by one leading/trailing stroke  (日/目/白)
 *   +1 one kanji is a component of the other            (日/旦)
 *   +2 same phonetic component, +1 same radical
 *   -0.3 per stroke of difference
 */
function lookalikeScore(k, other) {
  const own = new Set(k.elements);
  const shared = other.elements.filter((e) => own.has(e)).length;
  const union = own.size + other.elements.length - shared;
  let score = union > 0 ? (4 * shared) / union : 0;
  if (k.signature && k.signature === other.signature) score += 3;
  else if (isOneStrokeExtension(k.signature, other.signature)) score += 2;
  if (own.has(other.literal) || other.elements.includes(k.literal)) score += 1;
  if (k.phonetic && k.phonetic === other.phonetic) score += 2;
  if (k.radicalNumber === other.radicalNumber) score += 1;
  return score - 0.3 * Math.abs(k.strokeCount - other.strokeCount);
}

/** Map<kanji id, kanji id[]> of the most confusable kanji, best first. */
function buildLookalikes(kanjiList) {
  const items = kanjiList.map((k) => ({ ...k, signature: strokeSignature(k.strokeTypes) }));
  const byElement = new Map();
  const byRadical = new Map();
  const byPhonetic = new Map();
  const bySignature = new Map();
  const byTrimmedSignature = new Map(); // signature minus its first or last stroke
  for (const k of items) {
    for (const e of k.elements) addTo(byElement, e, k);
    addTo(byRadical, k.radicalNumber, k);
    addTo(byPhonetic, k.phonetic, k);
    addTo(bySignature, k.signature, k);
    const strokes = Array.from(k.signature);
    addTo(byTrimmedSignature, strokes.slice(1).join(''), k);
    addTo(byTrimmedSignature, strokes.slice(0, -1).join(''), k);
  }

  const result = new Map();
  for (const k of items) {
    const strokes = Array.from(k.signature);
    const candidates = new Set([
      ...k.elements.flatMap((e) => byElement.get(e) ?? []),
      ...(byElement.get(k.literal) ?? []),
      ...(byRadical.get(k.radicalNumber) ?? []),
      ...(byPhonetic.get(k.phonetic) ?? []),
      ...(bySignature.get(k.signature) ?? []),
      ...(byTrimmedSignature.get(k.signature) ?? []),
      ...(bySignature.get(strokes.slice(1).join('')) ?? []),
      ...(bySignature.get(strokes.slice(0, -1).join('')) ?? []),
    ]);
    candidates.delete(k);
    const ranked = [...candidates]
      .map((other) => ({ other, score: lookalikeScore(k, other) }))
      .filter((c) => c.score >= MIN_SCORE)
      .sort((a, b) => b.score - a.score || (a.other.frequency ?? 9999) - (b.other.frequency ?? 9999))
      .slice(0, MAX_LOOKALIKES_PER_KANJI);
    result.set(
      k.id,
      ranked.map((c) => c.other.id),
    );
  }
  return result;
}

module.exports = { buildLookalikes, lookalikeScore, strokeSignature, isOneStrokeExtension };
