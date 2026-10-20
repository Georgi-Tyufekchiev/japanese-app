'use strict';

const KANGXI_RADICALS_START = 0x2f00;

/**
 * English names of the 214 Kangxi radicals from UnicodeData.txt
 * ("2F54;KANGXI RADICAL WATER;..." -> radical 85 = "water"), indexed by radical number - 1.
 */
function parseKangxiRadicalNames(unicodeData) {
  const names = new Array(214).fill(null);
  for (const line of unicodeData.split('\n')) {
    const [hex, name] = line.split(';');
    const offset = parseInt(hex, 16) - KANGXI_RADICALS_START;
    if (offset < 0 || offset >= 214 || !name?.startsWith('KANGXI RADICAL ')) continue;
    names[offset] = name.slice('KANGXI RADICAL '.length).toLowerCase();
  }
  const missing = names.filter((n) => n === null).length;
  if (missing > 0) throw new Error(`UnicodeData.txt is missing ${missing} Kangxi radical names`);
  return names;
}

module.exports = { parseKangxiRadicalNames };
