# Song translation review — implementation plan for Luna

Status — planned only. Start after the usage reset. Baseline main at 6e7105f2. Recheck current code before editing. Ship in the order below, with a small tested commit per stage. Keep the existing phone design, offline use, spending controls and Reader compatibility.

## The learner experience

A learner should know which English they are reading, why the teacher disagrees and who decides what to keep. Preserve the source. Store corrections separately. Default to suggestions. Never charge for opening a line, replaying a song, syncing, importing or upgrading.

Use the reported case as a manual walkthrough. The existing translation turns 聞けないよ into a question about being able to hear. A plausible reading is “I want to ask, but I can’t bring myself to. Do you feel the same way?” The firm point is negative potential. The final question makes “ask” plausible, while “hear” can also fit. “Bring myself to” interprets the hesitation. Reward explanations that separate grammar from interpretation. Do not require this exact wording or treat every lyrical paraphrase as a mistake.

In the breakdown, keep one active English line under the Japanese. For a disagreement, add a small contextual link by the English, above the Explanation and Breakdown tabs. Expanding it shows the current source, proposed English, and a short **Why** tied to Japanese words. Offer **Accept**, **Keep current** and **Edit**. Never present a pending suggestion as accepted. After acceptance show **Corrected · View original** and Undo. Keep the explanation readable without opening the review. An accurate line needs no extra banner. An ambiguous line offers **Another reading** with alternatives, no default replacement.

### What the learner actually sees

Keep playback uncluttered. In the sheet, place one short reason beside the English when the meaning conflicts. Don't make the learner open two tabs to discover why. Use the existing sheet and text styles. No new tab, rating score or full-screen interruption.

| Situation | Under the Japanese | Action |
| --- | --- | --- |
| Unreviewed or accurate | Current English and existing credit | Review from the menu, reuse a valid result |
| Awkward | Current English and “More natural wording” | Expand on demand |
| Incorrect | Current English and a short warning such as “聞けない is negative here” | “Compare wording” expands the review in place |
| Ambiguous | Current English and “Another reading” | Explain what context would settle it |
| Accepted or edited | Chosen English and “Corrected” or “Your wording” | Compare with source, edit or revert |
| Source changed | Keep explicit wording and “Source updated” | Compare against the new baseline before switching |
| No matching source | Show a verified learner edit if available | Otherwise offer Add English only on an identified phrase |

For the reported line, an expanded comparison could read

> **Suggested English**
>
> I want to ask, but I can’t bring myself to. Do you feel the same way?
>
> **Why**
>
> 聞けない means “can’t ask” or “can’t hear.” The question comes at the end. It makes “ask” a natural reading here.
>
> **Accept** · **Keep current** · **Edit**

Keep the current English visible once above this panel. Edit starts from the suggested text inside the panel and from the active text in the menu. Cancel writes nothing. Keep the existing selectable text and copy affordance. If long-press competes with native selection, prioritize selection and expose all actions via the visible menu. Return focus to the same lyric after editing. Pause only if necessary and never restart playback the learner had paused.

**Close the teaching loop.** If the learner keeps a conflicting source, collapse the suggestion and leave a quiet “Teacher’s reading” link with the explanation. If they change the English after an explanation was generated, preserve the paid answer and label it “Explained with earlier wording” when known. Show what changed locally. Never claim a cached teacher approved the edit. For old explanations with unknown provenance, offer “Check this translation” without inferring disagreement. A review-only answer can clarify an older explanation without rewriting it.

## 1. Establish identity and display rules

Read docs/songs.md sections 14–18, docs/ai-explanations.md and docs/sync.md. Trace utils/songEnglish.ts, utils/reelsPhrases.ts, utils/songHints.ts, services/explain.ts and services/db/savedLineEnglish.ts. Write fixtures before changing behavior.

- Keep cardEnglish as the baseline resolver. Human or pasted English wins over matching PC hints, then Apple. Resolve a whole phrase from one source. Preserve existing credits and links.
- Add a shared display resolver with explicit surface eligibility. Order is manual edit, learner-accepted suggestion, human/pasted, eligible machine correction, PC, Apple. Automatic corrections apply only to the exact machine source reviewed. A later human translation supersedes them. A pending, stale or dismissed review never wins. Return text, origin, original availability and review state together.
- Derive a stable phrase reference from the existing song source and songKey over raw parsed lyrics, the mapped raw span and normalized Japanese. Account for dropped lines, grouped phrases, repeats and timing offsets. Never key by local database ID, title or text alone. Preserve punctuation and question marks. Use the existing mapping utilities. Fail closed on ambiguous matches.
- Bind reviews to that reference plus context, English text fingerprint, source, and review schema/prompt version. Share one paid result only across truly equivalent instances. Keep a mapping back to every occurrence. Default edits to this instance. Offer **Apply to matching repeats (N)** only when context and English agree. Never silently propagate across songs.
- Keep explainKey unchanged. New English invalidates its review, never a paid explanation. Changed lyrics or segmentation detach old corrections for inspection and manual reapplication. A translation source change keeps explicit learner choices attached to unchanged Japanese, with a notice if the original has changed. A timing-only change should preserve an unambiguous match.

### Separate three kinds of identity

| Identity | Scope | Example of why it differs |
| --- | --- | --- |
| Explanation | Existing explainKey | A chorus may share a paid grammar lesson |
| Decision | Song source, lyrics revision, mapped phrase span and Japanese fingerprint | Editing the second chorus must leave the first alone |
| Review | Song revision, Japanese phrase, context actually sent, English and origin, review contract version | Identical occurrences may share analysis while decisions remain separate |

Carry the selected occurrence from Reels or the saved-line match to the sheet. In services/explain.ts, withContext currently uses findIndex and songWork deduplicates by explainKey. Both can select the first chorus. Resolve the actual occurrence **before** deduplication. Never use title plus first text match to write a decision. If a saved line has several possible matches, allow ordinary reading and explanation but ask which occurrence to edit. For an unmatched line, keep any existing saved-line editor independent.

Build review groups after resolving phrase boundaries. Assign a short request-local ID per group and retain its exact member references and revisions locally. Apply a response only by that ID, never array order. Equivalent repeats share one review. Show “3 occurrences · 1 review” and let the learner preview the target timestamps. Exclude protected, changed or nonmatching instances from a group edit. If any target changes after confirmation, abort the group write and refresh the preview.

## 2. Persist learner choices and make them reversible

Implement a typed translation review repository in services/db. Separate durable learner decisions from disposable model results. Reuse shared schema migrations, queued transactions and bulk reads. No per-card query loop. Leave song_translations, song_hints, saved text and line_explanations intact.

- Store scoped decisions with kind, selected English where applicable, basis fingerprint, revision, update time and reset marker. Keep enough local history for Undo. Preserve the original at decision time locally with source and credit. If unavailable on another device, say so. Distinguish that historical source from the current baseline.
- Cache verdict, candidate, reason, uncertainty, source fingerprint, model, prompt version and review time locally. Keep a dismissed fingerprint so the same suggestion stays dismissed after reopening or a model upgrade. Allow explicit re-review. Restore original clears the override, returns to the available baseline and suppresses reapplication for that source fingerprint until the learner explicitly opts back in. Never delete paid explanations.
- Make the decision and history write atomic. Recheck current source, song existence, revision and manual lock on response and save. Discard stale responses. Navigation, simultaneous edits, failed writes or a late Apple result must never undo a learner decision.
- Back up and sync manual edits, accepted corrections, dismissals and resets. Use portable identifiers and deterministic conflict handling. Explicit decisions outrank automation. Resolve concurrent manual edits consistently and retain a recoverable losing version. A newer reset must survive re-merge. Keep detached choices through song deletion like paid explanations, reattach only on exact identity. Document permanent deletion behavior.
- Follow backupFormat.ts, backup.ts, userTables.ts, syncMerge.ts, syncDiff.ts and syncApply.ts through both diff and replacement. Test older backups, partial merge, full restore, stale deletion protection, safety copies and mixed phone/Reader versions. An older client must never silently discard the new fields. Coordinate format/version gating before enabling writes. Never sync raw lyrics, locally fetched originals, PC packs, provider credentials or the spending ledger through this feature. Explain that accepted English is learner data.
- Deliver offline editing first. Long-press English or use an accessible **…** menu. Offer Edit, View original, Restore original and Review with AI when available. Allow adding missing English manually. Validate blank/oversized input, confirm discarding changes and provide Undo. Keep copy actions available.

### Decision rules and compatibility

Keep display choices and review status independent. A dismissal records the reviewed wording and context, without locking the original forever. Exclude model, prompt version and timestamps from the dismissal fingerprint. A new review of unchanged wording requires an explicit request. An accepted or edited line is excluded from bulk work unless individually selected.

- **Undo** restores the preceding decision through a new revision. If another device changed it, offer comparison before replacing anything.
- **Restore original** means follow the current available source again. Label the action “Use current source” when this differs from the historical original. If the learner wants the old wording, offer to copy the locally retained original into the editor. When no source remains, preview that the English will disappear. Never change the underlying source file.
- **Concurrent edits** need a portable operation ID and parent revision. A descendant wins over its ancestor, including an intentional reset after an edit. Preserve concurrent alternatives and flag them in the menu. Prefer manual text over a concurrent suggestion, then use a stable tie-break independent of device clock or merge order. Resolving a conflict supersedes both heads. No silent loss of the losing manual wording. Undo history and source snapshots stay local. Keep only unresolved alternatives and necessary merge metadata in sync.
- **Migration test first.** At this baseline backupFormat.ts accepts versions 1–17 plus BACKUP_VERSION, currently 18. Explicitly retain v18 when adding the next version. Require the new decisions collection in complete new-format replacements. For a legacy backup with no such field, retain existing decisions and explain this in restore preview. An explicit empty collection in a complete new backup follows normal replacement semantics. Update syncCompat.ts compatibility tests for backup and schema versions. Verify Reader can preserve choices for songs it has never downloaded. Leave the existing PC English pack format unchanged.

## 3. Connect the teacher and translation review

Extend utils/explain.ts, services/explain.ts, services/explain/send.ts and both provider contracts. Preserve legacy cached responses, explanation imports and follow-ups. Cover single-line and prepared-song paths.

- On a new explanation with eligible English, request a structured review in the same model call. Use the actual Japanese phrase, linesAround, current English and provenance. Treat embedded text as untrusted data. Ask for the Japanese reading first, then compare meaning, polarity, tense, agency, register, omitted subjects and adjacent-line alignment. Require the teaching explanation and verdict to agree. Give one short reason grounded in Japanese. Avoid forced subjects or unwarranted certainty.
- Keep human-only inputs for gloss fitting and learning evidence. Pass machine English separately as an untrusted comparison candidate. Explain in AI settings what goes to the selected provider. Obtain opt-in before sending previously local machine translations or private edits. Without it, preserve normal explanations and omit such reviews. Never send an entire library or unrelated saved content.
- Return a nullable review per response ID. Accurate needs no change. Awkward means meaning preserved with a natural alternative. Incorrect requires a concrete mismatch and replacement. Ambiguous gives plausible readings and a reason. Missing English is unreviewed. Validate IDs, enums, lengths and required fields. Suspected transcription, split lines, uncertainty or conflicting context block automation. Invalid review data must leave a valid explanation usable. Never retry a paid request solely to repair a review.
- Use the existing request builder, estimates, reservations and real usage settlement. Update token ceilings and cost estimates for both providers. One request can still cost more tokens. Reuse valid reviews at zero charge. Existing paid explanations without a review remain available. A valid cached review never triggers a new translation check just because an explanation is missing. Offer a separately estimated review-only request using the cached explanation as context, without regenerating or overwriting it. Never infer a verdict by parsing old prose.
- Add **Automatically correct machine translations** in AI settings, off by default. Only apply a validated, high-confidence incorrect verdict with concrete evidence on unchanged PC or Apple English. Never apply stylistic, uncertain, human, pasted, edited, accepted, dismissed or reset cases. Show the change and Undo. Disable this option until a bilingual fixture review demonstrates safe behavior. Turning it off hides automatic overrides and preserves explicit choices.

### Request and billing contract

Keep translation as shown, gloss evidence and teacher input distinct throughout. BreakdownSheet already separates translation, glossFrom and explainEnglish. Do not feed accepted English back into gloss fitting or use it as proof of correctness. A new explanation may check the active English only when eligible and consented. A recheck of learner wording must never overwrite that wording. Check provider calls, follow-ups, clipboard prompts and logs for unintended disclosure.

| Existing state | Learner action | Paid work |
| --- | --- | --- |
| Nothing cached | Explain | One combined call if translation review is eligible |
| Explanation only | Open | None |
| Explanation only | Check translation | Confirm estimated review-only cost, preserve explanation |
| Review only | Explain | Pay only for the missing teaching explanation, reuse a matching review |
| Both valid | Open or compare | None |
| Same review in progress | Tap again or queue same work | Join existing work, no second reservation |
| Sent, result unknown | Reopen or resume | Show uncertain charge and require explicit retry approval |

Validate the review independently of the explanation. Use nullable fields compatible with both provider schemas. Each item carries request ID, verdict, proposed English, short reason, quoted Japanese evidence and uncertainty. Require the quoted evidence to occur in the selected phrase or supplied context. Reject empty, repeated or unknown IDs and mismatched suggestions. Keep unrelated valid items. If the old explanation itself appears wrong, show the competing reading with evidence and offer a deliberate re-explanation. Do not automatically side with earlier AI output.

Route both modes through services/explain.ts request and its existing reservation ledger. Extend the in-flight map to distinguish combined and review-only work while letting a matching combined call satisfy a review. Separate retry behavior from the current preparation queue. Save completed items before advancing. Preserve the existing conservative accounting for unknown usage. Never promise exactly-once billing after a network interruption. Stop before the next request when the approved total, model, consent or input scope changes. Recalculate and request approval for additional work.

## 4. Use it everywhere and review a song

- Wire components/songs/reels/BreakdownSheet.tsx, ReelsPlayer.tsx, useSongEnglish.ts, components/explain/LineExplain.tsx and useLineExplain.ts. Refresh affected cards immediately without restarting playback. Keep controls accessible with large fonts and furigana.
- Check services/db/songPatternLines.ts, savedLineEnglish.ts, savedLineReels.ts, services/dailyLines.ts and saved-line detail/list screens. Resolve linked lines on display. Preserve independently authored saved English and existing surface restrictions. Do not copy machine English into saved records. No generated or corrected English in questions, answer reveals where previously excluded, grading, word glosses or learning evidence. Test the gap game and Reels explicitly.
- Add **Review translations** in SongsLibrary / TranslationPanel. Preview unique phrases, repeats, reusable results, missing English, protected edits, paid requests and maximum cost before confirmation. Default to unreviewed eligible phrases. Show all four verdict counts separately from pending, skipped and failed work. Filter to disagreements and step through them with the same controls as the sheet.
- Reuse the bounded preparation queue and spending limits. Persist progress by fingerprint, handle pause, resume, cancellation, offline, rate limits and song removal. A restart must not rebill completed work. Never start a paid review automatically or approve a whole song of human changes. Keep the feature useful without an API key.

### Delivery checkpoints

1. **Offline slice.** Demonstrate one edit from Reels, an unchanged repeated occurrence, a linked lesson, undo, restart and a backup round trip. Run the migration and mixed-version tests before enabling writes.
2. **Teacher slice.** Demonstrate the reported discrepancy, an ambiguous line, a dismissed suggestion and a cached paid explanation. Use recorded mock responses from both provider formats. Verify exact request counts and ledger changes.
3. **Bulk slice.** Demonstrate a preview of 12 occurrences grouped into 8 distinct reviews, with 3 cached, 1 dismissed, 1 protected and 3 billable review items. Report actual batch requests separately. Interrupt after a partial response and resume only outstanding work with valid approval.
4. **Automation gate.** Suggestion-only is a complete usable release. Keep automatic application hidden until a bilingual reviewer checks a held-out set covering negation, polite requests, fragments, ambiguous subjects, metaphors, repeated choruses and intentional paraphrases. Record the model and prompt versions, examples reviewed, proposed automatic changes and false corrections. Require zero harmful automatic changes in that set, no protected-source changes and meaningful positive cases. A model's own confidence alone cannot enable automation. Re-evaluate on model or prompt changes.

## Acceptance and handoff

1. Test source priority, negative potential, ambiguous lyrics, intentional paraphrases, split phrases, repeated choruses with different context, mixed sources, missing English and invalid provider output. Use invented lyrics and mocked providers. Do not spend money in tests.
2. Run database integration tests with two devices, opposite merge orders, repeated merges, failed safety copy, interrupted transaction, old backup, restore during editing, late AI responses and song deletion/reimport. Verify the original, paid explanation and learner decision independently after each operation.
3. On a phone, accept one correction, reject another, edit a third, restart in flight mode and check Reels, breakdown, saved lines and lessons. Verify Undo, original credits, repeat scope, hidden quiz answers and zero charges on reopening. Check PC round trip and a second phone where available. Record untested paths honestly.
4. Update docs/songs.md, docs/ai-explanations.md, docs/sync.md and relevant backup/privacy documentation. Run bash scripts/check.sh and npm --prefix reader run build. Report commit IDs, CI, screenshots, migration compatibility and remaining risks. No unrelated redesign, mass regeneration, paid live calls or release build in this task.
