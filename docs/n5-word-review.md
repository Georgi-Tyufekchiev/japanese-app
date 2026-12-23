# D4b N5 word flag review

## D5 · Settled against the source (23 December 2026)

Every one of the 27 flags was compared with the rows of the N5 page the build reads (Tanos, `source_tanosN5`). **Each word has its own row
there with the spelling or reading and the meaning the app shows, so all levels stay.** The list itself is an unofficial estimate. The verdicts are in `scripts/auditN5/reviewedWords.json`, so
the audit now reports only what is new. The sections below are the first, read-only pass.

| Word | N5 row | Rows of the word it was compared with |
|---|---|---|
| 私 (わたくし) 284239000 | 私 · わたくし · (humble) I,myself | 私 · わたし · I,myself is its own N5 row |
| お皿 129968500 | お皿 · おさら · plate, dish | 皿 is N3 |
| お酒 132901500 | お酒 · おさけ · alcohol, rice wine | 酒 is N3 |
| おじさん 226149099 | 伯父/叔父 · おじさん · uncle,middle aged gentleman | 伯父さん, 小父さん, 叔父さん are N2 |
| おばさん 226150099 | 伯母さん/叔母さん · おばさん · aunt | 伯母さん, 叔母さん are N2 |
| テープレコーダー 107881099 | テープレコーダー · tape recorder | none |

- **わたくし taught わたし.** All five of its example sentences write a plain 私, which the app itself reads わたし. The pairs are rejected in
  `scripts/auditN5/reviewed.json`: the word page shows no example now, and the rebuild gives the sentences to わたし.
- **Open, from reading the code only:** if わたくし is added to a list, the reading drill can show 私 and expect わたくし. わたし is never offered as a wrong answer, so the
  question is fair, but nothing says the formal reading is meant.
- **零時半 stood under ゼロ** (sentence 1241107). Rejected too; the rebuild gives it to 零時 (れいじ).
- **御飯** is the same JMdict entry as ご飯 with the same meanings, and the page writes it 御飯. Its page says "also ご飯", the N5 filter shows only ご飯, and
  the nine sentences with 御飯 in kanji are all 晩御飯 or 夕御飯. No change. ご飯 has 12 linked sentences (22 is its usage). Showing the sentences of the other
  spelling would help 1 N5 word and 244 others, with the highlight and cloze on a spelling the card does not have, so it is not done.
- **零 (れい)** has no example. The 20 sentences with 零 are 零細, 零下, 零度, 零点, 零時, 零れる and one row of numbers (9714208) that does not say whether it is read
  れい or ゼロ. It stays without one; the section is hidden.

Read-only review of the bundled `assets/dict.db` and local audit output. The 27 flags cover 19 shared readings, six register checks and two missing examples. No flags justify changing JLPT levels or deleting dictionary entries from this evidence alone. Proposed disposition is retain pending curriculum/source evidence, with the two no-example cases checked for reusable spelling variants below.

## Homograph flags (19)

| ID · entry | Audit alternative and local evidence | Disposition |
|---|---|---|
| 100043099 · あの (interjection “um/er”) | あの “that/those/the” (100042099), usage 1,345 vs 0 | Retain both senses. Frequency cannot establish a level error. |
| 115352099 · あめ (candy) | 雨 “rain” (117190000), 997 vs 4 | Retain. Distinct written word and meaning. |
| 121317000 · 漢字 | 感じ (121225000), 61 vs 11 | Retain. Distinct words. |
| 126697000 · 戸 | と (conditional particle. 100849099), 14,250 vs 65 | Retain. Kanji noun versus particle. |
| 126806000 · 五 | 御 (prefix. 127019000), 646 vs 84 | Retain. Numeral versus honorific prefix. |
| 127532000 · 厚い | 暑い (134346000), 209 vs 34 | Retain. Thickness versus weather/temperature. |
| 129879000 · 撮る | 取る (132698000), 787 vs 37 | Retain. Photograph/record versus general taking. |
| 131300000 · 歯 | は (topic particle. 202892099), 105,699 vs 69 | Retain. Tooth versus particle. |
| 146114000 · 二 | に (particle. 202899099), 41,841 vs 153 | Retain. Numeral versus particle. |
| 147641000 · 箸 | 橋 (123741000), 165 vs 19 | Retain. Chopsticks versus bridge. |
| 148672000 · 鼻 | 花 (119450000), 359 vs 45 | Retain. Nose versus flower. |
| 151207000 · 辺 | 変 (151064000), 84 vs 8 | Retain. Area/side versus strange. |
| 153287000 · 鳴く | 泣く (122984000), 234 vs 15 | Retain. Animal sound versus weeping. |
| 154664000 · 要る | いる (157798099), 2,838 vs 62 | Retain. Need versus animate existence. This is a genuine distinction to preserve in examples and grading. |
| 155763000 · 零 | 例 (158523000), 38 vs 0 | Retain. Zero versus example are distinct words. Also appears in no-example flags. See below. |
| 157935000 · 三 | さん (honorific. 100534099), 708 vs 79 | Retain. Numeral versus honorific. |
| 157947000 · 四 | 氏, 死, 市, 詩, し (IDs 210113000, 131072000, 130809000, 192995000, 208664099). Each usage 115–226 vs 2 | Retain. Reading collision alone gives no reason to remove the numeral. |
| 161040000 · 点ける | 付ける (149577000), 240 vs 28 | Retain. Turning on/light versus broad attaching entry. Spelling/sense handling merits source review if changing the learner target. |
| 284217499 · コート (court) | コート (104900099, “coat”), 131 vs 7 | Retain both loanword senses. |

## Register flags (6)

All six have `common=0` in the local dictionary and the audit labels them “not a common word.” That metadata alone does not establish that the N5 assignment is wrong. Preserve pending a named JLPT curriculum/source comparison.

| ID · entry | Local dictionary evidence | Disposition |
|---|---|---|
| 107881099 · テープレコーダー | “tape recorder”. Usage 11 | Uncertain level. No change from frequency flag alone. |
| 129968500 · お皿 | “plate/dish”. Usage 13 | Uncertain level. No change from frequency flag alone. |
| 132901500 · お酒 | “alcohol/sake”. Usage 28, polite (`pol`) | Uncertain level/register. No change from frequency flag alone. |
| 226149099 · おじさん | “uncle”. Usage 71. Familiar/honorific family senses | Uncertain level/register. No change from frequency flag alone. |
| 226150099 · おばさん | “aunt”. Usage 33. Familiar/honorific family sense | Uncertain level/register. No change from frequency flag alone. |
| 284239000 · 私 (わたくし) | “I/me”. Usage 5, distinct reading from common わたし | Uncertain reading/register assignment. Source comparison needed. |

## Missing-example flags (2)

| ID · entry | Local evidence | Proposed action |
|---|---|---|
| 127059001 · 御飯 (ごはん) | No linked sentence. Same-reading spelling ご飯 (127059000) has the same two senses (“cooked rice”, “meal”) and 22 links. 御飯 usage is 0. | Do not add a duplicate example or alter links based only on this flag. Treat 御飯 as a spelling variant candidate of ご飯. Verify with dictionary spelling metadata before any aliasing change. No separate example is needed unless the product requires per-spelling examples. |
| 155763000 · 零 (れい) | No linked sentence. Zero/nought sense. Same-reading entries include 例 (158523000, “example”, usage 38), 令, 礼 and 霊. None is evidence for a zero example. | Do not borrow a 例 example. Leave without an example pending a verified zero usage in local sentence data or a suitable sourced example. |

## Disposition summary

Across 26 unique IDs we found **0 confirmed word errors. 19 homograph flags retained as real lexical distinctions. 6 register/level flags uncertain pending curriculum evidence. 1 spelling-variant candidate (御飯) with no duplicate example proposed. 1 missing example (零) left open.** No JLPT levels or dictionary records changed.
