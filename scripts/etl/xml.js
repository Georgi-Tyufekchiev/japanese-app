'use strict';

const xml2js = require('xml2js');

const XML_BUILTIN_ENTITIES = new Set(['amp', 'lt', 'gt', 'quot', 'apos']);

/** xml2js parses synchronously when async is false (the default); this unwraps the callback. */
function parseXmlSync(xml, options = {}) {
  let result;
  let error;
  xml2js.parseString(xml, options, (err, parsed) => {
    error = err;
    result = parsed;
  });
  if (error) throw error;
  return result;
}

/** Text content of an xml2js node, which is either a string or { _: text, $: attrs }. */
function textOf(node) {
  if (node == null) return '';
  return typeof node === 'string' ? node : node._ || '';
}

/** Yields each top-level <tag ...>...</tag> block. Avoids building a DOM for 100+ MB of XML at once. */
function* xmlBlocks(xml, tag) {
  const pattern = new RegExp(`<${tag}[\\s>][\\s\\S]*?</${tag}>`, 'g');
  for (const match of xml.matchAll(pattern)) yield match[0];
}

/**
 * JMdict uses DTD entities (&n; &v5k; ...) for part-of-speech codes, which xml2js cannot resolve.
 * Replaces each with its bare name so `<pos>&n;</pos>` parses as "n".
 */
function replaceDtdEntities(xml) {
  return xml.replace(/&([\w-]+);/g, (whole, name) => (XML_BUILTIN_ENTITIES.has(name) ? whole : name));
}

module.exports = { parseXmlSync, textOf, xmlBlocks, replaceDtdEntities };
