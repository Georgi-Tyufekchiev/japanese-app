'use strict';

/**
 * Newspaper frequency rank separating N3 from N2 among kanji on the old level 2 list: the two
 * groups' median ranks are ~480 (N3) and ~890 (N2).
 */
const OLD_LEVEL_2_N3_MAX_RANK = 650;

/**
 * Modern JLPT level (5 = N5 .. 1 = N1) for a kanji. Uses the modern (Waller) level when there is
 * one; otherwise estimates it from the pre-2010 4-level list, following how kanji listed on both
 * map: old 4 -> N5, old 3 -> N4, old 1 -> N1, and old 2 splits into N3/N2 by frequency.
 */
function jlptLevel(modern, old, frequency) {
  if (modern) return modern;
  switch (old) {
    case 4:
      return 5;
    case 3:
      return 4;
    case 2:
      return frequency && frequency <= OLD_LEVEL_2_N3_MAX_RANK ? 3 : 2;
    case 1:
      return 1;
    default:
      return null;
  }
}

module.exports = { jlptLevel };
