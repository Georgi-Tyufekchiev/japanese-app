# Japanese data quality and offline PC preparation

**Execution plan for KanjiApp 3.0 and Onigi Reader** · Baseline `914ff509` on main · Windows, RTX 4060 8 GB, 32 GB RAM. Batches A and B introduced the [grading policy and report](japanese-quality.md#5-what-may-be-graded). The [follow-up audit](../scripts/japanese-quality/audit/reels-grading.md) records remaining grading failures. The model comparison is complete. PC preparation comes next, followed by phone import and Wi-Fi.

**Start here for Claude** — [Batch C implementation brief](batch-c-song-translation.md) · [Roadmap](#8-delivery-sequence-for-codex-or-claude) · [Research kit](../scripts/japanese-quality/README.md)

## Decision

**Build the grading safeguard first.** A better language model can improve reading help. The reliable way to stop teaching mistakes is to require evidence for each scored claim, let the app skip questions, and measure wrong answers that actually reach learners. Someone starting N5 should never have to adjudicate the Japanese.

Use **Ollama + Gemma 4 26B** with the previous and next Japanese lines for the first single-song trial. The [blind comparison](batch-c-song-translation.md#decision-and-evidence) included Gemma 4 E4B and Shisa V2.1 Qwen3 8B. Keep E4B available for speed. Sections 3–4 retain the original research and reproduction instructions. No further model installation or tuning is needed for C. Keep weights, prompts and inference on the PC.

The four deliverables are independent enough to ship in order.

1. An immediate safety change for meaning questions, plus a replayable measurement of the actual answer keys.
2. A PC preparation tool that checks Japanese analysis and prepares optional English in batches, with a persistent cache.
3. An opt-in way to send a small, versioned set of hints to the phone. Reels, Breakdown and saved examples keep working offline.
4. A permanent quality process for the shared dictionary, lesson grammar, flashcards, games and future releases. Retain the option to replace a model without rewriting the app.

**Stop doing** new sentence-specific patches as the default response, approving a translation because it sounds fluent, treating every dictionary first sense as an answer, and showing the model a single guessed parse before it reads the sentence. Keep exceptions only for real lexical facts backed by a source, scoped to a class and tested against contrasting uses.

## 1. What the current system can already do

| Evidence in main | Consequence |
|---|---|
| [The PC trial](breakdown.md#51-choosing-the-model-spike-s6-26-october-to-2-november-2026) tested 30–34 sentences per run on this GPU and RAM. In the last run Gemma 4 26B A4B had a reported median of 1.6 s per line and preserved important details. The project reports roughly 18 GB loaded, a slow cold start and CPU offload. E4B was faster, roughly 0.3–0.7 s in different trials, with about 7 GB loaded. | This is unusually relevant evidence. It is a small translation trial, with no established accuracy for selecting dictionary senses or grading. Measure the new prompts again. |
| [Reader AI](../reader/src/ai/translate.ts) and [queue](../reader/src/ai/prepare.ts) already use fixed settings, local JSON, batch progress, cancellation and a cache. The existing key is model + prompt version + exact text. Preparation deduplicates by text. | Reuse the UI, transport and explicit click. A repeated line can have a different speaker or meaning. New work needs its own context-aware key. Keep old translations readable. |
| [PC parser](breakdown.md#6-the-parser-on-the-pc) already adds UniDic, name information and a dependency model to the shared JMdict search. | Measure that advantage before adding another parser. The phone needs a compact decision for this occurrence, never the PC parser database. |
| [Current quality policy](japanese-quality.md) already excludes `open` and `uncertain` pieces. Common first senses and hand-written rules can still qualify. Its six original test sets have already informed development. Their labels need independent review. | Archive these as regression data. Treat every new algorithm's performance on them as a development score. |
| The 3.0 audit confirmed that the final answer key can reward した “to do” inside あした, “one cup” for a packed train, or なんにん “how many people” in a nationality question. The refusal いいえ、結構です can display “is no” even after the underlying meaning was repaired. | Check boundaries, sense, reading, English rendering and all choices independently. Include the actual displayed string. Six failed assertions in the audit describe three distinct graded defects. |
| [Songs](songs.md) and [their translations](../services/db/songTranslations.ts) are device-local. The current [PC link](pc-reader.md#54-stage-b-home-wi-fi-built-2-november-2026) carries learning snapshots. Human lyrics, Apple's fallback and AI-attributed saved lines already exist. | Keep study sync unchanged. Do not copy song tables into backups or treat a PC translation as a human source. |

The distinction matters for this project. A grammar pattern tag, a word ID, a dictionary sense, a sung pronunciation and the natural English of a whole sentence are **different claims**. A correct answer to one does not certify the others.

## 2. A single quality policy across the app

### Decide what is safe to show and ask

Build a shared pure module, e.g. `utils/learningEvidence.ts`. Inputs are exact source occurrence, versions, local lexical candidates, analysis conflicts, eligible source evidence and the proposed action. Return a decision **per action** with a reason code, such as `boundary_conflict`, `sense_missing`, `label_collision` or `unreviewed_translation`. Preserve hard rejections already in the app. A caller cannot turn a refusal into permission.

| Evidence | Learner sees | May be scored |
|---|---|---|
| A source-checked teaching item or a specific occurrence checked independently against the text, dictionary and a reliable explanation | Normal reference content with a precise label | Only the verified skill and accepted alternatives |
| Narrow deterministic class that independently passes the release criteria below | Exact word or reading, when supported | Only the qualified task. A clear reading alone cannot qualify a meaning |
| A plausible dictionary entry with several live meanings | “Possible meanings” on tap. Separate dictionary meanings from what this line probably means | Skip this meaning as target **and** distractor |
| Generated PC or Apple English | Optional ✦ line help with source details, after revealing an answer or outside questions | Never a grading key, grammar authority or proof of the underlying parse |
| Disputed word boundary or identity | Original Japanese, sentence audio and a dictionary lookup. Omit untrusted ruby and automatic word selection | Skip all dependent tests. No automatic word creation, knowledge mark, or miss |
| Genuine name, uncertain sung reading or ambiguous lyric fragment | Preserve the text. Show an explicitly supplied reading only for its actual source | Never infer a name translation or a heard word from an uncertain reading |

**Immediate change.** In `utils/reelsFeed.ts` route `asksMeaning`, `glossPieces`, `glossDistractors` and the saved-word generator through the same gate. In `utils/reelsQuiz.ts` check all options again after transformations and before logging. Apply to generated feed, Remember, retries, replacements, cached questions and saved words. Keep hearing and Gap game when identity, timing and audio support them. If three defensible options cannot be assembled, use a plain playable Reel. Keep progression, saved links and playback position. A rejected item writes no answer event.

Start with a small, source-checked allowlist of **occurrences** and proven low-risk classes. An exact common dictionary entry with one real sense may be eligible only if its boundary, reading, inflection and use are supported. Any missing or stale evidence defaults to help-only. A high corpus frequency, a parser's `settled` bit, two agreeing models, or a fluent translation alone cannot earn permission. A human song translation helps interpretation but may paraphrase or combine lines. The PC may veto an unsafe item. It cannot grant permissions over the wire.

**Validate what is displayed.** Store an explicit short label for a qualified sense. Do not derive it by truncating the first comma. Verify the final visible target and distractors in `utils/reelsView.ts`, `utils/lineBreakdown.ts` and `components/songs/reels/QuizCards.tsx`. Reject blank, duplicate, synonymous, overlapping, contextually defensible or mismatched options. Check tense, register, negation, question vs invitation, implied subject and inflection. Keep the dictionary form visibly separate from what was said. Recheck after a language, dictionary or rendering change.

### Other surfaces

- **Lessons and grammar.** Keep formation rules and explanations backed by the project's sources. Store lesson, actual tested skill, accepted variants, source reference, reading, answer and distractor rationale. Validate that a miss opens the right explanation. Keep existing restrictions on AI examples. No generated question, grammar explanation, correction or distractor is promoted by this project. Audit curated workbook exercises separately from automatically selected sentence drills.
- **Words, kanji and flashcards.** Distinguish general dictionary meanings from a saved occurrence. Reuse an occurrence only on an exact source match. In typed or recognition drills, skip an ambiguous translation if there is another correct answer. For ordinary self-review, keep the full dictionary entry and optional example. Never bind a review to a different word automatically. If saved identity is suspect, preserve the card and history, detach the dubious example from graded practice and offer a neutral lookup.
- **Songs, Breakdown and saved lines.** Use one resolver for hints and evidence on every path including `services/db/cardExample.ts`, `services/db/savedLineReels.ts` and `components/songs/reels/reelsBoot.ts`. For one lyric with two saved words keep two links, one visible sentence. Hide translations that would give away a question. A missing PC leaves the ordinary Japanese experience intact.
- **Diagnostics.** Count by reason locally, including unasked items. Keep learner UI quiet. No new scores or forced review work for the beginner.

## 3. Model research and decision

### Shortlist

| Candidate | Why it is on the list | Test and decision |
|---|---|---|
| **Gemma 4 26B A4B**, `gemma4:26b` | Best prior translation result on the actual PC. [Google's model card](https://github.com/google-gemma/docs/blob/dc72cba459a96a8dd2878667bf23420bbe7c81ee/docs/models/gemma-4/model-card.md) lists 25.2B total and 3.8B active parameters. All weights must be available even when only some are used per token. | First choice for preparing songs on the PC when idle. Expect hybrid CPU/GPU operation with 8 GB VRAM. Keep if fidelity wins and Windows stays responsive. |
| **Gemma 4 E4B**, `gemma4:e4b` | Existing light profile. Google lists 4.5B effective and 8B with embeddings. The previous trial reported full GPU placement. | Run first as the inexpensive baseline. Prefer for interactive use if it meets the same quality requirements. Check actual placement with Chrome open. |
| **[Shisa V2.1 Qwen3 8B](https://huggingface.co/shisa-ai/shisa-v2.1-qwen3-8b)** | Bilingual Japanese/English candidate. In the Japanese → English table of [JP-TL-Bench](https://github.com/shisa-ai/jp-tl-bench/blob/45df9c9a3b816474bc8be8bb8f2daa735277945e/SCORES.md), overall LT was 9.02 for Shisa, 7.94 for base Qwen3-8B and 6.69 for Llama-3.1-Swallow-8B-Instruct-v0.5. | Try a traceable Q4_K_M release first, Q5_K_M only if there is headroom. It is a separate model from the Qwen and Swallow runs already in the repo. No verified Ollama library tag or GGUF download is assumed. Skip if weights, terms, exact template or provenance cannot be verified. |
| **[Qwen3.5 4B or 9B](https://github.com/QwenLM/Qwen3.5)** | Alternative multilingual architecture if the short list fails badly on structured choices. Official release includes both sizes. | Reserve only. No evidence here of a Japanese lyric advantage. Avoid cycling through more models unless a measured failure justifies it. |

[JP-TL-Bench methodology](https://github.com/shisa-ai/jp-tl-bench/blob/45df9c9a3b816474bc8be8bb8f2daa735277945e/README.md) uses about 70 prompts across two translation directions and pairwise model judging. LT is a relative score, not a percent correct. The table does not establish a head-to-head win over Gemma 4, test 4-bit conversions, or validate word boundaries, readings or answer keys. Shisa's developers also maintain the benchmark. [Shisa's training repository](https://github.com/shisa-ai/shisa-v2/tree/main/train/v2.1) documents the model family. Use the external results to select a challenger only.

**Practical limits.** This research used the repo's prior measurements and upstream documentation on GitHub. Direct Hugging Face and Ollama registry access was blocked in the research environment. There was no NVIDIA GPU here. Verify the actual model digest, license, template, quantization and peak memory on the PC. The following settings are testable starting profiles.

### Windows setup

1. Use a current NVIDIA driver. [Ollama Windows requirements](https://github.com/ollama/ollama/blob/9ef70666839af1083103b6ec298d7420e6954d16/docs/windows.mdx) list Windows 10 22H2 or newer and NVIDIA 551.61 or newer. [GPU support](https://github.com/ollama/ollama/blob/9ef70666839af1083103b6ec298d7420e6954d16/docs/gpu.mdx) lists the RTX 4060. Install [Ollama for Windows](https://ollama.com/download/windows) and Node 22+ if missing. Skip already installed components.
2. In Windows **user** environment variables, consider `OLLAMA_NO_CLOUD=1` for a dedicated offline workstation. Set `OLLAMA_NUM_PARALLEL=1` and `OLLAMA_MAX_LOADED_MODELS=1` for the pilot if other apps share Ollama. These affect the whole Ollama instance. Leave `OLLAMA_HOST` at loopback. For Onigi only, use the exact extension origin displayed in Settings → Set up Ollama, never a wildcard. Quit the tray app and restart after changes. The command-line pilot needs no browser origin. Downloads require connectivity once.
3. Use a normal PowerShell window. Run these from the extracted kit root or repository root. Start with one model. Keep the same driver, model digest and machine workload throughout a comparison.

```powershell
nvidia-smi --query-gpu=name,driver_version,memory.total,memory.free --format=csv
node --version
ollama --version
ollama list
node scripts/japanese-quality/pilot.mjs --self-test
node --test scripts/japanese-quality/pilot.check.mjs scripts/japanese-quality/offline-policy.check.mjs

# Skip pull if this exact version is already present and you want to keep it.
ollama pull gemma4:e4b
ollama show gemma4:e4b
node scripts/japanese-quality/pilot.mjs gemma4:e4b
ollama ps
ollama stop gemma4:e4b

ollama pull gemma4:26b
ollama show gemma4:26b
node scripts/japanese-quality/pilot.mjs gemma4:26b
ollama ps
ollama stop gemma4:26b
```

`pull` may update an existing tag. Record `ollama list` first. The pilot refuses nonlocal tags, performs no pulls and calls only `127.0.0.1:11434`. Wait for one run to finish before starting the next. Stop only your own model when other local tools are idle. Keep pilot JSON files local. They contain development prompts and responses. No lyrics or learner database are needed.

For Shisa, find a reputable conversion of the exact **v2.1 Qwen3 8B** instruction checkpoint. Check the original terms, release hash and tokenizer/chat template against the conversion. Do not substitute generic Qwen weights. For a verified, already quantized file use [Ollama's GGUF import](https://github.com/ollama/ollama/blob/9ef70666839af1083103b6ec298d7420e6954d16/docs/import.mdx). The filename below is a local example. The alias does not identify a public download.

```powershell
Get-FileHash .\shisa-jp-Q4_K_M.gguf -Algorithm SHA256
'FROM ./shisa-jp-Q4_K_M.gguf' | Set-Content -Encoding ascii .\Modelfile.shisa
ollama create onigi-shisa:q4 -f .\Modelfile.shisa
ollama show --modelfile onigi-shisa:q4
node scripts/japanese-quality/pilot.mjs onigi-shisa:q4
ollama stop onigi-shisa:q4
```

If the template is missing, roles repeat, stop tokens leak or JSON never completes, reject the import until corrected from the model's own instructions. Use `--no-think-flag` only when a runtime rejects `think:false` and the template can operate without it. Record that difference. No custom Python from an unknown model repository is needed. The current Onigi settings allow only the two Gemma tags. The standalone pilot can test Shisa before changing that allowlist.


## 4. Tune the task before training weights

Keep two separate profiles. Version and freeze settings per task. The first is a controlled experiment, the second tests Google's recommended generation settings. Results decide what ships.

| Setting | Candidate selection and abstention | English translation |
|---|---|---|
| Endpoint | Local `/api/chat`, `stream:false`, `think:false` | Same, with a separate prompt and fresh messages |
| Sampling baseline | `temperature:0, seed:42` | Same for the initial comparison |
| Generation experiment | Keep the baseline fixed | On Gemma compare `temperature:1, top_p:0.95, top_k:64` from [Google](https://github.com/google-gemma/docs/blob/dc72cba459a96a8dd2878667bf23420bbe7c81ee/docs/models/gemma-4/model-card.md#best-practices). Check semantic drift across seeds before adoption |
| Context | `num_ctx:4096` | Start at 4096. Use adjacent lines. Try 8192 only if real prompts truncate or extra context measurably resolves references |
| Completion cap | `num_predict:48` for a single choice | `num_predict:160` for one short English line. Reject truncated output even if parseable |
| CPU | `num_thread:6` to reproduce the project profile | Compare 4, 6, 8 on the 26B if CPU-bound. Select by warm latency and desktop responsiveness |
| Concurrency | One request and one loaded model | Keep alive for a batch. Keep the existing explicit unload after the queue drains. Pilot uses `keep_alive:'2m'` as a fallback |
| Validation | One ID from a finite enum or `abstain`. No generated sense ID or reading | Strict schema, English text only, 200 characters, no markup, control characters or response fragments. Valid JSON still needs semantic checks |

[Ollama structured outputs](https://github.com/ollama/ollama/blob/9ef70666839af1083103b6ec298d7420e6954d16/docs/capabilities/structured-outputs.mdx) support schema constraints and suggest low temperature. [API parameters and timing](https://github.com/ollama/ollama/blob/9ef70666839af1083103b6ec298d7420e6954d16/docs/api%2Emd) and [sampling parameters](https://github.com/ollama/ollama/blob/9ef70666839af1083103b6ec298d7420e6954d16/docs/modelfile.mdx) document the request and reporting surfaces. A fixed seed reduces variation. It cannot guarantee identical output across runs, hardware, quantization or runtime revisions. Keep the first accepted result immutable.

### Experiment order and stopping rules

1. **Baseline.** Run each available model once on the same machine. The included [pilot](../scripts/japanese-quality/pilot.mjs) makes 54 requests per run. It translates 18 development items without showing a parse or answers. It then independently offers two candidate readings or meanings plus abstention, twice in opposite orders. No conversation or generated answer is fed back. The two isolated controls should trigger abstention. The target is supplied in this diagnostic, so it cannot establish segmentation ability. It measures forced-choice failure modes, not production accuracy.
2. **Read the report.** Record the model and template digests, quantization, runtime version, GPU placement, first request time, subsequent p50/p95, invalids, wrong choices, abstentions, order sensitivity and change across repeats. A warm first request is not a cold load. `/api/ps` reports placement, not peak memory. Watch `nvidia-smi -l 1` and Task Manager for dedicated GPU memory, system commit and sustained paging. If the machine starts paging, stop and prefer E4B. Run with the normal Chrome workload.
3. **Repeat the finalists.** One variable at a time. The flag `--gemma-sampling` changes translation only. The optional `--temperature` sets the baseline for both tasks. Keep it at zero for scored comparisons.

```powershell
node scripts/japanese-quality/pilot.mjs gemma4:26b --repeats 3 --threads 6 --context 4096 --seed 42
node scripts/japanese-quality/pilot.mjs gemma4:26b --gemma-sampling --seed 42
node scripts/japanese-quality/pilot.mjs gemma4:26b --gemma-sampling --seed 73
```

4. **Memory tuning.** Start with default offload and default KV precision. [Ollama's FAQ](https://github.com/ollama/ollama/blob/9ef70666839af1083103b6ec298d7420e6954d16/docs/faq.mdx) describes the extra context memory consumed by concurrent requests and the Flash Attention requirement for cache quantization. Only when measured pressure warrants it, test `OLLAMA_KV_CACHE_TYPE=q8_0` with supported Flash Attention and restart. This reduces KV memory, not model weights. Compare against `f16` and restore the old setting if it does not help. Avoid forced layer counts, giant contexts and copying another GPU's flags. For 8B GGUFs compare Q4_K_M and Q5_K_M from the **same parent and template**. Quantize from high-quality weights once using a verified build if needed, never requantize a low-bit file. [llama.cpp quantization](https://github.com/ggml-org/llama.cpp/tree/master/tools/quantize) and [benchmarking](https://github.com/ggml-org/llama.cpp/tree/master/tools/llama-bench) are a fallback if Ollama cannot run the exact model.
5. **Pick by task.** Blind the model names for human comparison on a rights-cleared Japanese sample. Rate omissions, wrong subject, wrong recipient, quantities, negation, tense/aspect, levels of politeness and lyric ambiguity separately. Compare the current Reader prompt against raw text with neighboring context. Only one version goes to the phone. A model that guesses confidently on the ambiguous controls is disqualified as a safety signal until re-evaluated. If models tie on serious errors, use the smaller faster one. No model earns grading privileges.
6. **Capacity.** Estimate only after a ten-song sample. Wall time ≈ cold starts + number of unique context windows × measured translation seconds + flagged decisions × two measured choice calls + validation and transfer. As an illustration, 74 songs × 50 lines × 1.6 s is about 99 minutes for translation alone at the earlier median, before retries, caching or skipping existing human English. This is neither a library measurement nor a run-time promise.

### When actual fine-tuning is justified

Changing inference arguments, quantizing weights and training an adapter are three separate jobs. **Do not fine-tune the 26B on this PC.** First measure errors by cause. If the correct sense is missing from the dictionary candidates, an adapter choosing among those candidates cannot repair it. Fix evidence retrieval first. If the remaining problem is ranking, try a small supervised reranker on morphological and sentence features with an abstention threshold before touching an LLM.

Only consider QLoRA once there are at least 1,000 independently checked, rights-cleared examples for one narrow failure type, separate unseen families and a plausible gain over retrieval plus prompting. This is an engineering gate, not a guarantee of statistical power. Train a small candidate selector or abstention model only. Exclude private song lyrics, personal notes, backups, proprietary textbook pages, the blind set and the model's own unreviewed output. Confirm the parent checkpoint and dataset permit the intended use.

Suggested first experiment for a supported 3–4B model in an isolated Linux/WSL2 training environment, **not an 8 GB fit guarantee**. Use Hugging Face [PEFT 4-bit training](https://github.com/huggingface/peft/blob/main/docs/source/developer_guides/quantization.md), NF4 plus nested quantization, bf16 compute if supported, gradient checkpointing, batch 1, accumulation 16, context 512, rank 8, alpha 16, dropout 0.05, attention query/value projections after checking the actual module names, learning rate 1e-4, warmup 3%, one epoch and evaluation every 25 optimizer steps. Mask prompt tokens in the loss. Check the first 20 steps for memory and numerical stability. Stop on out-of-memory, instability or worse held-out safety. Compare against the same parent and prompt. Re-evaluate the **final deployed quantized artifact** after any merge or conversion. Keep the parent and adapter versions for rollback. Never train automatically from the learner's misses.

## 5. PC preparation pipeline

This section describes the eventual workflow across C–F. For C use [the single-song brief](batch-c-song-translation.md) for the UI, prompt and tests. The occurrence ID stays in the local job envelope. Analysis experiments and transfer controls are outside this first implementation.

1. **Select.** Onigi Study → Songs → “Prepare for phone”. Show selected local songs, already matched, missing and stale counts. Start only after a click. No AI request on opening a page, playback, save, sync, startup or link discovery. Keep `reader/src/ai/__tests__/noAutoStart.test.ts` green. A stopped queue restarts only after another deliberate action.
2. **Match.** Read local source identifiers, the exact ordered lyric lines, translations and supplied readings. First release matches the same LRCLIB source on both devices. If a song is only on the phone, offer explicit opt-in to look up selected LRCLIB IDs through the existing Reader service, then verify the exact ordered content. No bulk library or raw lyrics in sync. Pasted, edited and OCR versions require the matching text to exist locally on the PC. Never match by title alone. Report unmatched items and leave them usable.
3. **Analyse deterministically.** Run the shared phone-compatible breakdown and the Reader's UniDic/name/phrase analysis on identical normalized input. Retain competing boundaries, word IDs, readings, source-order dictionary senses, forms and rule provenance. Track whether the candidate set contains a valid answer. Compare compatible spans rather than raw token counts. `utils/everydaySense.ts` reorders presentation, so identify a sense by dictionary build + stable word ID + original sense index + fingerprint, never display position. Respect source-provided sung readings over a default dictionary reading. If productive alternatives are missing, withhold.
4. **Try extra morphology only if measured.** [Sudachi](https://github.com/WorksApplications/sudachi.rs/tree/develop/python) offers A/B/C segmentation granularities. Evaluate it as a separate PC experiment on the high-conflict slice. Map offsets and normalize granularity first. [Japanese GSD](https://github.com/UniversalDependencies/UD_Japanese-GSD) and [PUD](https://github.com/UniversalDependencies/UD_Japanese-PUD) help test structure using their conventions. They cannot certify English senses or sung readings. Check the project's training split and licenses. No new Python daemon or tokenizer on the phone for V1.
5. **Translate independently.** Preserve any aligned human line. For missing English, send the original Japanese target with the prior and next line, explicit target ID, speaker only if supplied and no guessed parse, English hints, answer key or learner data. Keep prompts bounded. Never truncate the target. For a lyric split across lines, translate the meaningful group, record its range and withhold individual translations if alignment is unclear. Never feed an AI translation to `withFittingGlosses` as human evidence.
6. **Investigate only conflicts.** For suspicious uses run a separate request with original context and a neutral randomized list of valid candidate IDs. Include `abstain`. Repeat with options reversed for high-risk claims. A different choice, failed validation, absent candidate, contradictory human source or unexplained mismatch vetoes the affected question. The first release can use a whole-line veto. An agreement is weak evidence, since both systems may share errors. Do not have a model certify its own work.
7. **Validate and cache.** Enforce type, length, exact target, Japanese span alignment, local dictionary membership, reading support, expected number and polarity where independently extractable, and safe output. Reject added names, invented actors and ungrounded precise amounts when detectable. Keep uncertain text hidden or clearly optional. No execution of returned HTML, commands, URLs or tool calls. One bounded retry for transport or formatting only. An unresolved semantic conflict stays unresolved.
8. **Store by occurrence.** Use IndexedDB or the Reader's existing persistent database infrastructure. Register new storage with `reader/src/data/pcStorage.ts`, classify generated data as a rebuildable cache and exclude it from the PC file and shared backup. Job states are queued, running, staged, ready, stale, unresolved, failed or cancelled. Resume completed units by hash. Keep the existing per-line cache separate. One queue per model, progress after every item, cancel current request and unload at queue drain via `reader/src/ai/ollama.ts`.
9. **Publish a frozen revision.** Preview counts of human English, new ✦ lines, withheld questions, unresolved analyses, unchanged results and estimated bytes. The single action is “Send to phone”. The learner never has to judge which Japanese answer is correct.

### Cache and update rules

- Hash canonical UTF-8 data with SHA-256. Keep ordered, NFC-normalized text and exact punctuation. Retain a map from normalized offsets to original UTF-16 indices for UI highlighting. Version normalization, segmentation, profile and interpretation separately. The [reference implementation](../scripts/japanese-quality/offline-policy.mjs) uses compact JSON arrays, NFC, an explicit source identifier, and null neighbors at the edges. `index` is the raw line occurrence, not a grouped Reel or timestamp.
- Translation cache key includes the actual model digest, tokenizer/template, prompt/schema, sampling profile, output language, target text and exact context sent. Include supplied readings or metadata when they affect the prompt. Two exact repeats can reuse translation only when their full inputs agree. Map the result back to each occurrence separately.
- Analysis key additionally includes dictionary, morphology, candidate fingerprint, human alignment version, parser format, policy and any input evidence. Store outcome, reason, revision, timestamps and provenance. Cache absence and conflicts separately from approved data. Never mark a network error as a valid empty result.
- Changing timing alone preserves text work. Rebuild timing-dependent questions. Editing a line invalidates it and windows containing it. Recompute the song manifest while reusing unchanged content-addressed work. A model update stages a parallel revision and keeps the previous accepted one until promotion. A safety revocation immediately disables affected questions on the next policy update. No indefinite reuse after a relevant dictionary change.

## 6. Transfer to the phone and offline storage

**Use the existing connection direction.** On the same trusted Wi-Fi, KanjiApp is open with Link with Onigi Reader enabled and listens on port 8765. The Reader connects to the address shown in Settings. Ollama stays on `127.0.0.1:11434`. Never point the phone at that API, publish a home server or add content-script access. The [local Ollama API](https://github.com/ollama/ollama/blob/9ef70666839af1083103b6ec298d7420e6954d16/docs/api/authentication.mdx) requires no authentication. Preserve the existing no-pairing choice. The current network link is plaintext and unauthenticated. Local IP checks and checksums do not prove sender identity. Even song IDs and English reveal listening preferences. Offer local file import of the same hint format for a user who declines LAN transfer. No raw lyrics in exports.

**First implementation uses an iOS file importer** with a bounded JSON hint package for a single matched song, then the same importer behind Wi-Fi. Prove cancellation, rollback and offline playback before allowing bulk transfer. A file carries PC-generated English and decisions, never the source lyrics, original human translation, audio, timings, private notes, model weights, parser databases or review records. Require a deliberate export. No automatic backup-folder copies.

**Wire format v1.** The offline prototype validates an inner object. Fields `song`, `context` and `profile` are lowercase 64-character SHA-256 hex strings. These abbreviated strings illustrate the shape only.

```json
{
  "schema": 1,
  "song": "<ordered song hash>",
  "dictionary": "<exact dictionary build>",
  "parser": "<exact analysis compatibility ID>",
  "profile": "<hash of approved analysis settings>",
  "rows": [
    {"index": 12, "context": "<context hash>", "english": "The train is already full.", "withhold": true}
  ]
}
```

A row can have `english:null` to carry a veto only. V1 deliberately has no word IDs, corrected answer keys, `verified` flag or permission to schedule anything. PC-generated contextual readings and sense suggestions can become separate, optional hints in v2 **after** v1 evidence is positive. Validate each against local candidate IDs and known readings or show nothing. Keep grammar explanations linked to existing authored content. A PC downgrade cannot clear a locally established conflict.

**Transport contract.** Extend `services/db/syncCompat.ts`, `services/link.ts` and `reader/src/link/client.ts` with an optional capability on the existing envelope. Legacy decoders currently recognize only `snapshot`, `merged` and `refused`. Confirm how older builds ignore optional fields. Negotiate support in both directions before sending any new frame. Finish the normal snapshot exchange first. A refusal, old version, cancelled offer or unsupported profile leaves ordinary sync unchanged. Never pass hint data through `mergeSnapshots` or `applyIncoming`. Do not change backup version or `MEMORY_RULE` for this cache.

- Proposed flow is offer → local match + explicit acceptance → missing chunks → verify → atomic activation → acknowledgement. Bound each chunk to 64 KiB of serialized frame data, count **UTF-8 bytes**, and keep one in flight with a timeout. Cap a v1 song at 512 KiB and 1,000 rows. Reject unsupported and malformed input before allocation. Include an offer ID, revision, byte count, total chunks, sequence number and whole-package hash. A repeat is idempotent. Reject conflicting duplicates. Acknowledgements control resume. No compression needed in v1.
- The outer offer announces the profile metadata. Recompute its hash locally and accept only a supported profile with user consent. A model tag or wire-supplied “approved” label has no authority. The package digest catches accidental corruption. A malicious LAN peer could still substitute text. Keep imports opt-in, untrusted, removable and display-only. Stay file-only if this risk is unacceptable. No silent uploads or new inbound web API.
- Build a device-local derived table alongside `songs` following `services/db/songTranslations.ts`. Separate staged and active revisions by local song ID plus revision digest. Verify all rows against locally recomputed hashes, including duplicate indexes, bounds, profile, dictionary build, supported parser and exact occurrence. Reject a mismatched package as a unit. Commit the new active pointer in one transaction. Keep one previous compatible revision for rollback. Expire partial data and clear it on song deletion. A failed transfer keeps the previous good revision. Disk quota reports space used and allows clearing hints alone.
- **No destructive migration.** `services/db/songImport.ts` currently rebuilds `lines_json` when `LINES_FORMAT` changes. Resolve hints after source parsing and before composing Reel phrases. Never overwrite the original parse, song lyrics or `song_translations`. Preserve manual fixes, human English, Apple fallback, alignments, offsets, saved words, cards, practice logs, history and gap scores. A mismatched dictionary can still permit learning-data sync while rejecting incompatible hints.
- **Source precedence per occurrence.** Explicit user choice and aligned human text first. Then eligible PC ✦, then existing Apple ✦, then Japanese only. Hide optional AI help if disabled. Don't displace an existing human translation or change the machine-source check to accept `pc-ai` as human. Replace permissive `source !== 'machine'` checks with positive human-source checks before introducing new sources. Check automatic Apple translation in `useSongEnglish.ts`, manual Find translations, Breakdown, saved lines and saved-word examples. Preserve attribution if the user explicitly saves a line. Keep raw lyric caches device-local.
- **Flight-mode test.** Close the PC, kill and reopen KanjiApp in airplane mode, revisit a repeated chorus, save two words, inspect the one saved line, open its Reel, practise a legitimate card, remove the hint revision and repeat. Local text and help survive a restart. Streaming video, song search and unavailable audio remain network-dependent.


## 7. A benchmark that survives the next hundred fixes

### Start with the actual failure surface

Run against the bundled dictionary and a disposable copy of the user's chosen local library. Keep lyrics and reports with context private. Exports outside the PC contain aggregate counts only. Capture the phone baseline and the PC baseline before any change, then shadow-run the new path. Use real translations, missing English and mismatch states. No API call or review write is needed for replays.

The existing `services/db/__testSupport__/beginnerLines.js` checks pieces, gloss patterns and eligibility. Add a second level testing the **rendered question**. Exercise `loadReelSong → songPhrases → startSession/moreCards` plus `buildFeed` with frozen seeds and knowledge states (fresh, saved, missed, review). Apply `quizUsable`, render every option through `glossLabel`, use `answerQuiz` with independent first picks and compare with accepted answers. Replay the same seeds on both versions. Verify options after retries too. Test rendering of a phrase independently of the prompt's underlying gloss. Hold out complete songs and patterns rather than shuffling choruses.

| Dataset | Purpose and ownership |
|---|---|
| Existing six fixture sets, audit cases and previous problem families | Development and regression failures. The kit includes a 3.0 Jest reproducer. Do not count these as fresh evidence. Keep these out of learner content. |
| Independent evaluation set | Draw from licensed or independently authored Japanese, reviewed against a source by a bilingual reviewer. Freeze acceptable spans, readings, meanings, alternatives, abstentions, evidence and provenance before inspecting the model outputs. Never require the N5 learner to adjudicate. Hide from prompt examples, model selection, training and everyday development. |
| Natural local usage | Sample actual surfaced questions uniformly, including previously unknown songs. Deduplicate by occurrence and context. Report usage-weighted estimates separately from distinct mistakes. Private content stays local. Do not send it to any outside reviewer without permission. |
| Risk stress set | Oversample ambiguous counts vs nationality, dates, kana-only words, ている, negative scope, idioms, honorifics, slang, subject changes, dropped particles, loanwords, mixed lyrics, OCR and repeated text. Include cases where the right response is to abstain. Record each slice separately. |

Do not treat unreviewed labels as gold. Resolve disagreements using source evidence or a second qualified review. Leave unresolved items ungraded. After a hidden set informs a change, move it to regression and refresh the hidden sample. A shortage of independent labels limits the set of exercises that can be promoted. It need not block the rest of the app.

### Release report and proposed gates

- **Primary metric** is incorrect graded questions divided by independently checked graded questions. Count an incorrect target, a misleading visible label or a second defensible option as a failure. Separately count incorrect displayed readings, mistranslations and bad word links. Report numerator, denominator and unknowns. Never count multiple seeds of the same item as independent evidence.
- **Coverage** is unique gradeable opportunities over the same fixed eligible corpus, before and after the change. Track useful questions per 100 viewed lines, proportion of ungraded fallbacks, percentage of legitimate control questions retained, proportion of invalid model output and abstention precision. Compare overlap at equal coverage. A lower error count obtained solely by asking fewer questions is visible.
- **Proposed launch gate.** Zero known serious errors in published items and zero authority, provenance or data-loss violations. Initially allow individually verified items. To expand automatic grading, seek zero serious errors among at least 600 independent reviewed graded items representative of the proposed population, with risky classes reported separately. With zero failures the one-sided 95% upper bound under independent sampling is `1 − 0.05^(1/n)`, about 0.50% at 600 or 2.95% at 100. Related items and repeated choruses weaken that estimate. Do not extrapolate it to untested classes. If the evidence is insufficient, keep the class in observation.
- **Anti-gaming gate.** Keep all verified contrast controls. A drop of more than ten percentage points in coverage against the approved baseline requires a documented decision, extra curated replacements or a narrower release. Never bring back known wrong questions for volume. Missing human review is not an automatic pass.
- **Operational gates.** Measure generation time, peak memory, invalid JSON, transferred bytes, cache hit rate and phone startup/scroll regressions. Replaying a completed batch with unchanged inputs should make **zero model calls**. Cancelling halfway, sending twice and upgrading only one device must be safe.

### How to handle the next bug

1. Save a reproducible local event with version, action, occurrence ID, selected candidate, visible answers, evidence and reason. No plaintext lyric export. Suppress the affected question or unsupported class immediately.
2. Locate the stage responsible. Missing correct candidate → lexical retrieval. Wrong segmentation → candidate scoring. Ambiguous context → abstention policy. Good sense but bad label → renderer. Wrong offline revision → matching or migration. Translation-only issue → translator. Do not retrain an LLM for a UI bug.
3. Correct the failing stage for the family of uses. Add a contrasting control. Replay all affected content and inspect the changed decisions by severity. No unbounded regex chains or per-line production overrides disguised as general rules.
4. Publish one versioned fix. Invalidate dependent caches only. Keep the existing `LINES_FORMAT`, `LINK_RULES`, grammar pool and dictionary regeneration rules where analysis dependencies actually change. A prompt or transfer-only improvement does not require rebuilding the dictionary. Review history remains unchanged.

## 8. Delivery sequence for Codex or Claude

| Batch | Build | Acceptance before moving on |
|---|---|---|
| **A. Evidence first** (built) | Add the audit test to a disposable checkout, replay and record failures. Add a read-only report enumerating actual question cards and displayed labels, switchable evidence checks and a baseline coverage file. | Reproduce all three graded defects on `914ff509`. Report old vs proposed questions and reasons on the same inputs. No learner writes. |
| **B. Protect graded practice** (built) | Implement the shared eligibility module. Gate all question and distractor paths, including saved examples. Add implementation tests for rejected items and healthy controls. Separate visible and dictionary labels. | No known bad answers can be scored. A skipped item has no log, streak or scheduling side effects. Keep analysis defects open until fixed. The original audit includes both kinds of assertions. |
| **[C. PC evaluation and cache](batch-c-song-translation.md)** (built) | Pilot and blind comparison complete. Preserve LRCLIB identity, translate the selected song with neighboring context, and add durable progress and a versioned cache. | Start or resume only by click. Completed work survives interruptions. A repeat generates zero new translations. Preserve human English and keep generated hints outside grading. |
| **D. One-song offline proof** (built, [songs.md 16](songs.md)) | Implement the reference policy as shared typed code, scoped device-local staging and a file import. Send one exact matching song with repeated lines and multiple saved words. Test foreign, huge, stale, interrupted and corrupted input. | Cold restart in flight mode works. Existing sync, restore, saved-word links, translations, scheduling and deletion tests pass. Removal returns to previous behavior. |
| **E. Wi-Fi delivery** | Add optional capabilities, transfer, acknowledgement, resumption and the user-facing source controls behind an initially disabled feature flag. Test both older-client directions and simultaneous normal sync. | Failed or unsupported delivery leaves study sync and the current revision intact. Old clients never receive unknown frames. Device check on installed iOS and Chrome. |
| **F. Expand carefully** | One song → ten varied songs → selected library. Measure repeated lines, prior human translations, machine-only content, missing PC matches and mixed-language material. Roll eligibility out to other study surfaces by their own evidence. | Compare release report, withhold problem classes, verify no new wrong keys, and avoid reprocessing unchanged items. Train an adapter only if section 4's criteria are met. |

The PC queue can proceed independently of grading fixes. D and E can use synthetic packages while C is verified. Keep separate switches for generated hints and grading protection. Disabling AI must preserve independent safeguards.

**What the learner wants from E (25 December 2026).** "I like a song, I add it in the phone, I have an option to click to connect to the PC, the PC translates if no other is available, it translates and sends it to the phone, with a status tracker to know when it's ready, and on the PC when the translation is ready it stops the model to not eat my RAM." So E starts on the phone, not on the PC:

1. In a song's Translation sheet, **Translate on the PC**, offered when the song has no human translation. The tap is the consent to run the model: the one exception to "start only by click on the PC" (`noAutoStart.test.ts`).
2. The phone keeps the request (device-local) and offers it when the reader connects; the reader already looks for the phone every minute (`reader/entrypoints/background.ts`). The request is the LRCLIB number and the song's key, no lyrics: the PC fetches them itself and stops if the key differs.
3. The PC runs Batch C's job as it is: one song at a time, resumable, the model unloaded at the end and on a stop or failure. Several requests wait in line, and the model is freed after the last.
4. The phone shows where it is: Waiting for the PC, Translating 12 / 56, Ready, or why not (the PC is off, Ollama is closed, other lyrics), with Cancel. iOS stops an app in the background, so the PC goes on alone and the English arrives the next time KanjiApp is open.
5. What arrives goes through `readHintFile` and `importSongHints` like a file. The file stays as the way without Wi-Fi.

**E is built (25 December 2026)**: `songs.md` 18 says how. Not as in the plan above it: no feature flag (it runs only on the learner's tap), no
chunks (a file is at most 512 KiB, one message) and nothing kept on the PC but Batch C's own store (the phone says its whole list again).

**Claude handoff**

C and D are built. D was tried on the phone (25 December 2026): a song added, its file opened, ✦ and the credit shown, a human translation found later shown instead. E is built and waits for its first try on the phone; F has not been started. The original A and B instruction follows for reference.

> Start from the latest main. Read sections 1, 2, 7 and 8. Implement A then B in small independently tested changes. Use the supplied audit test as a reproducer. Fix the grading path before any model integration. Never label an item safe from model confidence, do not teach an ambiguous alternative as wrong, and report how much practice remains. Preserve source evidence, temporary failures, learning history and device-local data. Keep the PC experiment outside the production path until the gates are met.

## 9. Research kit and boundaries

- `scripts/japanese-quality/pilot.mjs` is dependency-free and works outside the checkout. It writes one JSON report in the current folder per run. It cannot certify translations. A forced choice with the intended target supplied is easier than parsing raw lyrics. Two reversed orders expose some biases, not all. The diagnostic probes are previously observed examples plus isolated ambiguity controls. Keep them out of production lessons and the independent evaluation set.
- `scripts/japanese-quality/offline-policy.mjs` implements the format and the deny-only decision rule in Node. Its tests use fake data. No iOS database, file picker, WebSocket, profile approval screen or production eligibility classifier is connected. The sample validator is a starting point, not the entire security boundary. Production additionally needs strict UTF-8/duplicate-key handling, transport bounds, safe text rendering, atomic writes and device testing.
- `pilot.check.mjs` simulates Ollama completely. Run `node --test scripts/japanese-quality/pilot.check.mjs scripts/japanese-quality/offline-policy.check.mjs`. The included device-free checks validate code behavior, not Japanese fluency. The separate [historical Reels test](../scripts/japanese-quality/audit/README.md) intentionally fails on the 3.0 baseline.
- Existing app conventions and measurements come from [Japanese quality](japanese-quality.md), [Breakdown](breakdown.md), [PC link](pc-reader.md), [Songs](songs.md) and [project constraints](../CLAUDE.md). If this work is adopted, update the translation-only policy explicitly for offline, marked display hints and **veto-only** analysis. Do not expand permission to generated lessons, automatic grading, background inference, remote services or new learner-facing obligations.
