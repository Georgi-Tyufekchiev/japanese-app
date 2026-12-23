# D4b · N5 example links

## D6 · Kanji spellings that several words share (23 December 2026)

149 N5 words are written like another word (後 あと / のち / ご, 一月 ひとつき / いちがつ). All 1,491 of their example links were read. A second pass looked for any
common word whose kanji stands only inside a longer word read without it; its 118 hits were read too. **96 pairs are wrong** and were added to
`scripts/auditN5/reviewed.json`: the app leaves them out at once, and the next rebuild moves 77 to the word that stands in the sentence and drops 19.

| Wrong | Example | The word there |
|---|---|---|
| A piece of another word | 生 "raw" in 生徒, 形 in 人形, 実 "fruit" in 実は, 女 in 女の子 | 生徒, 人形, 実は, 女の子 |
| Another reading | 一月 ひとつき in 一月に咲きます, 辛い からい in 辛いこと, 後 あと in 後ほど | いちがつ, つらい, のちほど |
| A digit of a bigger number | 二 in 十二時, 三 in 三十分 | 十二, 三十 |
| 四 read よん or よ under し | 四マイル, 四番, 四時間 | none; 四 (し) keeps 3 examples |

- **Kept:** an idiom that has the word itself (口が軽い, 目が回る), a unit in a number (百 in 八百), and lines where both readings are normal: 家 いえ / うち (5), 昨夜 (8),
  ２０歳 (7), 等 (2), 七人 (2), 二家族, and 四 and 九 in counting.
- 伯 (はく) loses its only example, which was 伯父.
- The audit has a new check, `link-read-otherwise`, for N5 words. After a rebuild `scripts/diffN5Links.js` lists its new hits. It cannot see a longer word the
  dictionary does not have (一部屋, ローマ人) or an inflected one.
- **Not read:** the other links of words outside N5.

## D4b · The five links

Three links are recorded as valid variants in `scripts/auditN5/reviewed.json`. Two remain unresolved. None of these five links needs removal based on the evidence available. The separate 27 word-level findings still need review.

| Sentence | Decision | Evidence |
|---|---|---|
| 10092025 | Keep １０ → 十 | In 海から１０キロの所に住んでるよ, 十 supplies ten and キロ supplies kilometres. The English “live” translates 住んでる. |
| 10899748 | Keep どうも | In どうもありがとうございました, どうも intensifies the thanks. The longer expression also fits. |
| 8922561 | Keep いい | 泣けばいい means “it’s OK to cry”. The following んだよ explains or reassures. |
| 104741 | Unresolved | 手を挙げた means “raised a hand”. The stored 上げる fits the meaning, while 挙げる matches the spelling. The two other 手を挙げて sentences are under 挙げる (286481800), whose stored senses do not have raising a hand. The learner sees a right meaning either way. |
| 80089 | Unresolved | にわか雨にあった means “got caught in a shower”. Both 会う and 遭う list this sense. The kana alone cannot distinguish the entries. Avoid teaching “meet someone” here. |
