# KanjiApp 3.0.0 · Reels learning audit

Tested main 914ff509 in a disposable checkout. Priority goes to wrong answer keys. All three are repeatable with the bundled dictionary, offline, using the included test. No learner content is required.

| Japanese | Accepted on this build | Expected in this sentence | Feed seed / card |
| --- | --- | --- | --- |
| あしたは何日ですか。 | した = to do | あした is one word meaning tomorrow. The question asks for tomorrow’s date. | 21 / 10 |
| 電車はもういっぱいです。 | いっぱい = one cup | The train is already full. もう means already. | 111 / 25 |
| あの人は何人ですか。 | 何人 = how many people, なんにん | With this singular topic the natural question is about nationality, なにじん. | 21 / 25 |

The app rendered all three incorrect analyses on a 390 × 844 phone layout. The test independently checks the **accepted English options** from the app's quiz logic, including the shortening used on the screen. The screenshots are of Breakdown. The cases were selected to stress the rules. Their frequency says nothing about the error rate in a real library.

**Fixed on 24 December 2026.** The test is now permanent: `services/db/__tests__/reelsContextAudit.integration.test.js`. The rest of this page describes version 3.0.

## Repeat the test

Copy [the fixture](reelsContextAudit.integration.test.js.fixture) to `services/db/__tests__/reelsContextAudit.integration.test.js` (remove the `.fixture` suffix) in a checkout with the usual dependencies and bundled dict.db. Run from the repository root.

    node_modules/.bin/jest --runInBand --runTestsByPath services/db/__tests__/reelsContextAudit.integration.test.js

The file includes all 83 new sentences in their tested order. Only the listed cases and controls have explicit assertions. The release produced 6 failed and 3 passed assertions. Each of the three defects failed both its analysis check and its grading check. One setup check and two contrast cases passed. The separate run of 39 existing suites passed 2,024 tests with a late VirtualizedList warning. The phone render used React Native Web with temporary SQLite profiles. No installed IPA, private songs, audio or video were checked.

## What to fix first

1. Check the word boundaries before grading. Inspect the candidate scoring in utils/sentence.ts and the final pass in utils/wordContext.ts:297–315. Contrast あした with 宿題をした. Check both the whole word and the displayed reading. A fragment of あした must never be drilled as する.
2. In utils/wordContext.ts:92–100 the preceding もう is enough to select a cup. Distinguish an already full train from an extra drink. Keep 水をもういっぱいください as the positive control. Avoid forcing a meaning if the context leaves it unclear.
3. Contrast nationality and a count with 何人来ますか. Check the reading and sense of the whole compound alongside utils/wordContext.ts:248–255. For unresolved cases suppress the question. Inspect utils/reelsFeed.ts:423–425 and utils/reelsQuiz.ts:84–87 for eligibility. Verify the corrected text on existing imported songs too.
4. The earlier refusal case now has the right raw meaning. Breakdown still displays “is no” for 結構です in いいえ、結構です。 See utils/wordContext.ts:84–88, utils/lineBreakdown.ts:54,828 and utils/reelsView.ts:146–149. Preserve polite phrases that contain commas. Check actual display strings separately from raw dictionary glosses.

## Rechecked from the previous audit

The original 63-sentence fixture was reimported. The old “splendid” and “a lot” keys were corrected. The 何ですか reading, 田中 name, 先生に聞く, 風邪をひく and お腹がすく analyses improved. Two new words saved from 静かな音楽を聞く produced one visible saved line with two links. Both entered the fresh queue with that example. Open in Reels returned to song 3, line 2. See saved30, detail30 and reopened30 in the screenshots.
