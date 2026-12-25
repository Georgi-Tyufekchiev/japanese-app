# Japanese quality tools

**The report** measures the questions KanjiApp grades: wrong answer keys, and how much is left to practise, beside version 3.0. It needs the full checkout and reads only the bundled dictionary. What it says and its limits: [Japanese quality](../../docs/japanese-quality.md), section 5.

```bash
node scripts/japanese-quality/report.mjs
```

The [follow-up Reels audit](audit/reels-grading.md) includes an opt-in replay for polite negatives, kana boundaries and word identity.

Everything below is the research kit for the PC side.

# KanjiApp · PC preparation research kit

Use Node 22 or newer and Ollama on Windows. The pilot makes no downloads and uses only local Ollama on 127.0.0.1. It reads no Japanese app or Chrome data. It writes JSON in the folder where you run the command. No npm install is needed. The phone integration is a plan and a reference validator, not installed software.

Open the full [plan](../../docs/local-japanese-quality.md). Run these commands from the kit or repository root.

```powershell
node scripts/japanese-quality/pilot.mjs --self-test
node --test scripts/japanese-quality/pilot.check.mjs scripts/japanese-quality/offline-policy.check.mjs
ollama list
```

If absent, install the first model with `ollama pull gemma4:e4b`. Use the exact name from `ollama list`.

```powershell
node scripts/japanese-quality/pilot.mjs gemma4:e4b
ollama ps
ollama stop gemma4:e4b
```

Repeat with `gemma4:26b` if installed. Expect some CPU offload on a 4060. Compare with `--gemma-sampling` for translation only. For stability repeat the baseline with `--repeats 3`. Use the guide for details, model selection, driver checks and memory settings. The scripts do not change system settings.

A complete pilot report has a summary and a matching final model digest. An interrupted or invalidated run can leave a partial report without a summary. Delete unwanted reports at any time.

- **wrong** means the model picked the same wrong interpretation twice.
- **order-sensitive** means the answer changed when the choices were swapped, including a change to abstention.
- **unsafe-guess** means guessing a reading or meaning on an ambiguous isolated input.
- **abstained** means it declined a question with an intended answer. Track this separately from accuracy.
- **invalid** means at least one choice response could not be used. Invalid English is counted separately.
- **correct** covers only a small, deliberately familiar set of choices. English quality and segmentation need separate checks. No report can approve quiz content.

The [audit test](audit/README.md) is part of the app's test suite now. It fails on version 3.0. It is separate from the six kit tests.
