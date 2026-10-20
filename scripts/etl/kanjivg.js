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
 *   tree         component hierarchy: { element, position?, radical?, phonetic?, children }[]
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
    const tree = [];

    // `siblings` is the tree level that component groups found under `node` are added to.
    const walk = (node, depth, siblings) => {
      for (const child of node.$$ ?? []) {
        const attrs = child.$ ?? {};
        if (child['#name'] === 'path') {
          const order = Number(/-s(\d+)$/.exec(attrs.id ?? '')?.[1]);
          const d = normalizeText(attrs.d ?? '').replace(/\s+/g, ' ').trim();
          strokes.push({ order, d, type: attrs['kvg:type'] ?? '' });
        } else if (child['#name'] === 'g') {
          const element = attrs['kvg:element'];
          if (!element || element === literal) {
            walk(child, depth, siblings); // structural group: its components belong to this level
            continue;
          }
          elements.add(element);
          if (depth === 1) components.add(element);
          const isRadical = attrs['kvg:radical'] === 'general' || attrs['kvg:radical'] === 'tradit';
          if (!radicalElement && isRadical) radicalElement = element;
          if (!phonetic && attrs['kvg:phon']) phonetic = attrs['kvg:phon'];

          // Components split around others (行 in 衛) appear as kvg:part 1, 2, ...; merge them into one node.
          const part = Number(attrs['kvg:part'] ?? 1);
          let treeNode = part > 1 ? siblings.find((n) => n.element === element) : undefined;
          if (!treeNode) {
            treeNode = { element, children: [] };
            if (attrs['kvg:position']) treeNode.position = attrs['kvg:position'];
            siblings.push(treeNode);
          }
          if (isRadical) treeNode.radical = true;
          if (attrs['kvg:phon']) treeNode.phonetic = true;
          walk(child, depth + 1, treeNode.children);
        }
      }
    };
    // Root is <kanji>; its whole-glyph <g> carries the literal itself, so its components land at depth 1.
    walk(parsed.kanji, 1, tree);

    strokes.sort((a, b) => a.order - b.order);
    result.set(literal, {
      paths: strokes.map((s) => s.d),
      strokeTypes: strokes.map((s) => s.type),
      startPoints: strokes.map((s) => pathStartPoint(s.d)),
      radicalElement,
      phonetic,
      components: [...components],
      elements: [...elements],
      tree,
    });
  }
  return result;
}

module.exports = { parseKanjiVg, pathStartPoint };
