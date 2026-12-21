---
name: verify
description: Check that a change to KanjiApp or Onigi Reader really works before calling it done. Use before finishing any code change, before opening a PR, or when asked to verify, test or check the project.
---

# Verify a change

1. Run `bash scripts/check.sh` from the repo root. It installs packages if they are missing, then runs the KanjiApp
   tests (including integration suites against the committed `assets/dict.db`), type-check and lint, and the reader's
   tests, type-check and lint. It exits non-zero on the first failure; fix the cause, not the check.
2. If the change touches `reader/`, also run `npm --prefix reader run build` (CI runs it; the Stop hook does not).
3. If the change touches the dictionary pipeline (`scripts/etl/`), `npm run db:build` rebuilds `assets/dict.db` behind
   `scripts/etl/validate.js`, and `npm run db:diff` shows what changed. It downloads sources and takes long; say so
   rather than skipping it silently.
4. Some suites skip themselves when uncommitted data is missing (UniDic `morph.db`, `names.db`, `.private/`). A skip
   is not a pass: name the skipped suites in your report if the change is in their area.

## What you cannot verify here

The phone app runs only as the installed IPA on the learner's iPhone, and `npm run e2e` and the reader's look tool open
Chrome: those are the learner's to run. Native code (`modules/`, `targets/`) has no tests. When a change needs one of
these, end your report with exactly what the learner should open and look at.

On native Windows `bash scripts/check.sh` works from Git Bash; `npm run reader:*` run on its own needs PowerShell (from
Git Bash it breaks on a lower-case `c:` path).
