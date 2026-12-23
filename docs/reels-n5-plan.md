# KanjiApp action plan for N5 learners

**First release goal** — A beginner can listen, tap a word, save it and answer a question without being rewarded for a known wrong meaning. If the app cannot tell which meaning fits, let the learner listen and explore. Skip grading that word.

**Scope** — KanjiApp on iPhone first. Keep the existing player, offline dictionary, Breakdown, feed and scheduling. Test shared changes against Reader. Leave its UI alone.

**Current state** — Q1a, Q1b, Q2a–d and U1 are built, D1 is reviewed, D2 and D3 are built and wait for a rebuilt dictionary (V1). The 2.30.0 code already includes songs on lesson pages, delayed English on all-known lines and first-answer streak credit. Protect those behaviours in every build. See [the mistake register](japanese-mistakes.md) for the evidence and [the handoff](work-plan.md#3-next) for status.

**What to build first**

1. Make assessment safe. Start with Q1a and Q2a together so real imports supply the signal the grader needs. Ship this repair as soon as its tests and phone checks pass.
2. Make beginner data trustworthy. D1 can run alongside the first step. Fix vocabulary and sentence links at their sources, then verify the rebuilt dictionary separately.
3. Improve the first song. Keep listening quick, make saving deliberate and let a learner understand one line before adding modes or scoring.
4. Connect practice across the app. Use a word from a favourite song in a different context, then check whether the learner can recognize it the next day.

## Give this prompt to either Codex or Claude

> Read docs/reels-n5-plan.md and the latest handoff in docs/work-plan.md. Implement one unfinished task, starting with Q1a + Q2a as one small release unless I give an ID. Check the current code and applicable CLAUDE.md and docs/rules.md sections. Reproduce the problem first. Work in the existing checkout, preserve unrelated edits, and keep the change small. Follow the tests and handoff below. If evidence is missing, record the exact blocker and the next independent task. Never ask me to judge which Japanese answer is correct. Stop after the task and give me a short result.

Share the latest commit and handoff before switching assistants. Keep progress in `docs/work-plan.md` under **N5 Reels**, with one line per step. This file is the specification.

| Order | Task | Recommended effort | Depends on |
|---|---|---|---|
| Q1a + Q2a | Fix two graded errors from import through marking | High | Start here |
| Q1b–c | Isolate translations and verify the assembled feed | Medium | Q1a + Q2a |
| Q2b–d | Correct remaining readings and protect saves | High, one family per session | Q1a + Q2a |
| D1 | Audit N5 vocabulary and sentence links | Medium, read-only | Independent |
| D2 | Repair the vocabulary importer | High | D1 and source evidence |
| D3 | Repair sentence links | High | D1, then recheck after D2 |
| V1 | Verify the rebuilt dictionary and installed app | High | Q1–Q2 and D1–D3 |
| U1 | Fix loading and English controls | Small | Independent |
| U2 | Improve the first song and learning flow | Medium | V1 and U1 |

**Spend limited usage on Q1a + Q2a first.** Use a strong reasoning model for ambiguity, parser changes and release review. A cheaper coding model can run D1a, implement U1 or repeat a well-specified test. If the dictionary sources are blocked, continue Q2 or U1. Keep the dictionary release pending.

## First release and data repairs

The Node integration harness reproduced both wrong graded answers on `2d1f934` and again on `9ddd2f7` (2.30.0). The [reproduction appendix](#reproduction-appendix-for-q1) generated 80 question cards in 20 sessions from 40 deliberately difficult invented lines. This checks known failures. It does not estimate an overall error rate.

### Q1a and Q2a — One complete repair from import to quiz

Use お金がいる (need money) versus 猫がいる (a cat is present), and 橋をかける (build a bridge) versus 電話をかける (make a call). Before the fix, the grader accepted animate existence and hanging up for the first examples. The errors occurred without translation.

- **Importer** — In the Songs code, use the nearby noun, particle and plausible inflected dictionary candidates. Respect explicit spelling. Keep the matched ID, reading, furigana and gloss together. Include 風邪にかかった (caught a cold) versus 時間がかかった (took time). Preserve 走っている and 橋を駆けた. Flag unresolved alternatives on the imported piece, for example with an optional `uncertain` flag. Do not equate every shared reading with ambiguity.
- **Grader** — Filter uncertain choices before deduplication. Recheck at the point of grading. A rejected interaction must not call `recordSongAnswer`, advance the streak, award a pip, record a miss or schedule a retry. If the word also appears in a clear line, keep that line eligible.
- **Manager audit** — Use an unseen inflection, then reload an old format-5 song with user timing marks. Assert a single refresh, intact offsets, correct IDs, a valid Remember question and the accepted choice via `answerQuiz`. No historical reviews should move. Repeat with a fresh import.

The importer, grader and read-only D1 audit can have separate builders. Assign one owner to the shared piece type. Run Q2b and Q2c sequentially when they change the same resolver. Review the combined diff before shipping.

### Q1b and Q1c — Translation isolation and regression audit

1. Turn the first two cases and their controls into permanent tests using `services/db/__tests__/songBreakdown.integration.test.js` and `utils/__tests__/reelsFeed.test.ts`. Check the answer via `isRightChoice`. Capture a failure before changing production code.
2. Trace the selected dictionary entry and alternatives through `utils/songReadings.ts`, `utils/songSenses.ts`, `services/db/songImport.ts` and `services/db/songGlosses.ts`. Retain uncertainty when competing readings or senses remain plausible. Existing `asksMeaning` checks word form, which cannot establish the contextual sense.
3. Apply the same eligibility check to ordinary quizzes, Remember, retries, replacement questions and distractors. When choices run short, show a normal line. In `components/songs/reels/reelsBoot.ts`, separate translations shown on line cards from those allowed to influence word selection. Machine translations may retain their ✦ display and credit on eligible cards. Keep them out of graded gloss fitting. Preserve human translations and context-settled meanings. Keep question construction independent of the EN display switch.
4. Test no translation, a useful translation and a misleading one. Include saved words, fresh words and an ambiguous fragment. Keep a positive assertion that clear words actually generate questions.

**Pass** when neither wrong answer can earn credit, ambiguous choices cannot penalize the learner, correct controls remain testable and playback still works. Report questions retained and skipped. A feed with no questions fails.

### Q2b, Q2c and Q2d — Remaining readings and save behaviour

**Q2b** covers あめ, 段々 and かぎ. **Q2c** covers dates, durations and counters. **Q2d** covers the word panel and saving. Pair each example with a contrasting use and a new sentence withheld from rule development.

- Resolve context before shortening the English gloss. Prefer existing candidates and grammatical evidence. Avoid global substitutions and hard-coded sentences. If ambiguous, offer plausible alternatives and require a sense choice before saving an unresolved ID.
- Verify the tap panel, furigana, Breakdown, quiz and saved word refer to the same entry. Include double-tap, Save all and Undo. Keep an existing list membership intact.
- Check stored imports. Follow `LINES_FORMAT` in `songImport.ts` when stored pieces change. Reopen an older song and confirm timing marks and saved lines survive. Never silently move old reviews between word IDs. Report any suspect historical saves separately.

**Pass** when fresh and previously imported lines agree, the contrasting cases still work, and no uncertain word enters study through bulk save. Check the shared parser only if the error originates there.

### D1 — Build a repeatable, read-only dictionary audit

Use Node 24 and `node:sqlite` in read-only mode. Add a report command that accepts a database path and emits sorted findings with word ID, sentence ID, reason, alternatives and source evidence. Keep long output local. Compare with this baseline.

| Check | Observed |
|---|---|
| N5 words by `vocab_jlpt = 5` | 669, all have a reading and first English gloss |
| N5 words sharing a reading with another dictionary entry | 289, counting distinct entry IDs via integer `id / 100` |
| Sentence links | 7,765 links across 6,040 sentences. All linked surface strings occur in the Japanese. |
| N5 entries with no linked example | 御飯 and だんだん |
| Surface contains kanji absent from all forms of its linked word | 17 links, using 一 through 龯. Review spelling variants individually. |

These are screening counts. Even a surface match can teach a wrong meaning. Inspect all ambiguous N5 source rows and flag unexpected register, part of speech, conflicting senses, date readings and mismatched examples. Classify each finding as confirmed, valid variant or unresolved. D1a is automatic screening. D1b is linguistic review. Record confirmed pairs separately using sentence ID, word ID, surface, reason and alternative ID. Recheck them even if the word later leaves N5. A corrected pair must drop out of the active report. Keep separate totals for checked and unchecked cases. Prioritize material reachable from quizzes, drills and beginner lists.

### D2 — Resolve the intended N5 entry

Inspect `scripts/etl/tanos.js` and `scripts/seed-kanji.js`. The parser drops the third source cell. Kana-only candidates can win before ordinary kanji entries are compared. Verify the pinned page's actual meaning and spelling before changing a level. The archive returned HTTP 403 during planning. Check the local ETL cache or a verified copy of the same snapshot first.

| Investigate | Currently N5 | Candidate for the everyday sense |
|---|---|---|
| かぎ | 163296099 hook | 126049000 key |
| なる | 213826099 archaic usage | 137561000 become |
| だんだん | 254618099 thanks | 159735000 gradually |
| かける | 220896099 span a bridge | 120761000 hang or call |
| かかる | 160950099 contract illness | 120759000 take time or money |

These are **candidates**, not instructions to swap IDs. The lists are unofficial. Keep legitimate rare meanings searchable. Preserve both meanings where the source supports both. Add minimal test fixtures in `scripts/etl/__tests__/tanos.test.js`, verify the chosen entry against JMdict and the list, and pin reviewed cases in the existing golden-word checks. Review every changed level, including N4–N1. Never edit the binary directly.

### D3 — Correct sentence-to-word associations

Start with exact pairs from the bundled database. Numbers below are sentence ID → linked word ID.

- `10901877 → 163296099` — a house key under hook. Preserve the actual hook in 103990.
- `124379 → 213826099` — 冬になると息が白くなる under archaic なる. Preserve the literary use in 75317.
- `82637 → 129133000` — a bee sting under 差す. Compare 刺す, ID 130647000, which includes “to sting”.
- `100180 → 220896099` — 掛けた with a ladder under building a bridge. Preserve the bridge in 96690.

Trace each to the Tanaka index or supplementary parser links in `scripts/etl/sentences.js` and `tatoebaLinks.js`. Respect explicit spelling, reading and sense evidence. Correct or omit the wrong association while retaining other valid links. Avoid deleting whole sentences. Add positive and negative integration checks for each pair. Recheck that affected examples reach the right word card.

### V1 — Release only after evidence

- Keep a baseline copy of the old dictionary outside the checkout. Follow `docs/rules.md` for `npm run db:build`, `npm run db:diff -- <old.db> <new.db>`, breakdown snapshots and parser evaluation. Review every unexplained change. Preserve IDs, attribution and learner data. Keep existing quality budgets and validation intact.
- Rerun D1 and the Q cases against the rebuilt database. Require zero known wrong graded answers in these fixtures and zero confirmed bad links in the reviewed set. Record unresolved items and exclude unreliable cases from graded use. Have a separate reviewer check each disputed correction against sources and contrasting usage. Model agreement alone is insufficient.
- On the installed iPhone, try an existing import and a new one. Play, tap, save, undo, reopen, answer a quiz, then inspect My words and Review. Verify playback fallback and translation behavior. Record pending device checks separately. A beginner should only need to verify interactions.

## Phone experience

### U1 — Fix the two misleading states

In `ReelsScreen.tsx` distinguish load failure with Retry, empty library with Add, and no eligible lines with a useful next action. In `ReelsPlayer.tsx` and `Rail.tsx`, use the current phrase's translation availability independently of the global EN preference. Test a mixed feed, a failed load followed by retry and an unanswered quiz. No premature answers or lost EN preference.

### U2 — Make the first five minutes useful

First try one easy song on the installed phone. Keep the existing dark player. Offer a direct route to the existing album picker and a clear way to add a favourite song. Guide the first tap, replay and single-word save. Surface the existing Breakdown explanation of one useful ending. Label pips as encounters and distinguish successful recall. Preserve existing save destinations and Undo.

**Pass** when a first-time learner can play a line, explain one word, find it again and recognize it in another context. If they struggle, fix the observed step before adding modes. Defer Discover/Learn, bookmarks, coverage scores and shadowing until the first release has been tried.

### U3 — Decide what earns a place on the phone

Try these in order after the quality checks. Keep the existing dark player, Replay, furigana, timing tools and Breakdown. Avoid extra tabs.

| Experiment | Decision rule |
|---|---|
| Save one word or bookmark a line | A beginner can keep a favourite line without starting a review backlog. Reuse existing saved lines where appropriate. |
| Cross-song recall | A word met in one chorus comes back in a different line or verified sentence. Keep exposure separate from successful recall and FSRS. |
| Today and Lessons | Reuse the lesson song links. Offer one optional revisit on Today, with no duplicate practice log or streak credit for listening. |
| Vocabulary coverage | Show recognized word occurrences with a visible denominator and unknowns. Verify repeated choruses and unresolved tokens. Never claim a percentage of comprehension. |
| Discover and Learn | Test a relaxed feed and a short guided session only if real use shows that compulsory questions interrupt listening. Share the same player and safety checks. |

Defer speed controls, shadowing and new grammar explanations until phone testing shows a need. Follow the existing source requirements for Japanese teaching material.

## Checks and handoff for every task

Run focused tests during development, for example `npm test -- --runInBand --runTestsByPath services/db/__tests__/songBreakdown.integration.test.js utils/__tests__/reelsFeed.test.ts`. Run `bash scripts/check.sh` before declaring work complete, plus `npm --prefix reader run build` for shared changes. On this cloud machine use `export EXPO_NO_TELEMETRY=1 npm_config_cache=/workspace/.npm-cache`. Report failures and skips accurately. Keep CI, test configuration and release versions untouched.

Update the relevant feature doc and `docs/testing-checklist.md` where applicable. Record the following in `docs/work-plan.md` and send the same short handoff to the learner.

```text
Task / status / revision or uncommitted files
Before → after, with one concrete example
Tests passed, failed, skipped / phone checks pending
Unresolved evidence or blocker
Next task ID and first file to open
```

## Reproduction appendix for Q1

Use the existing song integration harness. Import these invented lines as one synced song, one line every five seconds starting at zero, duration 210 seconds. No video or translations. Run `songPhrases` then `startSession` with empty knowledge and saved history, dictionary word costs, null lesson, seeds 1–20 and the initial 30 cards each. Seeds 2 and 17 exposed the respective quiz errors on the baseline. Assert the semantic outcomes independently of card order.

```text
家のかぎをなくした
ドアの鍵を開ける
かぎに服をかける
春になる
先生になりたい
電話が鳴る
だんだん寒くなる
段々暗くなった
駅まで十分かかる
時間がかかる
風邪にかかった
電話をかける
めがねをかける
橋をかける
いすにかけてください
あめが降っている
あめを食べた
きょうはいい天気だ
明日は何曜日ですか
一日中雨だった
今日は一月一日です
一人で行く
二人で帰ろう
この店は人気がある
友達に会いたい
ここではきものを脱ぐ
花が好きです
シャツを着る
紙を切る
何時に起きる
電車に乗った
学校に行っている
猫がいる
お金がいる
雨がやんだ
水を飲みたい
今日は大丈夫
もう帰っちゃった
よくわかんない
君を待ってる
```
