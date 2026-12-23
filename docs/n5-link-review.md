# N5 example links

## D4a · Rebuild 33248dc

Compared the 14:56 and 21:50 UTC bundles of 23 December 2026 using the same review lists from `33248dc`. All 103 previously stored rejected pairs disappeared. None of the earlier 65 returned. SQLite checks and dictionary invariants passed. Word and kanji rows did not change. The new bundle has 78,161 sentences and 97,840 links, including 7,953 links across 683 N5 words.

The 77 moves and 19 drops in D6 were projections before ranking. Of those 96 pairs, 55 now have their intended target linked, including one target already present. The other 41 have no stored replacement. Across all 103, 36 proposed alternatives without a replacement were already at their limit of 12 or 4 examples, and 12 pairs lacked a proposed target. Never force a replacement past the ranking limit.

The rice sentence 10917230 no longer appears under 半, and 413427 still shows ８時半. The five plain 私 examples and 零時半 (1241107) left the wrong entries. The target entries ご飯, わたし and 零時 already have full example sets. The missing わたくし example is expected and recorded in `reviewedWords.json`.

### Five findings after the rebuild

The audit exited 0 with the original review lists. Comparing reports found two new reading flags. Reviewing all 66 newly stored N5 associations also found a fragment and a typo. The first four, and a fifth found later, are now excluded by `getSentencesForWord` in normal and human-only lookup. The expanded audit exits 1 on this raw bundle until these pairs disappear. No bundled database was edited by hand.

| Sentence | Rejected example | Next build |
|---|---|---|
| 10596523 | 女 within 女の子 | Use the complete 女の子, as in the other D6 girl examples. |
| 13946753 | 九 (きゅう) in 九時間 | Drop the standalone link. The duration is くじかん. 九時 alone would teach a clock time. |
| 112736 | 十 (じゅう) in 十歳 | Use 十歳 (じゅっさい). See the age and duration tables in `utils/numbers.ts`. |
| 1198158 | 九 in a sentence containing 飼っていましが | Drop the example because of the source typo. 九匹 itself is valid. |
| 1049205 | 三 in 三十分 | Use 三十, as in 167013 and 1171027. Found by a second reading of the 66 new links; the audit has no check for it, because 三 reads さん there too. |

The old hand-raising case 104741 remains open. On the next build compare against `33248dc` with the same expanded lists on both sides. Inspect newly visible examples and require zero stored rejected pairs before clearing D4a.

## D6 · Kanji spellings that several words share (23 December 2026)

149 N5 words are written like another word (後 あと / のち / ご, 一月 ひとつき / いちがつ). All 1,491 of their example links were read. A second pass looked for any
common word whose kanji stands only inside a longer word read without it; its 118 hits were read too. **96 pairs are wrong** and were added to
`scripts/auditN5/reviewed.json`. Before ranking, 77 replacements and 19 removals were expected. See the actual stored results above.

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
