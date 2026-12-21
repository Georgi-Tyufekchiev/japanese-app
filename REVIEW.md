# Reviewing a PR here

One learner uses these apps: KanjiApp, an iOS app installed as a sideloaded IPA built from `main`, and Onigi Reader,
a Chrome extension. A failure means one of these:

- **Learner data lost or corrupted.** `user.db` on the phone or in the reader is never overwritten: migrations in
  `services/db/userSchema.ts` are append-only, deletes record tombstones, `mergeSnapshots` stays pure, commutative and
  idempotent, and older backup formats still import.
- **Scheduling changed silently.** A change to a memory or scheduling rule must bump `MEMORY_RULE`.
- **The installed app breaks** where no test runs: native code, the widget snapshot (`utils/widgetSnapshot.ts` and
  `targets/widget/Snapshot.swift` change together), `app.json` (the microphone permission text is never `false`).
- **A learner's choice is "fixed".** CLAUDE.md lists them (no notifications, AI text always marked ✦, word choices).

## How to report

- Every finding names a file and line, and says what goes wrong for the learner.
- Skip what CI already checks: tests, type errors, lint, formatting, the raw `fontSize` guard.
- At most five nits, all marked as nits. No praise and no summary of the diff.

## Look hardest at

- `services/db/userSchema.ts`, `services/db/backup*.ts`, `services/db/sync*.ts`, `services/db/tombstonePruning.ts`
- `services/db/memoryRule.ts`, `services/srs/`
- `reader/src/db/open.ts`, `reader/src/data/idb.ts`, `reader/src/data/pcFile.ts` (the reader's copy of learner data)
- `utils/widgetSnapshot.ts`, `modules/`, `targets/`
- `assets/dict.db`, `scripts/etl/`, `app.json`, `package.json`
- What decides what passes: `scripts/check.sh`, `.claude/`, `.github/workflows/`, this file, test and lint config.
  A PR that weakens a check, skips a test or loosens a rule is a finding even when everything is green.
