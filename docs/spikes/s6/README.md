# Spike S6: local AI cards (second run, 2 November 2026)

Results and findings: docs/pc-reader.md section 13, "Still open" 1. Kept as the manual check when the model or the
prompts change (section 11).

- `sentences.json`: the 34 lines (written by us). `breakdowns.json`: their breakdown and code-made card (Q5).
- `node run.js <model> ...` (Ollama on 127.0.0.1:11434) writes `results-<model>.json`;
  `node report.js results-*.json` prints the summary and writes `model-trial.html` (pick the best card per line).
- To redo `breakdowns.json` after breakdown changes: copy `dump.js` to `services/db/__tests__/s6dump.test.js`, run
  `S6_DIR=<this folder> npx jest services/db/__tests__/s6dump.test.js`, delete the copy.
- Chrome's built-in model: `node serve.js` in a folder holding `nano.html` and a `prompts.json` (exported from
  `run.js`'s `prompt`, `SYSTEM`, `SCHEMA` and the worked example), open http://127.0.0.1:8766, click Start; it saves
  `nano-raw.json`, then `node nano.js nano-raw.json` writes `results-chrome_gemini-nano.json`.
