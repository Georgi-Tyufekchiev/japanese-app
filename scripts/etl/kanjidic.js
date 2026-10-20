'use strict';

const { parseXmlSync, textOf, xmlBlocks } = require('./xml');

const JOYO_GRADES = new Set([1, 2, 3, 4, 5, 6, 8]);
const JINMEIYO_GRADE = 9; // grade 10 = Jinmeiyo variants of Joyo kanji (old forms) - excluded

/** Joyo + Jinmeiyo kanji from KANJIDIC2. */
function parseKanjidic(xml) {
  const result = [];
  for (const block of xmlBlocks(xml, 'character')) {
    const { character } = parseXmlSync(block);
    const misc = character.misc?.[0] ?? {};
    const grade = misc.grade ? Number(textOf(misc.grade[0])) : null;
    if (grade === null || !(JOYO_GRADES.has(grade) || grade === JINMEIYO_GRADE)) continue;

    const radicalNumber = Number(
      textOf((character.radical?.[0]?.rad_value ?? []).find((r) => r.$?.rad_type === 'classical')),
    );
    const rmgroup = character.reading_meaning?.[0]?.rmgroup?.[0] ?? {};
    const readings = rmgroup.reading ?? [];
    // English meanings carry no m_lang attribute.
    const meanings = (rmgroup.meaning ?? []).filter((m) => typeof m === 'string' || !m.$?.m_lang).map(textOf);

    result.push({
      // Some Jinmeiyo kanji are encoded as CJK compatibility ideographs (e.g. U+FA16 猪);
      // NFC maps them to the unified code point that users type and KanjiVG uses.
      literal: textOf(character.literal[0]).normalize('NFC'),
      grade,
      strokeCount: Number(textOf(misc.stroke_count[0])),
      frequency: misc.freq ? Number(textOf(misc.freq[0])) : null,
      radicalNumber,
      onyomi: readings.filter((r) => r.$?.r_type === 'ja_on').map(textOf),
      kunyomi: readings.filter((r) => r.$?.r_type === 'ja_kun').map(textOf),
      meanings,
    });
  }
  return result;
}

module.exports = { parseKanjidic, JOYO_GRADES, JINMEIYO_GRADE };
