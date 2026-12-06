import type { Comparison } from '@/utils/connectors';
import type { TextProbe } from '@/utils/referenceProbe';

/**
 * Sentence endings: a reference page in the Lessons tab (reminders, not lessons, like Making questions). What an ending
 * adds to a sentence: a feeling (ね, よ, かな…) or how sure you are and where you got it (でしょう, らしい, そうだ…).
 * Hand-written, in ruby bracket syntax (utils/ruby.ts). Most items point to a pattern of utils/grammarPatterns.ts; real
 * sentences come from the corpus and the learner's saved lines, by the pattern (narrowed to `search` where the pattern
 * finds several endings, as ne-yo does) or, for かな, by a probe that must end the sentence.
 */

export interface SentenceEnding {
  head: string;
  meaning: string;
  note: string;
  example: { ja: string; en: string };
  /** The pattern that teaches it; it may be one another reference page covers (でしょう, んです: Making questions). */
  patternId?: string;
  /** Only sentences containing one of these spellings (one ending of a pattern that finds several). */
  search?: string[];
  /** No pattern: where the corpus and saved lines find it. */
  probe?: TextProbe;
}

/** Endings that do the same kind of job, and the "Which one?" tables at the end of the group. */
export interface EndingGroup {
  title: string;
  endings: readonly SentenceEnding[];
  compare?: readonly Comparison[];
}

export const ENDING_GROUPS: readonly EndingGroup[] = [
  {
    title: 'Feeling',
    endings: [
      {
        head: 'ね',
        meaning: 'isn’t it?, right?',
        note: 'Shares a feeling or checks something the listener knows too.',
        example: { ja: 'この料理[りょうり]、おいしいですね。', en: 'This food is good, isn’t it?' },
        patternId: 'ne-yo',
        search: ['ね'],
      },
      {
        head: 'よ',
        meaning: 'I tell you, you know',
        note: 'Tells the listener something they don’t know yet.',
        example: { ja: 'あの店[みせ]は月曜日[げつようび]休[やす]みですよ。', en: 'That shop is closed on Mondays, you know.' },
        patternId: 'ne-yo',
        search: ['よ'],
      },
      {
        head: 'よね',
        meaning: '…, right?',
        note: 'Checks that the listener thinks the same: you are fairly sure.',
        example: { ja: '明日[あした]のテストは十時[じゅうじ]からですよね。', en: 'Tomorrow’s test is from ten, right?' },
        patternId: 'ne-yo',
        search: ['よね'],
      },
      {
        head: 'かな',
        meaning: 'I wonder',
        note: 'Wondering to yourself, or casually to a friend. Politely: でしょうか.',
        example: { ja: '明日[あした]は晴[は]れるかな。', en: 'I wonder if it’ll be sunny tomorrow.' },
        probe: { search: ['かな'], forms: ['かな', 'かなあ', 'かなぁ'], at: 'end' },
      },
      {
        head: 'んです',
        meaning: 'it’s that …, you see',
        note: 'Explains, or asks for the story behind something. Casually: の (どうしたの？).',
        example: { ja: '遅[おく]れてすみません。バスが来[こ]なかったんです。', en: 'Sorry I’m late. The bus didn’t come.' },
        patternId: 'n-desu',
      },
      {
        head: 'って',
        meaning: '(they) say …',
        note: 'Casual hearsay at the end: passes on what someone said.',
        example: { ja: 'ミラーさん、今日[きょう]は来[こ]ないって。', en: 'Mr Miller says he isn’t coming today.' },
        patternId: 'tte',
      },
    ],
  },
  {
    title: 'Guessing and hearsay',
    endings: [
      {
        head: 'でしょう',
        meaning: 'probably',
        note: 'A guess. Plain: だろう.',
        example: { ja: 'ミラーさんはもう帰[かえ]ったでしょう。', en: 'Mr Miller has probably gone home.' },
        patternId: 'deshou',
      },
      {
        head: 'かもしれない',
        meaning: 'might, maybe',
        note: 'Less sure than でしょう. Polite: かもしれません.',
        example: { ja: '道[みち]が込[こ]んでいるかもしれません。', en: 'The roads might be busy.' },
        patternId: 'kamoshirenai',
      },
      {
        head: 'はず',
        meaning: 'should be',
        note: 'A conclusion from what you know: a plan, a timetable.',
        example: { ja: '会議[かいぎ]は三時[さんじ]に終[お]わるはずです。', en: 'The meeting should end at three.' },
        patternId: 'hazu',
      },
      {
        head: 'そう',
        meaning: 'looks …, about to …',
        note: 'From what you see. ます-stem or adjective stem + そう.',
        example: { ja: 'このケーキはおいしそうですね。', en: 'This cake looks delicious.' },
        patternId: 'sou-looks',
      },
      {
        head: 'ようだ',
        meaning: 'it seems',
        note: 'A guess from what you notice yourself. Noun + のようだ.',
        example: { ja: '誰[だれ]か来[き]たようです。', en: 'It seems someone has come.' },
        patternId: 'you-da',
      },
      {
        head: 'みたい',
        meaning: 'seems like',
        note: 'The casual ようだ. Noun + みたい, without の.',
        example: { ja: '風邪[かぜ]をひいたみたい。', en: 'I think I’ve caught a cold.' },
        patternId: 'mitai',
      },
      {
        head: 'らしい',
        meaning: 'apparently',
        note: 'From what you heard or read. Noun + らしい, without だ.',
        example: { ja: '駅[えき]の前[まえ]に新[あたら]しい店[みせ]ができたらしい。', en: 'Apparently a new shop has opened by the station.' },
        patternId: 'rashii',
      },
      {
        head: 'そうだ',
        meaning: 'I hear that',
        note: 'Passes on what you heard, often with its source: 〜によると.',
        example: { ja: '天気予報[てんきよほう]によると、明日[あした]は寒[さむ]くなるそうです。', en: 'The forecast says it’ll get cold tomorrow.' },
        patternId: 'sou-hearsay',
      },
    ],
    compare: [
      {
        title: 'はず・でしょう・かもしれない',
        heads: ['はず', 'でしょう', 'かもしれない'],
        rows: [
          { label: 'How sure', cells: ['Sure, from what you know', 'Fairly sure', 'Not sure'] },
          { label: 'Plain', cells: ['はずだ', 'だろう', 'かもしれない'] },
        ],
        examples: [
          { ja: '彼[かれ]は来[く]るはずです。', en: 'He should come.' },
          { ja: '彼[かれ]は来[く]るでしょう。', en: 'He’ll probably come.' },
          { ja: '彼[かれ]は来[く]るかもしれません。', en: 'He might come.' },
        ],
      },
      {
        title: 'そう・そうだ・らしい・みたい',
        heads: ['そう', 'そうだ', 'らしい', 'みたい'],
        rows: [
          { label: 'Based on', cells: ['What you see', 'What you were told', 'What you heard or read', 'What you notice'] },
          { label: 'After a verb', cells: ['ます-stem: 降[ふ]りそう', 'Plain: 降[ふ]るそうだ', 'Plain: 降[ふ]るらしい', 'Plain: 降[ふ]るみたい'] },
          { label: 'After a noun', cells: ['—', '雨[あめ]だそうだ', '雨[あめ]らしい', '雨[あめ]みたい'] },
        ],
        examples: [
          { ja: '雨[あめ]が降[ふ]りそうです。', en: 'It looks like rain.' },
          { ja: '雨[あめ]が降[ふ]るそうです。', en: 'I hear it’s going to rain.' },
          { ja: '雨[あめ]が降[ふ]るらしい。', en: 'Apparently it’s going to rain.' },
          { ja: '雨[あめ]が降[ふ]るみたい。', en: 'Seems it’s going to rain.' },
        ],
      },
    ],
  },
];

export const SENTENCE_ENDINGS: readonly SentenceEnding[] = ENDING_GROUPS.flatMap((group) => group.endings);

/** The "Which one?" tables, in page order. */
export const ENDING_COMPARISONS: readonly Comparison[] = ENDING_GROUPS.flatMap((group) => group.compare ?? []);

/** Patterns an item links to that another reference page covers (Making questions): their sheets point there. */
export const ENDING_PATTERNS_ELSEWHERE: readonly string[] = ['deshou', 'n-desu'];

/** The patterns the page covers (each pattern's sheet links back to the page). */
export const ENDING_PATTERN_IDS: readonly string[] = [
  ...new Set(SENTENCE_ENDINGS.flatMap((ending) => (ending.patternId && !ENDING_PATTERNS_ELSEWHERE.includes(ending.patternId) ? [ending.patternId] : []))),
];
