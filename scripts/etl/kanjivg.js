'use strict';

const { normalizeText } = require('./text');
const { parseXmlSync } = require('./xml');

/** First point of an SVG path ("M13.75,26.83c..." -> [13.75, 26.83]); used to place stroke numbers. */
function pathStartPoint(d) {
  const match = /^[Mm]\s*(-?[\d.]+)[\s,]*(-?[\d.]+)/.exec(d);
  return match ? [Number(match[1]), Number(match[2])] : null;
}

/**
 * Returns Map<literal, glyph> where glyph is:
 *   paths        SVG 'd' strings in stroke order
 *   strokeTypes  KanjiVG stroke type per stroke (e.g. '㇑', '㇕a'), '' when unknown
 *   startPoints  [x, y] where each stroke starts
 *   radicalElement, phonetic   component marked kvg:radical / kvg:phon
 *   components   top-level component elements
 *   elements     every component element at any depth (for lookalike similarity)
 * Only base glyphs are read (ids like kvg:kanji_065e5, not the -Kaisho/-Vt variants).
 */
function parseKanjiVg(xml, wantedLiterals) {
  const result = new Map();
  const blockPattern = /<kanji id="kvg:kanji_([0-9a-f]{5})">[\s\S]*?<\/kanji>/g;
  for (const match of xml.matchAll(blockPattern)) {
    const literal = String.fromCodePoint(parseInt(match[1], 16));
    if (!wantedLiterals.has(literal)) continue;

    const parsed = parseXmlSync(match[0], { explicitChildren: true, preserveChildrenOrder: true });
    const strokes = [];
    let radicalElement = null;
    let phonetic = null;
    const components = new Set();
    const elements = new Set();

    const walk = (node, depth) => {
      for (const child of node.$$ ?? []) {
        const attrs = child.$ ?? {};
        if (child['#name'] === 'path') {
          const order = Number(/-s(\d+)$/.exec(attrs.id ?? '')?.[1]);
          const d = normalizeText(attrs.d ?? '').replace(/\s+/g, ' ').trim();
          strokes.push({ order, d, type: attrs['kvg:type'] ?? '' });
        } else if (child['#name'] === 'g') {
          const element = attrs['kvg:element'];
          if (element && element !== literal) {
            elements.add(element);
            if (depth === 1) components.add(element);
            if (!radicalElement && (attrs['kvg:radical'] === 'general' || attrs['kvg:radical'] === 'tradit')) {
              radicalElement = element;
            }
            if (!phonetic && attrs['kvg:phon']) phonetic = attrs['kvg:phon'];
          }
          walk(child, depth + 1);
        }
      }
    };
    // Root is <kanji>, whose single child is the whole-glyph <g>; its children are depth 1.
    walk(parsed.kanji.$$[0], 1);

    strokes.sort((a, b) => a.order - b.order);
    result.set(literal, {
      paths: strokes.map((s) => s.d),
      strokeTypes: strokes.map((s) => s.type),
      startPoints: strokes.map((s) => pathStartPoint(s.d)),
      radicalElement,
      phonetic,
      components: [...components],
      elements: [...elements],
    });
  }
  return result;
}

module.exports = { parseKanjiVg, pathStartPoint };
