'use strict';
/**
 * The PC reader's breakdown options in Node (Jest only: it loads the TypeScript analyser): the UniDic analysis from the
 * scratch dictionary (`npm run parser:load -- 2.1.2`) and the phrase parser's weights (`npm run parser:train`), so a
 * build script or a test breaks sentences down as Onigi Reader does. Null when either is missing.
 */
const fs = require('node:fs');
const path = require('node:path');
const { openMorphDictionary } = require('./nodeDictionary');

const DIR = path.resolve(__dirname, '../../.etl-cache/parser');

function openParser(version = '2.1.2') {
  const scratch = path.join(DIR, `unidic-${version}.sqlite`);
  const weights = path.join(DIR, 'structure.json');
  if (!fs.existsSync(scratch) || !fs.existsSync(weights)) return null;
  const { analyse } = require('../../utils/parse/lattice');
  const morph = openMorphDictionary(version);
  const trained = JSON.parse(fs.readFileSync(weights, 'utf8'));
  const structure = { split: new Map(trained.split), attach: new Map(trained.attach), ...(trained.attacher ? { attacher: trained.attacher } : {}) };
  return { version, options: { analyse: (text) => analyse(text, morph), structure }, close: () => morph.close() };
}

module.exports = { openParser };
