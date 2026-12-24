# Shared spec for every builder (KanjiApp phone redesign)

Repo: /home/user/japanese-app. Source of truth: docs/phone-ui-overhaul.md (sections 2, 5, 6 + your batch), CLAUDE.md, docs/rules.md (item for your
area), prototypes/phone/index.html + preview.png (approved look). More target renders: /tmp/claude-0/s/579688706349/scratchpad/proto/*.png
(detail, question, feedback, options, course, ref, lwords, lkanji, llines, more). LOOK at the ones for your screen before you write.

## Look
Deep indigo page, periwinkle controls, warm off-white ink, Mincho Japanese. A well-made Japanese workbook. Flat page: hierarchy comes from type,
space and ONE hairline between rows. No boxes round sections, no card inside card, no pills for plain facts, no tinted rows, no coloured buttons by
study kind. Colour only for meaning. The Japanese is always the largest thing in its row, on its own line, with its English under it on the same
left edge. If a screen could belong to any app, it isn't done; if it looks decorated, it isn't done either.

Dark mode is the design. Light mode must keep working (same components, existing light palette), no design time on it.

## Rules
- Colours only via useTheme().colors / helpers from '@/constants/theme'. Never a hex in app/ or components/. Never edit constants/colors.ts
  (the PC reader uses it). Never edit reader/, services/db schema, memory rules, assets, scripts/check.sh, .claude/, .github/, REVIEW.md, app.json,
  package.json, lockfiles, test/lint config.
- Type sizes only via Type / TextStyles. Icons lucide-react-native public names, IconSize only.
- Behaviour, data, scheduling, routes, params, grammar text, answer keys and logging do not change unless your brief says so. Every function
  reachable today must stay reachable. When you move or drop a control, list it in your report with its new place.
- Use shared pieces (ListRow, BilingualRow, Section, SegmentedControl, FilledButton, ActionBar, StateView, SearchField, BottomSheet, PracticeHeader,
  DrillSummary, AudioButton). If one lacks something, extend it narrowly and say so; don't fork it, don't restyle it locally.
- Say less: labels 1-3 words, notes one line, no intros, no "Tap X to". British spelling. Curly quotes. Learner's words from CLAUDE.md.
- Ruby: `RubyText` for Japanese lines, `RubyNote` for mixed text. Never `stripRuby` something visible that has a reading to show. Never truncate a
  Japanese word, a reading, an answer or a primary meaning. English gloss notes in body type, not Mincho.
- Hit targets 44x44, 8 apart. accessibilityRole/Label/State on every control. Body text never capped; tight labels MaxScale.label.
- Lists over ~50 rows: FlatList/SectionList.
- Motion only through components/Motion.tsx, 150-220 ms selection changes, Reduce Motion honoured.
- Comments: match the file's style (say why, short). Update the doc comment on a component whose layout you change. Delete dead styles and code.
- Don't weaken or skip tests. When a test asserts an old layout detail the redesign removes, update that assertion to the new behaviour and add tests
  for new decisions; name each changed test in your report.
- NO git commands that change state (no add, commit, stash, checkout, restore). The manager commits. Other builders may be editing other files at the
  same time: touch only the files your brief gives you, and never "fix" someone else's file; report it.

## Checks (4 cores shared: be frugal)
- While working: `npx tsc --noEmit` and focused jest only: `npx jest --maxWorkers=2 <patterns>`, plus `npx eslint <your files> --max-warnings 0`. Don't run the
  full suite or scripts/check.sh; the manager does. Run independent checks side by side in one command. Always run
  'typeScaleGuard|textColorGuard' for UI files.
- Then LOOK at the result: the web harness, /tmp/claude-0/s/579688706349/scratchpad/web/README.md. `sync.sh` then `shot.js`. Shoot 390x844, 320x568 and one
  large-text pass if supported, read the PNGs, compare with the prototype and fix what looks wrong: clipped ruby, misaligned edges, weak hierarchy,
  uneven gaps, leftover boxes, orphan controls. Iterate until it is good, not just until it renders. If the harness is broken, say so in the report.

## Report (final message, under 60 lines)
Files changed; what changed per screen; controls moved or removed and their new place; tests added or changed with results; screenshot paths;
new findings for the plan's section 6 as table rows (`| Batch | Finding | Action and acceptance check |`); what only a real iPhone can confirm;
anything you are unsure about. Be exact: say what you didn't check.

## Harness etiquette (one shared server, several builders)
- The servers are already running (localhost:8790 / 8791). Don't restart or stop them. `web/sync.sh` copies the whole live tree, including other builders'
  half-done files: if the bundle errors in a file that isn't yours, wait a minute, sync and retry.
- Write shots to your own folder: `web/out-<your brief id>/`. `web/before/` holds the old look.
- On the web, headers of detail pages, sheets, fonts and safe areas are approximations: don't tune code to the harness.
