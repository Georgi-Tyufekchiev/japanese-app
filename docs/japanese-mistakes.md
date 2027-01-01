# Japanese learning errors and regression checks

Read this before changing song parsing, vocabulary levels, dictionary import, example links or graded choices. This is a record of what went wrong, including cases still awaiting repair. See [the work plan](work-plan.md) for what has shipped or passed.

## How to use this file

1. Reproduce the smallest invented example against the real dictionary. Record the text, actual reading, word ID, short meaning and where the learner sees it. A bad vocabulary level, wrong word in a sentence and wrong graded answer have different causes.
2. Verify the intended entry using dictionary senses and the sentence's grammar. Include the competing sense in a second example. Leave doubtful readings ungraded. Do not rely on a beginner, an English keyword or a model's confidence to certify Japanese.
3. Add a failing test in the owning suite. Check both the positive case and the contrast, then try another inflection or noun. For a wrong answer, exercise the actual grader. Check saved IDs as well as text. Never make a test pass by removing all questions.
4. Fix the earliest faulty decision. Recheck previously imported lines when stored pieces change and keep the learner's history intact. Record the test and any unresolved cases here. Keep the historical example after the fix.

## Cases observed in the original app

Baseline `2d1f934`. Both graded errors were reproduced again on `9ddd2f7` (2.30.0). Examples below are diagnostic sentences. An ID refers to a dictionary spelling. It is not a permanent ban on that word.

| Example | What went wrong | Check this contrast | Evidence |
|---|---|---|---|
| お金がいる | Reels awarded credit for animate existence (157798099). The intended verb is 要る (154664000), need. | 猫がいる really does mean a cat exists. Preserve 歩いている. | Graded error, fixed in Q2a |
| 橋をかける | Reels awarded credit for hanging up (120761000). Building a bridge uses 架ける (220896099). | 電話をかける is making a call. 服をかける is hanging clothes. | Graded error, fixed in Q2a |
| 風邪にかかった | The word panel data selected time or money (120759000) instead of catching an illness (160950099). | 時間がかかった took time. | Import error, fixed in Q2a |
| あめが降っている | Candy instead of rain. | あめを食べた is candy. | Import error, fixed in Q2b |
| 段々暗くなった | ギザギザ and notches instead of だんだん and gradually. | Kana だんだん寒くなる worked already. | Import error, fixed in Q2b |
| 今日は一月一日です | いちにち instead of the calendar day ついたち. | 一日中 is all day. | Import error, fixed in Q2c |
| 駅まで十分かかる | Sufficient instead of ten minutes in a journey. | 十分な時間 is enough time. 三分 can also be misread as division into thirds. | Import error, fixed in Q2c |

**Found and fixed on the way (Q2a–c)** — Each has its contrast in `services/db/__tests__/songBreakdown.integration.test.js`.

| Example | What went wrong | Check this contrast |
|---|---|---|
| 壁に絵をかけた | "Can scratch", and then taken for the set phrase 絵を描く. | 絵をかく is to draw; 頭をかく is to scratch. |
| 鍵をかける, 声をかける, 迷惑をかける, 塩をかける | All "to hang up". | 服をかける is. |
| あれは何 | The command "be!" of ある. | 光あれ is that command. |
| 三分待って, 一分だけ | Trisection; one tenth. | 三分の一 is a third. |
| 五分後 | 後 read あと. | 雨の後で is あと. |
| 三回目 | 目 as "eye". | 目を閉じて. |
| 百回, 八百, 三匹 | ひゃくかい, はちひゃく, さんひき. | 二回, 二百, 二匹 change nothing. |
| 午前2時 | 時 read とき. | あの時 is とき. |

A word nothing around it settles (いるよ alone, 君とあった日) stays open and is not graded.

**Found by the quality report (24 December 2026)** — Kinds of error, each with a contrast. Pinned by `reelsContextAudit`, `gradedQuestions`, `wordContext` and `grammarDrill.integration.test.js` in `services/db/__tests__/`.

| Example | What went wrong in 3.0 | Check this contrast |
|---|---|---|
| あしたは何日ですか | した graded as "to do": a common word in kana lost to its scraps. | 宿題をした is する. |
| 電車はもういっぱいです | Graded as "one cup": もう alone decided. | 水をもういっぱいください is a cup. |
| あの人は何人ですか | Graded as "how many people". | 何人来ますか is a count. |
| いいえ、結構です | Choice shown as "is no": the label was cut at a comma. | Any meaning with a comma or a note. |
| 医者になって | Read as 泣く "to cry": って was taken for the て-form of every く-verb. | 泣いて, and 行って of 行く. |
| あれは何ですか | Read as the command of ある. | 光あれ. |
| 絵をかく beside "to draw" | A wrong choice that was right too. | "to write" beside "to eat" stays. |
| 止まらない | Asked as "to stop". | 止まって, 止まった stay askable. |
| 部屋に / 部屋で before some verbs | The grammar drill offered a particle that was also right. | 学校に行く with を offered. |
| 食べません, 行きませんでした | Asked as "to eat", "to go": "Polite negative" was taken for "Polite". | 食べます, 行きました stay askable. |
| 本を何冊かいましたか | か + いました, "to be". | 犬がいました; 猫が何匹かいました. |
| ここまできた | ま + できた, "to be able to". | やっとできた. |
| おれたちは友達だ | おれ read as the stem of 折れる, "to break". | A stem with no noun written the same. |
| 犬 "dog familiaris)" | A note inside a note was cut in half. | "(public) park", "to make (a phone call)". |

## Song word boundaries

**このままいる** — Treating the second ま as the start of まいる (参る, “to go”) hid いる (“to be”). In songs, check the exact pieces この + まま + いる and the imported word ID 157798099. Preserve actual 参る in すぐまいる. Check the longer line しばらくこのままいるよ and older imports with timing marks.

**このままいれたら** — The same bad boundary produced 参る. The corrected いれたら can mean “if I could stay” or “if I put it in”. Offer both and skip automatic saving and grading when unresolved. Compare このままでいれたら and これをこのままいれたら.

**あとは任せた** — 後 (あと) was already the right dictionary ID. Its first gloss “behind” was wrong here. Check “the rest” in あとは任せた and “after” in 雨のあとは晴れ. Test the displayed gloss even when IDs match.

## Dictionary and sentence links

**A kanji inside another word** — 生 in 生徒, 実 in 実は, 十 in 十日: the link is to a word the sentence does not have. 96 pairs rejected ([review](n5-link-review.md)). Pinned by the same two tests.

**私 under わたくし** — A plain 私 reads わたし. わたくし needs kana or a stated reading, so its five kanji-only examples are rejected. Same for 零 in 零時半: れいじ, not ゼロ. Pinned by `examples.integration.test.js` and `linkReview.integration.test.js`.

**D4a · Fixed in 33248dc** — Sentence 10917230 no longer links はん inside ごはん to 半. Preserve the genuine half-hour in 413427. [Review the replacement examples](n5-link-review.md) after every build. The ranking limit can expose new errors even when every earlier correction worked.

A correct surface spelling can still point to the wrong sense. Compare sentence ID 10901877 (house key) with 103990 (hook), 124379 (become) with 75317 (literary なる), and 100180 (ladder) with 96690 (bridge). Sentence 82637 also links a bee sting to 差す instead of 刺す. Of 17 flags for unexpected written kanji, 14 had an alternative spelling within the same entry. Never drop those links automatically. Review these in the [data plan](reels-n5-plan.md) before changing any N5 level. These examples remain dictionary review items even when Reels gets the same word right.

**Kinds of wrong links (D1 review)** — 65 pairs are confirmed in `scripts/auditN5/reviewed.json`, each with its reason and the right word where there is one. They fall into five kinds, and a repair has to answer for each:

| Kind | Example (sentence → linked word) | Contrast that must stay |
|---|---|---|
| Same kana, another word | 2660422 やさしい人 → 易しい easy; 7562229 攻撃をかわした → 川 river | 易しい問題, 川 itself |
| Same kanji, another reading | 100266 風邪でつらい思い → からい spicy; 127129 値段の高い方 → かた person | 199884 辛いカレー, 2412133 日本の方 |
| Cut out of a longer word | 2196408 きれい → 切る; 1315771 いったい → 要る; 185320 １２人 → ふたり | 切れ, 二人 on its own |
| Across a word boundary | 1614414 コーヒーはいやな → はい yes | はい、そうです |
| Particles read as a conjunction | 187507 アメリカでは → では "well then" | 202136 では始めましょう |

A pair is unresolved, never guessed, when both entries are in use for the sentence (104741 手を挙げる).

## Spoken lines (Breakdown)

| Kind | Was shown | Is |
|---|---|---|
| な after a dictionary form (なめるな) | nothing said | "don't …!" |
| な after an adjective or ない (仕方ないな) | "don't" | "…, huh" |
| ないで at the end | the particle で | a request not to |
| A する noun with its verb (出発した) | "was departure" | "departed" |
| A noun also a な-adjective (危険だ) | "is danger" | "is dangerous" |
| ている after a passive (考えられている) | "can think" | "is thought" |
| A set phrase (気をつけて) | its parts, one by one | one phrase |

## Checks for future builds

**Translation regression (Q1b)** — Machine English could change the accepted word meaning even with EN off. The Reels translation cases in `components/__tests__/reelsScreen.test.tsx` check that only a human translation can change the selected gloss. The two original graded errors occurred without translation; Q2a fixed them.

The tables are a record of observed failures and keep their examples after the fix. The task IDs refer to the [action plan](reels-n5-plan.md).

- Run `npm test -- --runInBand --runTestsByPath services/db/__tests__/songBreakdown.integration.test.js services/db/__tests__/songImport.integration.test.js utils/__tests__/reelsFeed.test.ts utils/__tests__/reelsQuiz.test.ts utils/__tests__/reelsSession.test.ts` for context, cache refresh, choice generation and grading. Verify dictionary suites actually ran.
- Run `node scripts/auditN5.js assets/dict.db` before and after a dictionary change. Compare reviewed evidence by ID. Homophones and spelling variants are leads, not automatic corrections. Keep the full generated report local.
- Run `bash scripts/check.sh` for the release checks. Add the new regression cases to the existing Jest suites so the same command runs them on future builds. A green build establishes only the covered cases. The linguistic review queue still requires inspection.
- For each new error record the old result, intended interpretation, contrasting sentence, failing test and source evidence. Keep real lyrics and private learner data out of fixtures.
