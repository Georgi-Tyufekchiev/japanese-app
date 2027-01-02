# Onigi Reader • Learning and desktop polish

Proposed implementation order, based on Reader at `5fedd5d0`. This is a plan. Follow [the desktop brief](README.md), [UI standard](../ui-standard-pc.md) and [rules](../rules.md). Check current code before each batch. Reuse what already works.

**First milestone** — From a saved video line, understand a pattern, practise it in a second context, then return to the exact moment without searching. Ship this small loop before expanding it across the app.

## A walkthrough to build against

1. In Mined lines I select 窓を開けてもいいですか。 I can play the clip and open the grammar for permission. Grammar shows the sentence I came from, with the relevant form highlighted, above the other examples.
2. I see **Try another example**. For a checked fixture such as ここで写真を撮ってもいいですか。, Reader asks “What is the speaker asking permission to do?” I answer mentally. English and the explanation stay hidden.
3. **Reveal** shows “May I take a photo here?” and explains how 撮って connects to もいいですか. I can replay the Japanese, try again or return to my line. If I open 撮る in Words, Back returns to this revealed answer.
4. **Back to line** restores the video source, selected row, word and scroll position. Playback resumes only on my command.

These are test fixtures. Use checked content in production. Only use a specific prompt when its meaning is verified. A default prompt such as “What does the highlighted part add here?” works without a new answer bank.

## 2 • Learning experience

### L1 — Preserve the starting point

Start in `reader/src/study/` with `nav.ts`, `sessionMemory.ts`, `MinedView`, `BreakdownView`, `SentenceStudy`, `words/SavedLineStudy` and `grammar/GrammarView`.

- Trace Mined → Grammar → Words → Back first. Keep a small per-tab history of where the learner came from. Store stable line key, source filter, pattern or word ID, selected token, scroll and focus target. Keep unsaved text in memory. Keep private text out of URLs, analytics and sync.
- Use the originating key when known. The text lookup added in 5fedd5d0 is a fallback for free text. Identical lyrics from two performances must retain their own clip and translation. Preserve ordinary sidebar navigation and browser Back/Forward.
- Restore after data loads. Discard late responses from a previous selection. If the line disappeared, offer its source or All lines and explain what happened. For a closed external player, offer the source link when available.

**Pass** — Test two identical lines in different videos, a filtered long list, an unsaved paste, a deleted target and rapid Back/Forward. Verify the correct clip, focus and scroll. No duplicate history entries or unexpected audio.

### L2 — Make familiar examples easy to find

Grammar already renders “In your own sentences” through `grammar/ExampleList`. Reference pages and `words/WordPane` also show saved examples. Improve those lists in place.

- Show the originating sentence once, then up to two other familiar examples and one checked example in a different context. Put the rest behind **More examples**. Keep dictionary definitions and grammar formation visible.
- Match by dictionary identity or verified pattern span. Preserve the highlighted token indices and saved key through the query. Avoid substring matches such as は inside はし. Collapse repeated chorus text for browsing, with access to each source occurrence.
- Rank confirmed matches above uncertain ones, prefer a different source when tied, and keep order stable while reading. Show a short source label and play the available clip, with speech clearly distinguished. Use the checked corpus when there are no personal matches.

**Pass** — Test zero, one and many saved matches, inflected verbs, ambiguous particles, repeated lines and missing clips. Opening a source always selects the requested occurrence. No new sentence generation.

### L3 — Practise the pattern in context

- Start with a small set of verified patterns, including permission. Add one contextual action on Grammar and the selected pattern in Mined lines. Reuse the same exercise component. Begin with a different sentence when possible. Offer one to three items, with an immediate exit.
- Start with meaning recall and self-assessment. Use the existing Japanese rendering and audio. Hide translations, glosses, explanations and revealing tooltips until **Reveal**. Allow “Got it”, “Again” and “Skip”. Repeat misses once at the end and offer a link back to the pattern.
- Give one reason for the meaning in this sentence using checked lesson notes. Show a contrast only if vetted. Avoid automatic right/wrong grading of free translations. Defer gap questions until a single defensible target and answer are available.
- Keep attempts local to this round. No SRS writes, streak credit, daily limits or paid calls. With only one example, name the action **Try this line**. With no usable example, keep the lesson readable and omit the exercise.
- After the first pilot passes, expose the same round through Practice for a selected pattern or source. Add a single optional continuation to an existing session summary only if eligible examples exist.

**Pass** — Complete the walkthrough offline with keyboard only. Check that hidden answers are absent from the accessibility tree, a skipped item is ungraded, an interrupted round restores correctly within the tab, and review counts stay unchanged.

### L4 — Keep English and explanations consistent

- Audit `sentenceEnglish.ts`, `ReadsAs`, saved-line views and the media overlays. Reuse the existing translation precedence for general lookups. Show the selected occurrence’s own translation in context. Label an alternative literal reading separately.
- For 聞きたいな 聞けないよ, “want to hear” and “can’t ask” may reflect different readings of 聞く. Explain the contextual clue and acknowledge ambiguity. A disagreement alone never authorizes rewriting a translation.
- Show existing source and AI labels. Where correction tools exist, expose **Compare** and explicit save or cancel. Preserve the original and allow undo. If a surface lacks safe revision storage, offer comparison only and defer persistent edits. Never silently overwrite paid work or propagate a change to another occurrence.
- Bind asynchronous results to the source, occurrence and current text revision. Retain the previous usable version after failure. No automatic regeneration or paid background processing.

**Pass** — Test human and AI disagreement, no English, an older explanation, offline use and switching lines mid-request. Original text remains recoverable. No English during questions.

## 3 • Desktop polish

### P1 — Shared controls and keyboard access

Work through `App.tsx`, `KeysPanel`, `CommandPalette`, shared UI components, `shell.css` and `study.css` before page-specific overrides. Follow the existing dark theme and typography scales. Avoid new palettes, status badges and competing primary actions.

- Inventory current key bindings before adding any. Keep Ctrl+K, search, arrow navigation, Enter and Escape consistent with the active surface. Escape closes the innermost layer and returns focus. Suppress study shortcuts in editable fields and during Japanese IME composition. Leave host player shortcuts alone outside Reader.
- Give interactive icons accessible names, visible focus and a keyboard alternative to hover and drag. Preserve furigana clearance, distinguish selection from focus, and provide text alongside color-coded states.
- Define shared loading, empty, filtered-empty, offline, partial results and retry states. Keep the last valid content visible while refreshing the same selection. Never present a failed lookup as “not saved”. Retry must preserve input and avoid duplicate writes or paid requests.

**Pass** — Keyboard-only navigation, Japanese composition, nested dialogs, reduced motion and 200% zoom. Test first use, an existing library and a forced read failure.

### P2 — Apply the same standard across every surface

| Surface | Main work | Acceptance check |
| --- | --- | --- |
| Today, Practice, review and drills | Align queue counts and actions, clarify unavailable drills and the next step after a round | Start and finish a session without losing the chosen list or exposing answers |
| Breakdown, Mined lines, Grammar and reference pages | Keep Japanese prominent, separate translation from teaching notes, align inspectors and collapse secondary details | A long sentence with ruby wraps without clipping or hiding playback |
| Words, Kanji and Lists | Keep search and active filters visible, condense long list selectors, preserve position on detail close | Find a word, inspect it and return to the same filtered row |
| Text reader, local video, web popup and streaming overlays | Match controls and feedback, retain timestamps and reading position, respect host playback | Open and dismiss Reader without stealing typing, covering subtitles or starting playback |
| Settings and Data | Group related controls, mark PC-only settings and separate destructive operations | Cancel an operation without losing input, understand what is shared |
| Stats, Journey and Daily | Use consistent headings, empty states and return actions while retaining artwork | Long labels, no history and completed states remain usable |

Review at 1280×720, 1440×900 and 1920×1080 plus a narrow split window. Capture before and after screenshots with fictional data. At narrow widths collapse secondary panes into a reversible detail view before shrinking Japanese text.

### P3 — Keep large collections responsive

- Record a baseline on a named PC and browser version with 10,000 synthetic mined rows, a 2,000-cue transcript and a large word library. Measure cold open separately from warm interactions. Include duplicate lyrics and long sources.
- Measure the cost of building the temporary text index at startup, rows transferred from the worker, rendering, typing and selecting distant lines. Reuse the indexed lookup. Avoid full-library reads for one example. Bound result sets and cancel obsolete work first.
- Only introduce windowed rendering where measured stalls remain. Preserve variable-height ruby, keyboard focus, selected rows and return positions. Defer nonessential analysis during playback.
- Proposed warm targets over 30 interactions per scenario are 100 ms to visible selection feedback and 250 ms to matching local results at the 95th percentile. Report actual times, cold-open change and memory before and after. Exclude network and model latency.

## Delivery and sign-off

1. Deliver L1–L3 as one narrow walkthrough with separate reviewable commits. Apply P1 to touched controls immediately.
2. Complete L4 before expanding practice to more sources. Then finish P1 and P2 in the table order.
3. Take performance baselines before L1 and repeat them for P3. Expand to more patterns only after checking example quality and learner feedback.
4. For each batch, add targeted regression tests and run Reader typecheck, lint, tests and build. Extend `reader/scripts/e2e.mjs` for the walkthrough. Verify the built extension in an allowed Chrome profile. Record blocked browser checks separately from simulated DOM tests.
5. Evaluate a week of real use with the existing learning report where supported. Ask whether you tried another example, returned to your original line and understood the difference. If those events are missing, use a short manual diary first. Keep raw Japanese and personal media out of reporting.

**Out of scope** — Phone UI, database migrations, sync protocol, scheduler changes, automatic AI spending and the separate reliability audit. Stop and document any dependency that would cross those boundaries.
