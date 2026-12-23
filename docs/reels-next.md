# Reels · dictionary comparison and regression cases

Use the [roadmap](reels-roadmap.md) for priorities. This file keeps the rebuild procedure and regression cases. The [first plan](reels-n5-plan.md) holds the original 40-line reproduction.

## Earlier builds through PR #17

| Commits | Already built | Still worth testing |
|---|---|---|
| `bc9bc1d`, `257aefd` | Contextual readings, ungraded ambiguous words, “Which word?”, translation isolation | Word boundaries upstream of these decisions and old imports on a phone |
| `7291151` | Loading errors and per-line EN state | VoiceOver, missing translations and the three-second delay for known lines |
| `37a1fc8`, `a7aa469`, `402c148` | N5 audit, reviewed links and level assignment | Newly selected examples after rebuilding |
| `7f33597`, `fb10fcd` | Rebuilt dictionary and derived data | Installed dictionary upgrade, saved history and the next review batch |
| `a0698a9` | U2 album picker, introductory cues and Met/Recognised | First launch and returning learners on iPhone |

Later work through PR #21 includes [Q3](claude-reels.md), [D5](n5-word-review.md) and [D6](n5-link-review.md). Only the owner generates the dictionary. Keep reports and private lyrics local.

## D4 · Close the gap after the rebuild

**D4a · Lookup protected, raw data pending.** For bundle `2026-12-23T14:56:39.683Z` and the review lists at `dd3798c`, 103 of 168 rejected word and sentence pairs are still stored. The other 65 were removed before PR #17. This explains why the previous audit passed and the current one should fail on the same bundle.

The original audit covered 683 N5 words and 7,966 links across 6,153 sentences. Its 32 open findings predate the later verdicts.

In the baseline database, sentence **10917230** links **はん** inside **ごはん** to **半** (147875000, half). The sentence is about bread and rice. This is the only word link stored for that sentence. Reproduce with the built database.

```sql
SELECT sw.sentence_id, sw.surface, w.id, w.word, w.reading, s.japanese
FROM sentence_words sw JOIN words w ON w.id = sw.word_id
JOIN sentences s ON s.id = sw.sentence_id
WHERE sw.sentence_id IN (10917230, 413427);
```

The review list now rejects this pair. The shared example query excludes it before ranking. Integration tests cover the query, the rebuild correction to the complete ごはん (ご飯, 127059000) and both kanji and kana half-hour controls. The current bundled database still contains the bad pair, so the raw audit should fail.

### Comparison sequence

1. **Preserve the baseline.** Keep a copy of the previous database and its version file outside the repository. The owner regenerates Tatoeba links with `npm run tatoeba:link` for `LINK_RULES` 3 before `npm run db:build` and refreshes the derived files. Without a candidate, leave D4a pending.
2. **Compare like with like.** From one checkout, run each command separately against the two saved files. Substitute the actual paths. Use the same audit code and both default review lists throughout. An audit exit of 1 reports a stored rejected pair and still writes the report. An exit of 2 or missing report invalidates the run. Use fresh output filenames.

```sh
node scripts/auditN5.js /tmp/old.db --json /tmp/before.json
node scripts/auditN5.js /tmp/new.db --json /tmp/after.json
npm run db:diff -- /tmp/old.db /tmp/new.db
node scripts/diffN5Links.js /tmp/before.json /tmp/after.json
```

3. **Check the candidate.** Require audit exit 0. The comparison only lists newly flagged links. Inspect the full report for persistent errors, new word flags and `link-read-otherwise` findings. Repeat the SQL above. Verify the [D4a controls](reels-roadmap.md) including replacement examples and the [D6](n5-link-review.md) breakdown. Account for differences from the projected 77 reassignments and 19 removals using actual before and after rows.
4. **Record verdicts after comparison.** Check that the five 私 examples moved to わたし and 零時半 (1241107) moved to 零時. If わたくし (284239000) now has no valid example, document the new `n5-no-example` verdict in `scripts/auditN5/reviewedWords.json` only after confirming the gap. Keep the original reports. Run the integration tests against the candidate bundle, then proceed to V1 if cleared.

**D4b · Reviewed.** [Five sentence links](n5-link-review.md) yielded three valid and two unresolved decisions. [27 word flags](n5-word-review.md) covered 26 IDs. [D5](n5-word-review.md) confirmed the levels for all 27.

**D4c · Compare rebuilds.** The comparison above matches findings by reason, word ID, sentence ID and surface. The two unresolved link decisions remain open.

## P1 · Stop teaching fragments as words

All three cases have song import tests. Format 8 refreshes older songs on load. The timing tests cover formats 5–7. Q3 extends the original 20-seed comparison to the new cases.

| Imported line | Contrasts to test |
|---|---|
| このままいる | このままでいる, ここにいる and お金がいる |
| このままいれたら | Unresolved without context. Compare このままでいれたら, これをこのままいれたら and 箱に入れたら |
| あとは任せた | “The rest” in あとは任せる and “after” in 雨のあとは晴れ |

Trace the shared breakdown, song corrections, word panel, graded choice and saved ID. A missing particle or colloquial form can leave more than one defensible answer. Preserve ambiguity when necessary. Use invented lines for tests. Require a second example outside the development set. Replay the existing 20 seeds and check actual wrong feedback, questions retained, skipped targets and practice logging. Keep ordinary grammar, reading and Reader tests green. If the shared parser changes, follow the evaluation and relinking steps in [rules.md](rules.md) before the next dictionary build.

## Phone work

Use the [device protocol](reels-phone-plan.md) for V1, U2 and P2. The [roadmap](reels-roadmap.md) lists all four U3 options and the conditions for trying one.
