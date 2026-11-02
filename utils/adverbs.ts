import type { Sense } from "@/types/kanji";

/**
 * Adverbs that come with a fixed partner later in the sentence (全然 + negative, きっと + でしょう): what to
 * pair them with, what the pair means, and an example. Keyed by reading, so every spelling matches
 * (全然 / ぜんぜん) and words classed otherwise too (なかなか, あまり are also な-adjectives).
 */
export interface AdverbPartner {
  /** Short, for the badge: "+ negative", "+ でしょう". */
  partner: string;
  note: string;
  /** In ruby bracket syntax (utils/ruby.ts). */
  example: string;
}

const NEGATIVE = "+ negative";

export const ADVERB_PARTNERS: Readonly<Record<string, AdverbPartner>> = {
  ぜんぜん: {
    partner: NEGATIVE,
    note: "With a negative: not at all. In casual speech also with a positive: totally (全然大丈夫).",
    example: "全然[ぜんぜん]分[わ]からない。",
  },
  あまり: {
    partner: NEGATIVE,
    note: "With a negative: not very, not much. あまりに(も) with a positive: too.",
    example: "あまり高[たか]くない。",
  },
  けっして: {
    partner: NEGATIVE,
    note: "With a negative: never, by no means.",
    example: "決[けっ]して忘[わす]れない。",
  },
  なかなか: {
    partner: NEGATIVE,
    note: "With a negative: not easily, not readily. With a positive: quite, rather (なかなかいい).",
    example: "バスがなかなか来[こ]ない。",
  },
  すこしも: {
    partner: NEGATIVE,
    note: "With a negative: not in the least.",
    example: "少[すこ]しも寒[さむ]くない。",
  },
  ちっとも: {
    partner: NEGATIVE,
    note: "With a negative: not at all (casual).",
    example: "ちっとも面白[おもしろ]くない。",
  },
  まったく: {
    partner: NEGATIVE,
    note: "With a negative: not at all. With a positive: completely, really.",
    example: "全[まった]く知[し]らない。",
  },
  かならずしも: {
    partner: "+ ～とは限らない",
    note: "With a negative: not necessarily, not always.",
    example: "高[たか]い物[もの]が必[かなら]ずしもいいとは限[かぎ]らない。",
  },
  めったに: {
    partner: NEGATIVE,
    note: "With a negative: rarely, hardly ever.",
    example: "滅多[めった]に休[やす]まない。",
  },
  たいして: {
    partner: NEGATIVE,
    note: "With a negative: not that much, not very.",
    example: "大[たい]して難[むずか]しくない。",
  },
  べつに: {
    partner: NEGATIVE,
    note: "With a negative: not particularly.",
    example: "別[べつ]に問題[もんだい]はない。",
  },
  ほとんど: {
    partner: NEGATIVE,
    note: "With a negative: hardly, almost no. With a positive: almost, nearly all.",
    example: "ほとんど寝[ね]なかった。",
  },
  さっぱり: {
    partner: NEGATIVE,
    note: "With a negative: not at all (especially understanding).",
    example: "さっぱり分[わ]からない。",
  },
  いっこうに: {
    partner: NEGATIVE,
    note: "With a negative: not in the least, still not.",
    example: "一向[いっこう]に良[よ]くならない。",
  },
  きっと: {
    partner: "+ でしょう / だろう",
    note: "Surely: a confident guess, often closed with でしょう or だろう (or a plain statement).",
    example: "明日[あした]はきっと晴[は]れるでしょう。",
  },
  たぶん: {
    partner: "+ でしょう / だろう",
    note: "Probably: a guess, closed with でしょう or だろう.",
    example: "多分[たぶん]雨[あめ]が降[ふ]るでしょう。",
  },
  おそらく: {
    partner: "+ でしょう / だろう",
    note: "Probably, most likely (more formal than たぶん).",
    example: "恐[おそ]らく間[ま]に合[あ]わないだろう。",
  },
  さぞ: {
    partner: "+ でしょう / だろう",
    note: "Surely, must have been: imagining how someone felt.",
    example: "さぞ疲[つか]れたでしょう。",
  },
  もしかしたら: {
    partner: "+ かもしれない",
    note: "Maybe, possibly: closed with かもしれない.",
    example: "もしかしたら来[こ]ないかもしれない。",
  },
  もしかすると: {
    partner: "+ かもしれない",
    note: "Maybe, possibly: closed with かもしれない.",
    example: "もしかすると雪[ゆき]になるかもしれない。",
  },
  まるで: {
    partner: "+ ようだ / みたい",
    note: "Just like, as if: closed with ようだ or みたい.",
    example: "まるで夢[ゆめ]のようだ。",
  },
  ぜひ: {
    partner: "+ ～てください / ～たい",
    note: "By all means: a strong wish or invitation.",
    example: "是非[ぜひ]来[き]てください。",
  },
  どうか: {
    partner: "+ ～てください",
    note: "Please (an earnest request).",
    example: "どうか助[たす]けてください。",
  },
  もし: {
    partner: "+ ～たら / ～ば / ～なら",
    note: "If: announces a condition that follows.",
    example: "もし雨[あめ]が降[ふ]ったら、行[い]きません。",
  },
  たとえ: {
    partner: "+ ～ても",
    note: "Even if: closed with ～ても / ～でも.",
    example: "たとえ高[たか]くても買[か]います。",
  },
  いくら: {
    partner: "+ ～ても",
    note: "With ～ても: no matter how (much).",
    example: "いくら食[た]べても太[ふと]らない。",
  },
  どんなに: {
    partner: "+ ～ても",
    note: "With ～ても: no matter how.",
    example: "どんなに忙[いそが]しくても毎日[まいにち]勉強[べんきょう]する。",
  },
  どうして: {
    partner: "+ ～のですか",
    note: "Why: the question usually ends with のですか / んですか.",
    example: "どうして遅[おく]れたんですか。",
  },
  なぜ: {
    partner: "+ ～のですか",
    note: "Why (more formal than どうして): usually ends with のですか.",
    example: "なぜ日本語[にほんご]を勉強[べんきょう]するのですか。",
  },
  まだ: {
    partner: "+ ～ていない",
    note: "With ～ていない: not yet. With ～ている: still. (Not yet as an answer: まだです.)",
    example: "まだ食[た]べていない。",
  },
  もう: {
    partner: "+ ～た / ～ない",
    note: "With a past form: already. With a negative: no longer, not any more.",
    example: "もう食[た]べました。",
  },
  ぜったいに: {
    partner: "+ ～ない / ～る",
    note: "With a negative: never, absolutely not (絶対に許さない). Without: definitely, for sure (絶対に勝つ).",
    example: "絶対[ぜったい]に忘[わす]れない。",
  },
  ぜったい: {
    partner: "+ ～ない / ～る",
    note: "With a negative: never, absolutely not. Without: definitely, for sure (絶対行く).",
    example: "絶対[ぜったい]行[い]かない。",
  },
  いつまでも: {
    partner: "+ ～ない / ～る",
    note: "For as long as it lasts, forever. With a negative: never (いつまでも色褪せない = will never fade).",
    example: "いつまでも待[ま]っている。",
  },
  まさか: {
    partner: "+ ～ない / ～なんて",
    note: "Surely not, it can't be: surprise at something hard to believe. With なんて: to think that … !",
    example: "まさか彼[かれ]が来[く]るなんて。",
  },
  せっかく: {
    partner: "+ ～のに / ～から",
    note: "With much trouble, specially: ～のに (wasted) or ～から (so let's make use of it).",
    example: "せっかく作[つく]ったのに、誰[だれ]も食[た]べない。",
  },
};

export function adverbPartner(reading: string): AdverbPartner | undefined {
  return ADVERB_PARTNERS[reading];
}

/** An adverb first (全然, ゆっくり), not a noun that can also be used as one (今日, 明日). */
export function isAdverb(senses: Sense[]): boolean {
  const first = senses[0]?.pos[0];
  return first === "adv" || first === "adv-to";
}

/**
 * SQL condition for the Words tab: same rule as `isAdverb`, on words that don't conjugate or only take
 * する (ゆっくり, ゆっくりする).
 */
export const ADVERB_SQL =
  "(w.conjugation IS NULL OR w.conjugation = 'vs') AND json_extract(w.senses, '$[0].pos[0]') IN ('adv', 'adv-to')";
