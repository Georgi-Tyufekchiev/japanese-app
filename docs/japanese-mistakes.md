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
| お金がいる | Reels awarded credit for animate existence (157798099). The intended verb is 要る (154664000), need. | 猫がいる really does mean a cat exists. Preserve 歩いている. | Graded error, Q2a |
| 橋をかける | Reels awarded credit for hanging up (120761000). Building a bridge uses 架ける (220896099). | 電話をかける is making a call. 服をかける is hanging clothes. | Graded error, Q2a |
| 風邪にかかった | The word panel data selected time or money (120759000) instead of catching an illness (160950099). | 時間がかかった took time. | Import error, Q2a |
| あめが降っている | Candy instead of rain. | あめを食べた is candy. | Import error, Q2b |
| 段々暗くなった | ギザギザ and notches instead of だんだん and gradually. | Kana だんだん寒くなる worked already. | Import error, Q2b |
| 今日は一月一日です | いちにち instead of the calendar day ついたち. | 一日中 is all day. | Import error, Q2c |
| 駅まで十分かかる | Sufficient instead of ten minutes in a journey. | 十分な時間 is enough time. 三分 can also be misread as division into thirds. | Import error, Q2c |

**Additional review leads** — Test 声をかける (call out to someone), いすにかけてください (take a seat), and context-free いる, かける and かかる. A likely interpretation may be useful for browsing while still unsafe for grading.

## Dictionary and sentence links

A correct surface spelling can still point to the wrong sense. Compare sentence ID 10901877 (house key) with 103990 (hook), 124379 (become) with 75317 (literary なる), and 100180 (ladder) with 96690 (bridge). Sentence 82637 also links a bee sting to 差す instead of 刺す. Of 17 flags for unexpected written kanji, 14 had an alternative spelling within the same entry. Never drop those links automatically. Review these in the [data plan](reels-n5-plan.md) before changing any N5 level. These examples remain dictionary review items even when Reels gets the same word right.

## Checks for future builds

**Translation regression (Q1b)** — Machine English could change the accepted word meaning even with EN off. The Reels translation cases in `components/__tests__/reelsScreen.test.tsx` check that only a human translation can change the selected gloss. The two original graded errors occurred without translation and need separate fixes.

The table is a record of observed failures. The tests for the proposed fixes still need to be added to main. The task IDs refer to the [action plan](reels-n5-plan.md).

- Run `npm test -- --runInBand --runTestsByPath services/db/__tests__/songBreakdown.integration.test.js services/db/__tests__/songImport.integration.test.js utils/__tests__/reelsFeed.test.ts utils/__tests__/reelsQuiz.test.ts utils/__tests__/reelsSession.test.ts` for context, cache refresh, choice generation and grading. Verify dictionary suites actually ran.
- Once D1 adds the proposed audit, run `node scripts/auditN5.js assets/dict.db` before and after a dictionary change. Compare reviewed evidence by ID. Homophones and spelling variants are leads, not automatic corrections. Keep the full generated report local.
- Run `bash scripts/check.sh` for the release checks. Add the new regression cases to the existing Jest suites so the same command runs them on future builds. A green build establishes only the covered cases. The linguistic review queue still requires inspection.
- For each new error record the old result, intended interpretation, contrasting sentence, failing test and source evidence. Keep real lyrics and private learner data out of fixtures.
