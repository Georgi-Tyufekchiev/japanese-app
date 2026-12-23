# KanjiApp · next iPhone builds

Based on main at `a0698a9` (PRs #13–17) plus the N5 lookup and song fixes. Record completed work and the next step under **N5 Reels** in [work-plan.md](work-plan.md). The [first plan](reels-n5-plan.md) holds the original 40-line reproduction.

## What changed

| Commits | Already built | Still worth testing |
|---|---|---|
| `bc9bc1d`, `257aefd` | Contextual readings, ungraded ambiguous words, “Which word?”, translation isolation | Word boundaries upstream of these decisions and old imports on a phone |
| `7291151` | Loading errors and per-line EN state | VoiceOver, missing translations and the three-second delay for known lines |
| `37a1fc8`, `a7aa469`, `402c148` | N5 audit, reviewed links and level assignment | Newly selected examples after rebuilding |
| `7f33597`, `fb10fcd` | Rebuilt dictionary and derived data | Installed dictionary upgrade, saved history and the next review batch |
| `a0698a9` | U2 album picker, one-time cues and Met/Recognised | First launch and returning learners on iPhone |

**Next session** — Use the [Claude handoff](claude-reels.md) for Q3 and D5. The owner handles D4a locally. [Phone checks and startup measurements](reels-phone-plan.md) can proceed independently. Keep generated reports and private lyrics local.

## D4 · Close the gap after the rebuild

**D4a · Lookup fixed, rebuild pending.** Before adding the rice correction on top of PR #17, `node scripts/auditN5.js --json /tmp/n5.json` exited successfully. It scanned 683 N5 words and 7,966 links across 6,153 sentences. None of the 65 previously rejected pairs remained. It reported 32 open findings. Those flags can overlap.

Sentence **10917230** links **はん** inside **ごはん** to **半** (147875000, half). The sentence is about bread and rice. This is the only word link stored for that sentence. Reproduce with the built database.

```sql
SELECT sw.sentence_id, sw.surface, w.id, w.word, w.reading, s.japanese
FROM sentence_words sw JOIN words w ON w.id = sw.word_id
JOIN sentences s ON s.id = sw.sentence_id
WHERE sw.sentence_id IN (10917230, 413427);
```

The review list now rejects this pair. The shared example query excludes it before ranking. Integration tests cover the query, the rebuild correction to the complete ごはん (ご飯, 127059000) and both kanji and kana half-hour controls. The current bundled database still contains the bad pair, so the raw audit should fail.

1. With dictionary sources available, save a copy of the old database. Regenerate Tatoeba links with `npm run tatoeba:link` for `LINK_RULES` 3 before `npm run db:build`. Use `npm run db:diff -- <old.db> assets/dict.db` to compare builds and refresh derived files per the build instructions.
2. Repeat the SQL above. Verify the wrong link is absent, any rice link spans the whole word and ８時半 survives. Review replacement examples for 半.
3. Expect 私 (わたくし, 284239000) as a new `n5-no-example` flag: its five sentences move to わたし. 零時半 (1241107) moves to 零時. The 96 pairs of [D6](n5-link-review.md) move or go as well; read the new `link-read-otherwise` hits, which are new sentences coming into view. Then add the わたくし verdict to `scripts/auditN5/reviewedWords.json`.
4. Run `node scripts/auditN5.js` and the integration tests. Require zero confirmed wrong pairs before shipping the new database.

**D4b · Reviewed.** [Five sentence links](n5-link-review.md) yielded three valid and two unresolved decisions. [27 word flags](n5-word-review.md) covered 26 IDs. D5 tracks the remaining evidence needs.

**D4c · Compare rebuilds.** Save each report with `node scripts/auditN5.js --json <file>`. Run `node scripts/diffN5Links.js before.json after.json` to list new sentence flags by reason, word ID, sentence ID and surface. The comparison skips reviewed valid examples. Always check the audit exit status separately, since a previously reported wrong pair can still be present.

## P1 · Stop teaching fragments as words

All three cases have song import tests. Format 8 refreshes older songs on load. The timing tests cover formats 5–7. Q3 extends the original 20-seed comparison to the new cases.

| Imported line | Contrasts to test |
|---|---|
| このままいる | このままでいる, ここにいる and お金がいる |
| このままいれたら | Unresolved without context. Compare このままでいれたら, これをこのままいれたら and 箱に入れたら |
| あとは任せた | “The rest” in あとは任せる and “after” in 雨のあとは晴れ |

Trace the shared breakdown, song corrections, word panel, graded choice and saved ID. A missing particle or colloquial form can leave more than one defensible answer. Preserve ambiguity when necessary. Use invented lines for tests. Require a second example outside the development set. Replay the existing 20 seeds and check actual wrong feedback, questions retained, skipped targets and practice logging. Keep ordinary grammar, reading and Reader tests green. If the shared parser changes, follow the evaluation and relinking steps in [rules.md](rules.md) before the next dictionary build.

## V1 and P2 · Verify the phone and measure the delay

**V1, pending on device.** Use the [phone checklist](testing-checklist.md) for dictionary upgrade, old timing, “Which word?”, double tap, bulk save, Undo and VoiceOver. Compare an old song and a new song. Confirm a skipped word does not count toward the streak. Record the installed build and what was actually checked. The learner checks behaviour. The builder verifies Japanese against sources.

**P2, measurement first.** In `reelsBoot.ts` measure tap to first readable card separately from first audio. Compare one song with the mixed feed at 1, 10 and 74 songs, cold after a dictionary upgrade and warm on reopen. Record three runs per condition and the slowest stage. Use local timings only. If old imports dominate, investigate staged refresh. If video dominates, preserve fast text and replay while video loads. Require an improvement in the measured bottleneck with no stale answers, broken timing or lost recent-card history before adding caching.

## U2 · Verify the first five minutes on iPhone

- On a fresh install, choose an album in Reels or use “Add a song”. Cancel and retry. Play a line, tap a word, save it and replay without losing the line.
- Check each cue appears once. With words already saved, expect only the ending cue. Try a supported 〜たい, 〜ている or ない meaning and open Breakdown. Check a lookalike with a different meaning stays quiet.
- Repeat a chorus and check “Met”. Answer incorrectly then retry. Check “Recognised” in the word panel and My words only after a first-try success on the latest question. Reopen the app and check again.

## U3 · Choose one experiment after phone feedback

- If saving feels costly, prototype bookmarking a line without adding vocabulary to review. Inspect existing saved-line storage and sync before adding a new data model.
- If song selection is hard, rank by clear words already known, lesson reach and available translations. Show a useful example line first. Compare repeated versus distinct lines, and show unrecognized tokens separately. Label any percentage “Vocabulary coverage”. Avoid implying comprehension.
- If quizzes interrupt listening, compare a listening-only session with the existing mixed feed. Preserve current defaults and share the player. Add loop or slower playback only if the player supports accurate timing. Try shadowing without recording or grading pronunciation.

Pick the experiment that addresses an observed problem. Record the outcome before introducing another mode.
