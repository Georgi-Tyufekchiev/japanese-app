# Tatoeba: the spike and the plan for the switch

The spike for `work-plan.md` 3a step 3 (19 November 2026). Today the ETL reads the Tanaka corpus (`examples.utf.gz` from
EDRDG). The plan moves the stored example sentences to the current Tatoeba export (CC BY 2.0 FR) in a release of its
own. Nothing here is built yet. The analysis scripts were throwaway: a Jest breakdown pass is in
`.etl-cache/tatoeba/spike/` (gitignored), and the rest were not kept. Background:
`example-sentences.md` 3.6, 4.1, 4.2 and 7, and `breakdown.md` 3.

## 1. What the Tanaka file is

`examples.utf` is not a separate corpus. It is EDRDG's weekly export of Tatoeba's own Japanese index (`jpn_indices`):
- `#ID=x_y`: x is the Tatoeba id of the English sentence and y is the Tatoeba id of the Japanese one. Our
  `sentences.id` is therefore already the Tatoeba Japanese id.
- The B lines are Tatoeba's index lines.

Between the cached copy (21 October 2026) and the current one (14 November 2026):
- The same 147,836 ids appear in the same order, so the held-out sample (2,957 lines) is identical.
- 128 B lines changed and no Japanese text changed.

So "switching to Tatoeba" means using what EDRDG leaves out:
- the current text and English of each line;
- who owns each sentence, its tags and its reviews;
- above all, the ~86,000 Japanese sentences that have an English translation but no index line.

## 2. The download

The files are in `.etl-cache/tatoeba/`, which is gitignored (`.gitignore` line 42, `.etl-cache/`). They were downloaded
on 19 November 2026. The exports are dated 14 November 2026: Tatoeba rebuilds them weekly and keeps no old versions.

| File | URL (`https://downloads.tatoeba.org/exports/` + …) | Size | Rows |
|---|---|---|---|
| Japanese sentences, owner, dates | `per_language/jpn/jpn_sentences_detailed.tsv.bz2` | 4.5 MB | 248,989 |
| English sentences | `per_language/eng/eng_sentences.tsv.bz2` | 24.9 MB | 2,041,097 |
| Japanese → English links | `per_language/jpn/jpn-eng_links.tsv.bz2` | 1.5 MB | 280,770 |
| Japanese index (the B lines) | `jpn_indices.tar.bz2` | 2.9 MB | 150,075 (148,826 ids) |
| Tags | `per_language/jpn/jpn_tags.tsv.bz2` | 0.2 MB | 155,652 |
| Skill levels of users with Japanese | `per_language/jpn/jpn_user_languages.tsv.bz2` | 32 KB | 3,808 (669 native, level 5) |
| Original or translated | `per_language/jpn/jpn_sentences_base.tsv.bz2` | 0.8 MB | 248,989 |
| Reviews (all languages, "experimental") | `users_sentences.csv` | 98.9 MB | filtered to Japanese ids |
| Audio (not used: licence per recording) | `per_language/jpn/jpn_sentences_with_audio.tsv.bz2` | 34 KB | 6,420 |

For comparison, `.etl-cache/tatoeba/` also holds the current EDRDG file (`examples-2026-11-14.utf.gz`). The ETL needs
every file above except audio.

The three downloads that dominate the size are `users_sentences.csv`, the English sentences and `links`. For
`users_sentences.csv` there is no per-language file. Column formats are listed on the downloads page: tab-separated,
with `\N` for null.

## 3. Overlap with Tanaka

| Measure | Lines |
|---|---|
| Tanaka lines (all have an index line in Tatoeba) | 147,836 |
| Their Japanese id still in Tatoeba | 147,755 (81 deleted) |
| Same Japanese text by id | 147,671 (84 corrected since) |
| Text found under any id / same near-duplicate key | 147,671 / 147,673 |
| Tanaka's English id still linked to the line | 146,164 |
| Tanaka's English text identical to Tatoeba's | 146,548 |
| Tatoeba Japanese sentences not in Tanaka | 101,234 |
| … with an English translation | **86,321** (86,016 new near-duplicate keys, 77,566 in the 8–30 band) |
| … with an English translation and an index line | 666 (the index barely grew) |

The new lines are mostly recent: about 13,000–14,000 a year in 2020–2022 and 9,000 in 2023. Their owners are mostly
natives (4). Many are translations of English sentences (`base` > 0 for 70,924, original for 14,112).

They also follow a Tatoeba habit: **15,155 (17.6%) name Tom, Mary or John** (トム, メアリー, ジョン).

### 3.1 Words that have no sentence today

The linkage is the ETL's own (`parseTanakaCorpus`): a word is linked when its surface appears verbatim in the line, and
the per-word cap and order are the same. The new lines have no B line, so their words come from the phone's breakdown
(`breakDownTexts`, no hybrid). Over all 86,321 lines the breakdown took 195 s in Jest on this PC.

The ETL rerun on the cached files gives 57,115 sentences and 75,215 links; `assets/dict.db` has 57,102 and 75,212.
The small difference comes from source drift since that build.

| Word set (common words) | Words | No sentence today | Gain from Tatoeba |
|---|---|---|---|
| Spike definition of 4.1 (`jlpt` 4–5 or 3,000 most used content words; approximated) | 4,905 | 823 (the doc's 808) | **275** (verbatim upper bound 352) |
| Built definition: own level N5–N4 (`vocab_jlpt`) | 1,262 | 74 | **56** (あの, この頃, 子ども, 友だち, 一月, 観る, 充分, 昼休み, ２日…) |
| Every common word | 23,026 | 8,559 | **2,445** (おめでとうございます, お好み焼き, キラキラ, ゴミ箱…) |

Notes:
- The 666 new indexed lines alone give 0.
- Many gains are spellings the Tanaka index never uses (子ども, 友だち, digit dates). The rest are words of everyday
  speech.
- What stays empty is mostly compounds and set phrases (一方通行, 悪しからず, 以て).

## 4. Keeping the statistics comparable

`usage`, `word_bigrams` and the `breakdown:eval` sample need a Japanese index (gold word lists). Tatoeba's new lines
have none.

| Option | What changes (measured) |
|---|---|
| **A. Count over the Tanaka index, as now** (pinned `examples.utf.gz`); Tatoeba only for the stored sentences | Nothing: `usage`, `word_bigrams` and the eval sample are byte-identical while the file is pinned. A refresh of the EDRDG file would change 128 B lines (4 weeks of drift), ids and order unchanged. |
| B. Count over Tatoeba's `jpn_indices` instead | 147,180 indexed lines with English (−656). The JMdict word choice shifts (54 words only with Tanaka, 13 only with Tatoeba, because `countHeadwords` feeds it). `usage` differs for 2,866 words, 15 by more than 10%; rank correlation 0.998. `word_bigrams` has 72,015 pairs instead of 72,446: 70,612 shared, 20,135 with the same PMI, 58,336 within 0.1. The held-out sample by file order shares only **56 of 2,944** lines (a different order), so it would need a frozen id list; 2,929 of the 2,957 held-out ids are still indexed. The eval figures would move. |
| C. Count over every line, the new ones split by the breakdown | Circular (the breakdown would learn from its own output), and the new lines have no gold for the eval. Rejected. |

**Recommended: A.**
- The index source stays `examples.utf.gz`, now pinned: its SHA-256 goes in the version record, and `--refresh` warns
  when it changes.
- The Tatoeba exports decide only what goes into `sentences` / `sentence_words`.
- `example-sentences.md` 4.2 stays true word for word, and `breakdown:eval` gives the same numbers.

Moving the index to Tatoeba's own file (B) can be a later, separate step with a frozen id list for the eval and a
re-baseline. It brings nothing to the learner.

Under A, the stored lines from the Tanaka set take Tatoeba's current Japanese and English:
- 84 corrected texts;
- 81 deleted ids are not stored, but are still counted in the statistics.

## 5. New score signals

They are passed through `scoreSentence`'s `extra` (`{ points, flags }`, already in place).

| Signal | Tanaka lines | New lines with English | Rule tried |
|---|---|---|---|
| Tag `proverb` / `translated proverb` / `translated-proverb` / `saying` (358 / 26 / 40 / 4; `idiom` 168 not used) | 240 | 147 | flag 1 and −35 when the JMdict proverb rule did not already fire: 90 more Tanaka lines flagged (145 with the new lines) |
| Owner native in Japanese (level 5 in `jpn_user_languages`, 669 users) | 36,560 (adopted; 99,377 have no owner) | 70,201 (81%) | +5 when the line has no checked (`~`) word, the same weight as checked |
| Review −1 (native reviewers gave 872 of the 879) | 879 | 330 | −20 |
| Reviews +1 only | 12,077 | 19,238 | +5 |
| `@needs native check` (170), `@check translation` (47), `@change` (58), `@check` (6) | 102 | ~107 | −10 |
| `base`: original or translated | 642 / 690 (mostly unknown) | 14,112 / 70,924 | not used (translated from English is the norm, and the English is then the original) |

What the signals do to the store:
- **Tanaka lines only, with signals**: about 8,000 of the stored lines change (49,138 of 57,812 the same), and lines
  under 60 fall from 16,837 to 16,143.
- **With the new lines** (signals on): 72,113 sentences (+26%), 24,674 of them new; 89,103 links; 26,303 words with a
  sentence (+3,497); N5–N4 words with 8 or more sentences go from 1,108 to 1,178 of 1,262.
- The mean quality is 63 for both sources.
- Without the signals the new lines win fewer places (19,098), because nothing tells a native line from an orphan.

The fixture (`scripts/etl/__tests__/fixtures/example-sentences-labelled.tsv`) keeps working: its texts are Tatoeba's.

Two things to read by eye before tuning (step T4):
- **Tom and Mary**: the name rule (−5, an unlinked katakana run) applies only where トム is not a word.
- **Translated English**: the English of the new lines is often the source, so "doubtful English" fires less.

## 6. Size, and the grammar pool

Sizes are for the tables alone, rebuilt and vacuumed. Today `sentences` + `sentence_words` take 8.4 MB of the 42.4 MB
`dict.db` (`dbstat`).

| | Stored lines | Tables | Grammar pool (every kept line in the band) |
|---|---|---|---|
| Today (Tanaka) | 57,115 | 8.4 MB | 137,838 lines, 14.6 MB on their own |
| Tatoeba, signals on | 72,113 | **10.4 MB (+2.0)** | 214,781 lines, 22.0 MB on their own |

**The grammar pool decision (`example-sentences.md` 4.1, 7):**
- Today a pattern search scans 57k rows. With Tatoeba it scans 72k rows: each pattern page gains about a quarter more
  real lines at no extra cost.
- A full pool would add about +9 MB on Tanaka, or about +15 MB on Tatoeba, and pattern searches would scan about 3.7×
  as many rows as today.

Recommendation: **no pool on the phone; the word lines only** (as now). If the PC wants more lines per pattern later, a
PC-only pool file is the place for it (like `morph.db`, never committed). This is the learner's call (7).

## 7. Licence and attribution

The licence is CC BY 2.0 FR for the sentences (Tatoeba's downloads page and terms 6.2 / 6.5). The Tanaka Corpus itself
is public domain, but the corrected versions on Tatoeba are CC BY. Audio has a licence per recording and is not used.

Tatoeba's FAQ asks for:
- a statement that the sentences are from Tatoeba, with a link to https://tatoeba.org;
- a mention that the data is CC BY 2.0 FR.

The terms (6.2, 6.5) say reuse must cite the sentence's author. CC BY 2.0 itself asks for:
- the licence's URI (https://creativecommons.org/licenses/by/2.0/fr/);
- credit that names the use (for example, "example sentences from Tatoeba").

`dict.db` is committed, which counts as distribution, so this applies even to a personal app.

What the switch needs:
- **THIRD_PARTY_NOTICES.md**: a Tatoeba row (link, CC BY 2.0 FR with its URI, "sentences by Tatoeba contributors; each
  sentence's author is on its page, `https://tatoeba.org/sentences/show/<id>`"). The Tanaka row stays for the index.
- **Settings → About** (`app/settings.tsx` 475), the word page's line (`components/WordPage.tsx` 403, "Tanaka Corpus /
  Tatoeba (CC BY)") and Onigi Reader's Data page (`reader/src/study/DataView.tsx` 93): "Example sentences from
  Tatoeba (tatoeba.org), CC BY 2.0 FR".
- **The source row**: `source_tatoeba` with the export date, next to `source_tanaka` (`app/settings.tsx` 276).
- **Per-sentence authors**: the learner chooses between two options.
  - Recommended: the id is enough, because it is on the sentence's page, and this is what the FAQ asks.
  - Stricter (terms 6.2): store the Japanese and English owners (a small `sentence_authors` table, well under 1 MB) and
    show "Tatoeba · <name>" quietly on a line's own page.

## 8. Steps for the switch

One release, after the learner has installed 2.15.0. One step per subagent, in order. Each step ends with:
- `npm test`, `npm run typecheck` and `npx expo lint --max-warnings 0`;
- `breakdown:eval` from T3 on.

| Step | What | Model · effort |
|---|---|---|
| T1 | **Sources and parsing.** Add the Tatoeba exports of section 2 to `scripts/etl/sources.js`: cached, the version is the export's Last-Modified date, and `users_sentences.csv` is streamed and filtered to Japanese ids. Pin `examples.utf.gz` (SHA-256 in the version record; `--refresh` warns on change). New `scripts/etl/tatoeba.js` with pure parsers (sentences, links, tags, skill levels, reviews, base) and tests on small fixtures in `scripts/etl/__tests__/`. Normalise `\r\n`. The output of `db:build` is unchanged. | Sonnet · high |
| T2 | **Linking the new lines.** `npm run tatoeba:link` runs in Jest like `parser:train`: the phone's breakdown (no hybrid) over every Japanese line with English and no index line, on the current `assets/dict.db`. It writes `.etl-cache/tatoeba/links.jsonl` (id, text hash, word ids with surfaces, unknown count), about 3–4 minutes. `db:build` reads it: lines whose hash or word ids no longer match are skipped and counted, and with no file only index lines are stored. Word ids are stable, so the previous `dict.db` is a safe input. | Sonnet · high |
| T3 | **The store.** Split `parseTanakaCorpus` into counting (the index only: `usage`, `word_bigrams`, unchanged; a test compares both outputs with the old function on the pinned file) and storing. The store takes the index lines with Tatoeba's current text and English (81 deleted ids skipped) plus the linked new lines. The English is the index's meaning id when still linked, else the `base` English sentence, else the lowest linked id. The signals of section 5 go in through `extra`. Same selection rule, filter, near-duplicates and cap. Bump the dictionary schema (`DICTIONARY_SCHEMA_VERSION`, `SUPPORTED_DICTIONARY_SCHEMA`) only if a column or table is added (the authors, 7). Rebuild `dict.db`; `breakdown:eval` must be identical. Print the section 5 figures. | Sonnet · high |
| T4 | **Reading the new lines.** 150 stored new lines across the score range, plus the Tom and Mary lines and the changed Tanaka picks. Tune the points in `SENTENCE_SCORE` (and a light rule for names if needed). The fixture thresholds must hold. Report before and after to the learner. | Opus · medium |
| T5 | **Evals and generated files.** Re-baseline `card-parse`, `grammar-flips` and `questions` with old and new `dict.db` in one step (`DICT_DB=`, `example-sentences.md` 4.2). Regenerate what E1 and E3 regenerated (the daily crosswords' stamps, the Narabekae pools, the "Try one of these" lines). Re-run `sentences.integration.test.js`, `breakdown.integration.test.js` and `grammar.integration.test.js`. | Sonnet · medium |
| T6 | **Attribution and docs.** Everything in section 7 except the reader's Data page, which waits until no other agent is working on `reader/`. Update `example-sentences.md` (3.6, 4.1, 7), `breakdown.md` 3 (the index stays Tanaka's), CLAUDE.md constraint 4 (Tatoeba for stored sentences, Tanaka for the index) and `docs/README.md`. Bump `app.json` / `package.json`. | Sonnet · medium |

The learner's decisions (19 November 2026):
- per-sentence authors (7): the sentence id links to its page on tatoeba.org, which names the author; no owners stored;
- the grammar pool (6): none on the phone;
- a −1 review only ranks a line lower (−20, as tried); it is never dropped for that alone.
