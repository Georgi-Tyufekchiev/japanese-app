/**
 * The textbook words each lesson page starts from; "Add course lists" (Lists screen) puts a lesson page's words, these
 * and the learner's notes', in the lesson's list (`addCourseLists`). Entries are
 * dictionary forms (the books teach ます-forms: 起きます -> 起きる) with the reading where a spelling has
 * several. `coursePresets.integration.test.js` checks that every entry is exactly one dictionary word.
 *
 * Only the lessons that have been checked against the book are listed; add more as they are reached.
 */

export interface PresetEntry {
  text: string;
  reading?: string;
}

export interface PresetLesson {
  lesson: number;
  /** Verbs and adjectives introduced in the lesson. */
  words: PresetEntry[];
  /** Greetings and set phrases from the lesson's vocabulary and conversation. */
  expressions: PresetEntry[];
}

export interface CoursePreset {
  id: string;
  title: string;
  /** Prefix of the list names: "MNN · verbs". */
  short: string;
  lessons: PresetLesson[];
}

const e = (text: string, reading?: string): PresetEntry => (reading ? { text, reading } : { text });

export const COURSE_PRESETS: readonly CoursePreset[] = [
  {
    id: 'mnn1',
    title: 'Minna no Nihongo I (2nd edition)',
    short: 'MNN',
    lessons: [
      {
        lesson: 1,
        words: [],
        expressions: [e('初めまして'), e('宜しく', 'よろしく'), e('お願いします'), e('失礼', 'しつれい'), e('幾つ', 'いくつ')],
      },
      {
        lesson: 2,
        words: [],
        expressions: [
          e('どうぞ'),
          e('どうも'),
          e('ありがとうございます'),
          e('違う', 'ちがう'),
          e('世話', 'せわ'),
          e('そうです'),
          e('こちら'),
        ],
      },
      {
        lesson: 3,
        words: [],
        expressions: [e('済みません', 'すみません'), e('いらっしゃいませ'), e('見せる', 'みせる'), e('下さい', 'ください'), e('じゃあ')],
      },
      {
        lesson: 4,
        words: [
          e('起きる', 'おきる'),
          e('寝る', 'ねる'),
          e('働く', 'はたらく'),
          e('休む', 'やすむ'),
          e('勉強', 'べんきょう'),
          e('終わる', 'おわる'),
        ],
        expressions: [e('大変', 'たいへん'), e('えっと'), e('畏まりました', 'かしこまりました'), e('ありがとうございました')],
      },
      {
        lesson: 5,
        words: [e('行く', 'いく'), e('来る', 'くる'), e('帰る', 'かえる')],
        expressions: [e('どう致しまして', 'どういたしまして'), e('一人で', 'ひとりで')],
      },
      {
        lesson: 6,
        words: [
          e('食べる', 'たべる'),
          e('飲む', 'のむ'),
          e('吸う', 'すう'),
          e('見る', 'みる'),
          e('聞く', 'きく'),
          e('読む', 'よむ'),
          e('書く', 'かく'),
          e('買う', 'かう'),
          e('撮る', 'とる'),
          e('する'),
          e('会う', 'あう'),
        ],
        expressions: [e('一緒に', 'いっしょに'), e('分かる', 'わかる'), e('花見', 'はなみ')],
      },
      {
        lesson: 7,
        words: [
          e('切る', 'きる'),
          e('送る', 'おくる'),
          e('上げる', 'あげる'),
          e('貰う', 'もらう'),
          e('貸す', 'かす'),
          e('借りる', 'かりる'),
          e('教える', 'おしえる'),
          e('習う', 'ならう'),
          e('掛ける', 'かける'),
        ],
        expressions: [
          e('いらっしゃい'),
          e('頂きます', 'いただきます'),
          e('ごちそうさまでした'),
          e('失礼します', 'しつれいします'),
          e('如何', 'いかが'),
          e('ごめんください'),
          e('素敵', 'すてき'),
        ],
      },
      {
        lesson: 8,
        words: [
          e('ハンサム'),
          e('綺麗', 'きれい'),
          e('静か', 'しずか'),
          e('賑やか', 'にぎやか'),
          e('有名', 'ゆうめい'),
          e('親切', 'しんせつ'),
          e('元気', 'げんき'),
          e('暇', 'ひま'),
          e('便利', 'べんり'),
          e('素敵', 'すてき'),
          e('大きい', 'おおきい'),
          e('小さい', 'ちいさい'),
          e('新しい', 'あたらしい'),
          e('古い', 'ふるい'),
          e('いい'),
          e('悪い', 'わるい'),
          e('暑い', 'あつい'),
          e('熱い', 'あつい'),
          e('寒い', 'さむい'),
          e('冷たい', 'つめたい'),
          e('難しい', 'むずかしい'),
          e('易しい', 'やさしい'),
          e('高い', 'たかい'),
          e('安い', 'やすい'),
          e('低い', 'ひくい'),
          e('面白い', 'おもしろい'),
          e('美味しい', 'おいしい'),
          e('忙しい', 'いそがしい'),
          e('楽しい', 'たのしい'),
          e('白い', 'しろい'),
          e('黒い', 'くろい'),
          e('赤い', 'あかい'),
          e('青い', 'あおい'),
        ],
        expressions: [e('そろそろ'), e('そうですね'), e('結構', 'けっこう'), e('慣れる', 'なれる'), e('一杯', 'いっぱい')],
      },
      {
        lesson: 9,
        words: [
          e('分かる', 'わかる'),
          e('有る', 'ある'),
          e('好き', 'すき'),
          e('嫌い', 'きらい'),
          e('上手', 'じょうず'),
          e('下手', 'へた'),
        ],
        expressions: [e('残念', 'ざんねん'), e('駄目', 'だめ'), e('ちょっと')],
      },
      {
        lesson: 10,
        words: [e('いる'), e('色々', 'いろいろ')],
        expressions: [],
      },
      {
        lesson: 11,
        words: [e('掛かる', 'かかる')],
        expressions: [e('行ってらっしゃい', 'いってらっしゃい'), e('行って来ます', 'いってきます')],
      },
      {
        lesson: 12,
        words: [
          e('簡単', 'かんたん'),
          e('近い', 'ちかい'),
          e('遠い', 'とおい'),
          e('速い', 'はやい'),
          e('早い', 'はやい'),
          e('遅い', 'おそい'),
          e('多い', 'おおい'),
          e('少ない', 'すくない'),
          e('暖かい', 'あたたかい'),
          e('涼しい', 'すずしい'),
          e('甘い', 'あまい'),
          e('辛い', 'からい'),
          e('重い', 'おもい'),
          e('軽い', 'かるい'),
        ],
        expressions: [e('只今', 'ただいま'), e('お帰りなさい', 'おかえりなさい')],
      },
    ],
  },
];

/** The course-wide list names: the three earlier versions made (left to the learner now), and where old lists' kanji go. */
export function courseListNames(preset: CoursePreset) {
  return {
    verbs: `${preset.short} · verbs`,
    adjectives: `${preset.short} · adjectives`,
    expressions: `${preset.short} · expressions`,
    /** Where kanji from the old per-lesson lists are kept when those lists are removed. */
    kanji: `${preset.short} · kanji`,
  };
}

/** Names of the per-lesson lists earlier versions created ("MNN 4 · verbs & adjectives"), for cleaning up. */
export function oldLessonListNames(preset: CoursePreset): string[] {
  return preset.lessons.flatMap((l) => [
    `${preset.short} ${l.lesson} · verbs & adjectives`,
    `${preset.short} ${l.lesson} · expressions`,
  ]);
}
