import { patternTitleParts, type GrammarPattern } from './grammarPatterns';
import { stripRuby } from './ruby';

/**
 * How a pattern is headed on the phone: its Japanese with a reading over every kanji, then one short English meaning.
 * The titles in utils/grammarPatterns.ts stay plain (search terms and Onigi Reader read them), so the Japanese of the
 * titles that hold kanji is here again with its readings. `npm run grammar:furigana` writes the readings, never a hand
 * or an AI (docs/rules.md 12): add an entry as plain text, then run it with FILES=utils/patternHeadings.ts APPLY=1.
 * Two follow a better source than the script's first choice: 分[ぶん]だけ as in the pattern's own formation, 一か月 as the
 * dictionary's 一ヶ月 (いっかげつ).
 */
const READ_TITLES: Record<string, { ja: string }> = {
  'qword-ka': { ja: '何[なに]か, 誰[だれ]か, どこか' },
  'qword-mo': { ja: '何[なに]も, 誰[だれ]も, どこも' },
  superlative: { ja: '〜で一番[いちばん]〜' },
  'ni-iku': { ja: '〜に行[い]く' },
  'bun-dake': { ja: '〜分[ぶん]だけ / 数[かず]だけ' },
  'giving-polite': { ja: 'いただく / くださる / 差[さ]し上[あ]げる' },
  'keigo-humble': { ja: 'お〜する / 申[もう]す / 参[まい]る' },
  'mae-ni': { ja: '〜前[まえ]に' },
  'ato-de': { ja: '〜後[あと]で' },
  'to-omou': { ja: '〜と思[おも]う' },
  'to-iu': { ja: '〜と言[い]う' },
  hajimeru: { ja: '〜始[はじ]める / 〜終[お]わる / 〜続[つづ]ける' },
  'yoku-zenzen': { ja: '少[すこ]し / たくさん / 全然[ぜんぜん]' },
  'position-words': { ja: 'の上[うえ] / の中[なか] / の前[まえ]' },
  'doko-ka': { ja: 'どこか / 何[なに]か / 誰[だれ]か' },
  'go-de-nan': { ja: '英語[えいご]で何[なん]ですか' },
  'counter-placement': { ja: '数[かず] + counter' },
  duration: { ja: '二[に]時間[じかん] / 三日[みっか] / |一か月[いっかげつ]' },
  'period-ni-kai': { ja: '週[しゅう]に二回[にかい]' },
};

export interface PatternHeading {
  /** The Japanese, in ruby bracket syntax, alternatives joined by ・; null for a title in English alone ("Command form"). */
  japanese: string | null;
  /** One short meaning, sentence case, no Japanese of the title in it. */
  english: string;
}

const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The heading of a pattern's row, sheet and page. A title with no gloss of its own takes the pattern's meaning. */
export function patternHeading(pattern: GrammarPattern): PatternHeading {
  const { pattern: plain, gloss } = patternTitleParts(stripRuby(pattern.title));
  if (plain === null) return { japanese: null, english: sentenceCase(gloss ?? '') };
  const japanese = READ_TITLES[pattern.id]?.ja ?? plain;
  return {
    japanese: japanese.replace(/ \/ |, /g, '・'),
    english: sentenceCase(gloss ?? stripRuby(pattern.meaning)),
  };
}
