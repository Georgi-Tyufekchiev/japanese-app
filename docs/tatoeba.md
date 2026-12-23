# Tatoeba: the spike and the plan for the switch

The spike for `work-plan.md` 3a step 3 (19 November 2026). Today the ETL reads the Tanaka corpus (`examples.utf.gz` from
EDRDG). The plan moves the stored example sentences to the current Tatoeba export (CC BY 2.0 FR) in a release of its
own. Steps T1, T2 and T3 of the plan (8) are built; nothing else is yet. The analysis scripts were throwaway: a Jest breakdown pass is in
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
| T1 | **Built (19 November 2026), see 8.1.** **Sources and parsing.** Add the Tatoeba exports of section 2 to `scripts/etl/sources.js`: cached, the version is the export's Last-Modified date, and `users_sentences.csv` is streamed and filtered to Japanese ids. Pin `examples.utf.gz` (SHA-256 in the version record; `--refresh` warns on change). New `scripts/etl/tatoeba.js` with pure parsers (sentences, links, tags, skill levels, reviews, base) and tests on small fixtures in `scripts/etl/__tests__/`. Normalise `\r\n`. The output of `db:build` is unchanged. | Sonnet · high |
| T2 | **Built (20 November 2026), see 8.2.** **Linking the new lines.** `npm run tatoeba:link` runs in Jest like `parser:train`: the phone's breakdown (no hybrid) over every Japanese line with English and no index line, on the current `assets/dict.db`. It writes `.etl-cache/tatoeba/links.jsonl` (id, text hash, word ids with surfaces, unknown count), about 3–4 minutes. `db:build` reads it: lines whose hash or word ids no longer match are skipped and counted, and with no file only index lines are stored. Word ids are stable, so the previous `dict.db` is a safe input. | Sonnet · high |
| T3 | **Built (20 November 2026), see 8.3.** **The store.** Split `parseTanakaCorpus` into counting (the index only: `usage`, `word_bigrams`, unchanged; a test compares both outputs with the old function on the pinned file) and storing. The store takes the index lines with Tatoeba's current text and English (81 deleted ids skipped) plus the linked new lines. The English is the index's meaning id when still linked, else the `base` English sentence, else the lowest linked id. The signals of section 5 go in through `extra`. Same selection rule, filter, near-duplicates and cap. Bump the dictionary schema (`DICTIONARY_SCHEMA_VERSION`, `SUPPORTED_DICTIONARY_SCHEMA`) only if a column or table is added (the authors, 7). Rebuild `dict.db`; `breakdown:eval` must be identical. Print the section 5 figures. | Sonnet · high |
| T4 | **Built (20 November 2026), see 8.4.** **Reading the new lines.** 150 stored new lines across the score range, plus the Tom and Mary lines and the changed Tanaka picks. Tune the points in `SENTENCE_SCORE` (and a light rule for names if needed). The fixture thresholds must hold. Report before and after to the learner. | Opus · medium |
| T5 | **Built (20 November 2026), see 8.5.** **Evals and generated files.** Re-baseline `card-parse`, `grammar-flips` and `questions` with old and new `dict.db` in one step (`DICT_DB=`, `example-sentences.md` 4.2). Regenerate what E1 and E3 regenerated (the daily crosswords' stamps, the Narabekae pools, the "Try one of these" lines). Re-run `sentences.integration.test.js`, `breakdown.integration.test.js` and `grammar.integration.test.js`. | Sonnet · medium |
| T6 | **Attribution and docs.** Everything in section 7 except the reader's Data page, which waits until no other agent is working on `reader/`. Update `example-sentences.md` (3.6, 4.1, 7), `breakdown.md` 3 (the index stays Tanaka's), docs/rules.md 4 (Tatoeba for stored sentences, Tanaka for the index) and `docs/README.md`. Bump `app.json` / `package.json`. | Sonnet · medium |

### 8.1 T1 as built

- `scripts/etl/bzip2.js`: a bzip2 decoder and a tar reader (Node has no bunzip2 and the ETL adds no dependency). It
  checks every block's CRC and the stream's, so a damaged download fails. All the cached exports decode byte for byte
  like the spike's extracted copies (the largest, English, in 5 s).
- `scripts/etl/tatoeba.js`: pure parsers `parseJapaneseSentences` (id, text, owner, dates), `parseEnglishSentences`
  (optionally only wanted ids), `parseLinks` / `linksByJapanese`, `parseTags`, `parseSkillLevels` / `nativeUsers`,
  `parseBase` (0 original, id = translated from it, unknown left out), `parseIndices` (kept for option B), and the
  reviews: `parseReviewLine` / `addReview` / `parseReviews` and `readReviews` (streams the 99 MB csv, keeps a tally per
  Japanese id: `up`, `down`, `unsure`, `downBy`).
- `scripts/etl/sources.js`: `ensureTatoebaSources` downloads the exports into `.etl-cache/tatoeba/` (the version is
  the export's Last-Modified date, in that folder's own `versions.json`), `readTatoebaText` gives a normalised text
  and `tatoebaFile` the path of the streamed csv. `db:build` calls `ensureTatoebaSources` from T3 on (8.3); `meta` has no
  Tatoeba row before T6's `source_tatoeba`.
- The pin: `TANAKA_SHA256` in `sources.js` is the SHA-256 of the cached `examples.utf.gz` (21 October 2026 copy).
  A normal run warns when the cached file is another; `--refresh` keeps the pinned file and saves a different download
  as `examples.utf.gz.latest`, with a warning. The hash lives in code, not in the version record, because every
  version-record key becomes a `source_*` row of `meta`. The 14 November copy (`tatoeba/examples-2026-11-14.utf.gz`) is
  not the pin (128 B lines differ); moving the pin means re-baselining `breakdown:eval`.
- `DICT_BUILD_OUT=<file> npm run db:build` builds to another file and leaves `assets/dict.db` and
  `dict-version.json` alone.
- Tests: `bzip2.test.js` (fixtures made with the bzip2 command, one with two blocks), `tatoeba.test.js`,
  `tatoeba.integration.test.js` (cached files, skipped without them; also checks the pin).
- "No change", checked: a build to a copy before the edits and one after, every table hashed row by row in rowid order:
  22 of 23 tables identical, the other is `meta`, where only `built_at` differs. The committed `assets/dict.db` is a
  third thing: it was built from sources downloaded between 9 and 19 November (`meta` `source_*`), while `.etl-cache`
  holds the 21 October JMdict, KANJIDIC2 and the rest. That is the spike's 57,115 against 57,102 sentences (40,587
  against 40,604 words): JMdict drift, not Tanaka, which the pin now holds still. Left unchanged.

### 8.2 T2 as built

- `npm run tatoeba:link` (`scripts/etl/__eval__/link.tatoeba-link.js`, Jest like `parser:train`): the phone's
  `breakDownTexts` (no hybrid) on the node:sqlite stand-in with `assets/dict.db` attached (`DICT_DB=` for another copy),
  250 lines a batch, over `readCandidates`: Japanese lines with a link to an English line that exists in
  `eng_sentences` and no index line (the `y` of `#ID=x_y`, `indexLineIds`). It writes `.etl-cache/tatoeba/links.jsonl`
  through a `.part` file renamed at the end. `LIMIT=n` writes `links.sample.jsonl` instead.
- Since 23 December 2026 the breakdown gets the phone's own corrections first (`scripts/etl/__testSupport__/linkChain.js`), and a
  word the line leaves open is not linked. `v` is the version of these rules (`LINK_RULES`); `db:build` skips older links and
  says to run `npm run tatoeba:link`.
- A line of the file: `{ id, v, hash, words: [[wordId, surface], ...], unknown }`. `hash` is the first 16 hex of the SHA-256
  of the line's text as in `jpn_sentences_detailed`; `words` are the `word` pieces in text order (grammar-table pieces
  are not kept, as `sentence_words` has only words); `unknown` counts the `unknown` pieces.
- `scripts/etl/tatoebaLinks.js`: pure `selectLinkLines`, `linkRecord`, `validateLinks(content, texts, wordIds)`, and the
  readers `loadLinks` / `linksForBuild(cacheDir, wordIds)` (current texts from the cached sentences export). They return
  `{ links: Map id -> { words: [{ wordId, surface }], unknown }, stats }`; `stats` has `read`, `linked`, `skippedHash`,
  `skippedWordId`, `skippedGone` (the line left the export), `malformed` and `missing` (no file: only index lines are
  stored). A line twice in the file keeps its last record. Tests: `tatoebaLinks.test.js`.
- `db:build` prints the counts after the sentence step; T3 stores the valid links (8.3). T3 takes
  `linksForBuild(...).links` from the same call.
- The run of 20 November 2026 (181 s): 86,311 lines, 359,056 word pieces (4.16 a line), 0.311 unknown pieces a line,
  64,422 lines (74.6%) with none. Checked against the build's own word set: 86,280 valid, 31 skipped by word id, none by
  hash. The 31 are words that the committed `dict.db` has (built from newer JMdict, see 8.1) and the cached sources
  lack: the file is made on the dictionary that ships and checked against the one being built, so a build from the
  shipped dictionary's own sources skips none.
- "No change", checked as in 8.1: a build to a copy before the edits and one after, every table hashed row by row: 22 of
  23 identical, `meta` differing only in `built_at`.

### 8.3 T3 as built

- **Counting and storing apart** (`scripts/etl/sentences.js`): `countCorpus(text, words, grammarTexts)` reads the pinned
  index and returns `usage`, `bigrams` and `lines` (id, `englishId` = the x of `#ID=x_y`, Tanaka's text and English,
  tokens, `checked`). `storeSentences(lines, words, usage, options)` scores, drops violence / sex and near-duplicates,
  and applies the per-word cap, exactly as before; a line may carry `extra` (the signals), `unknown` (pieces a linked
  line has no token for) and `origin` (`'index'` | `'new'`). `parseTanakaCorpus` is now the two in a row, for the old
  tests. `__testSupport__/legacyTanakaCorpus.js` is a frozen copy of the old function, and `tatoebaStore.test.js` checks
  `usage`, pairs, sentences, links, stats and `lineScores` of the new code against it on the pinned file.
- **The store** (`scripts/etl/tatoebaStore.js`): `loadTatoeba` reads the cached exports (reviews streamed),
  `assembleLines` makes the lines, `chooseEnglish` picks the English (the index's id while it is linked and its English
  exists, else `base`, else the lowest linked id; an index line none of these serves keeps Tanaka's own English).
  `tatoebaExtra` and the weights (`SENTENCE_SCORE.tatoeba`, `PROVERB_TAGS`, `CHECK_TAGS`) are in `sentenceScore.js`, for T4
  to tune. A positive `extra.points` is a penalty. Rules as in section 5: a proverb tag adds the JMdict proverb weight
  and flag only when the JMdict rule did not fire; a native owner −5 unless the line has a checked word; any "not ok"
  review +20, else any "ok" review −5; one of the four check tags +10.
- Before storing, `scripts/etl/linkReview.js` corrects the links (usage and word pairs keep their counts): なる after に, と or く is
  成る; for a short list of spellings (辛い, 床, かぎ, レバー…) the English says which word it is; では and じゃ inside a clause are not
  "well then"; last, the pairs confirmed wrong in `scripts/auditN5/reviewed.json` take the right word or lose the link. The
  English is trusted for that list only: tried on every spelling, about half of what it changed on index lines was wrong.
- `db:build` calls `ensureTatoebaSources`, counts the index, reads `links.jsonl` (`linksForBuild`), stores, and prints the
  figures below. It stores the three variants in memory to print them (about 10 s more). No column or table was added
  (the authors stay on tatoeba.org, 7), so the dictionary schema stays 9. `meta` has no Tatoeba row (T6). Stored ids are
  Tatoeba's Japanese ids, so a sentence page is `https://tatoeba.org/sentences/show/<id>`.
- Where T4 can read the lines: `sentences` (`id`, `japanese`, `english`, `quality`, `flags`) holds all of them, the new
  ones being the ids not in the pinned index (`indexLineIds(corpus)` in `tatoebaLinks.js`); the signals are not stored,
  only their effect in `quality` / `flags`. To score or inspect a line before storing, call `assembleLines` and
  `storeSentences` as `seed-kanji.js` does; `DICT_BUILD_OUT=<file> npm run db:build` builds a copy.

**The sources.** The committed `dict.db` (19 November) was built from newer downloads than `.etl-cache` held. Before the
rebuild the cached JMdict, KANJIDIC2, KanjiVG, JmdictFurigana, UnicodeData, kanji-data, Kanjium and CILI were deleted and
fetched again (20 November; the old ones are not kept in the repository). The Tanaka index stays the pinned 21 October
file, WordNet (fixed v2.0) and the Waller lists were already as committed. The 20 November JMdict is a day newer than
the committed one, so an exact match is impossible; the run below is the closest.

| Table | Committed | A (pre-T3 code, today's sources) | B (T3) |
|---|---|---|---|
| words | 40,604 | 40,605 | 40,605 |
| word_forms | 98,461 | 98,465 | 98,465 |
| word_kanji | 63,031 | 63,029 | 63,029 |
| sentences | 57,102 | 57,107 | **72,093** |
| sentence_words | 75,212 | 75,208 | **89,080** |
| word_bigrams | 72,441 | 72,442 | 72,442 |
| word_meanings | 5,418 | 5,408 | 5,408 |
| word_relations | 24,485 | 24,607 | 24,607 |
| kanji, verb_pairs | 2,780, 235 | same | same |

Committed against A is source drift (one word fewer: 号線; two more: つまされる, ピシピシ). A against B differs in `sentences`
and `sentence_words` and `meta.built_at` only: every other table hashes the same, row by row. `breakdown:eval` (2,957
held-out lines): committed 91.7 recall / 82.7 precision / 55 complete / 97.4 readings; A and B 91.8 / 82.7 / 55 / 97.4,
with identical text apart from the timing. The +0.1 recall comes from the newer JMdict, not from T3.

**Tatoeba, A against B** (the build prints these):
- Index lines: 147,836 counted; 81 deleted ids not stored; 84 corrected texts; 475 with another English (the index's id
  146,066 times, lowest linked 452, none linked so Tanaka's text kept 1,237; `base` never decided an index line).
- New lines: 86,308 valid links assembled (English from `base` 63,529, lowest linked 22,779); 24,678 stored.
- Stored: 57,107 → **72,093** sentences (+26%), of which 24,678 are new; 41,493 of the 57,107 are still stored and
  15,614 are replaced; links 75,208 → 89,080; words with a sentence 22,803 → 26,298 (3,502 gained one, 2,450 of them
  common, 7 lost their only one); common words without a sentence 8,568 → 6,122.
- With the signals on the index lines alone (no new lines): 57,786 sentences, 49,101 of them stored before, lines under
  60 from 16,835 to 16,125, mean quality 61.3 → 63.3.
- With the new lines: lines under 60: 21,642, mean quality 63.0, N5-N4 words (own level, common) with 8 or more sentences
  1,108 → 1,178 of 1,262.
- Signals met (index and new lines): proverb tag and no JMdict proverb 173, native owner without a checked word 101,263,
  "not ok" review 1,207, "ok" review only 31,312, a check tag 209.
- Size: `dict.db` 42,414,080 (committed) / 42,434,560 (A) / **44,466,176 bytes (B)**, +2.03 MB, the +2.0 MB of section 6.
  `sentences` + `sentence_words` with their indexes: 7.99 → 9.93 MiB.

Left for T5 (their pins follow the stored sentences or `dict-version.json`): `examples.integration.test.js` (pinned
examples of 食べる, 学校, たい, ている), `queries.integration.test.js` ("picks the example sentence with the fewest other
words": 食べる's first example now has no other kanji word to begin with), `dbBudget.integration.test.js` (the captured
answers), `daily.integration.test.js` (the Narabekae pool files, 32 lines no longer pass), `crosswords.integration.test.js`
(the five files carry the old dictionary stamp, `npm run daily:crosswords`). `sentences.integration.test.js` was T3's to
update: a stored sentence is now Tatoeba's current line with its id (and at most the 84 corrected differ from the index).

The learner's decisions (19 November 2026):
- per-sentence authors (7): the sentence id links to its page on tatoeba.org, which names the author; no owners stored;
- the grammar pool (6): none on the phone;
- a −1 review only ranks a line lower (−20, as tried); it is never dropped for that alone.

### 8.4 T4 as built

Read by eye (20 November 2026): 150 stored new lines across the score bands, with each line's owner, `base`, reviews
and tags; the new lines by signal; every tag on a stored line; the Tom and Mary lines; 37 replaced Tanaka picks; the
7 words that lost their only sentence.
- **What the reading found.** From 60 up the new lines are as good as Tanaka's or better: short, spoken, with matching
  English. The native-owner and "ok"-review bonuses pick the best lines. 40-59 is Tom, unlinked loanwords and
  learners' lines. Under 40 are paragraphs, dialogues, news, Bible verses and speeches, stored only where a word has
  nothing better.
- **The changes** (`sentenceScore.js`; the T3 weights are kept):
  - `tatoeba.learnerOriginal` 5: the owner is known and not native, `base` is original, and there is no "ok" review.
    A learner's own Japanese was the stiffest group (stored mean 46.8 against 60.6 for a native speaker's originals).
  - `tatoeba.oddTag` 15 for `ODD_TAGS`: not a sentence, non-sentence, incomplete sentence, possibly unnatural,
    extra-long sentence, old kana, classical japanese (bungo), archaic, (from the) bible, haiku, poetry.
    "old-fashioned" is not one.
  - `tatoeba.aboutTatoeba` 20 for タトエバ / Tatoeba in the text (the site's in-jokes scored 75-80).
  - The sex filter gained 屍姦 / necrophil….
  - `assembleLines` passes `learnerOwner` and `original` and counts the three new signals: 2,759, 236 and 114 lines met.
- **Names.** No new rule. トム is not a JMdict word, so a Tom line already starts 13 lower (−5 name, −8 hard word for
  the unknown piece). Tom leads 259 of 16,916 common words (184 of those have one or two lines) and holds 2.1% of the
  first-five slots (29 of 6,110 for N5-N4 words).
- **The 7 lost words.** Five lines were deleted on Tatoeba: ジェラシー, 新着, 地下道, 伝家 + 宝刀 (one line), 標準的.
  二手 lost to a near-duplicate new line, which the breakdown links as 二 + 手. T4 adds 屍 (its only line was the
  filtered one).
- **Figures, T3 → T4:**
  - 72,093 → 72,072 sentences (24,678 → 24,633 new), 89,080 → 89,078 links;
  - 26,298 → 26,297 words with a sentence;
  - quality under 60 21,642 → 21,873, mean 63.0 → 62.9;
  - N5-N4 words with 8+ sentences 1,178 (same).

  115 lines left the store and 94 came in; 1,212 kept lines changed quality. Only `sentences`, `sentence_words` and
  `meta` differ. `breakdown:eval` is identical (91.8 / 82.7 / 97.4).
- **Left to the learner.** 91 stored lines are over 100 characters (Tanaka had 8; the longest is 302). They rank last,
  but 31 words have nothing else, so no length cut was made.
- **For T5.** The re-baselines follow this `dict.db`. Under full-suite load `tatoeba.integration.test.js`'s review
  stream needed more than 5 s (now 60 s). One `examples.integration.test.js` test failed with "database is locked" in
  the full run but passes alone.

### 8.5 T5 as built

Evals run on the old `dict.db` (`git show HEAD:assets/dict.db`, via `DICT_DB=`) and the T4 one, same code, 20 November 2026.
The two runs differ only in the sample (every 10th stored line, odd ids for `questions`).
- **card-parse** (sentence type, without the parse → with it): sample 5,763 → 7,068 lines, 5,873 → 7,267 cards. Type
  changes 96 → 100 (invitation → statement 59 → 56, command → statement 17 → 18, command → question 1 → 3); negative notes
  the same 153 → 217, different 1 → 2, only with / only without the parse 0 / 1 → 0 / 0.
- **grammar-flips**: nothing missed in its own example with the roles on or off (as before). Lost with the roles: to-and
  77 → 98, no-possessive 163 → 277, noun-modification 149 → 202 (the sample is 23% bigger); gained: kedo 78 → 98,
  kara-node 9 → 11. The proportions hold, no pattern changed behaviour.
- **questions** (gold: the English's "?"): dev 27,918 → 34,988 lines, 1,554 → 3,036 questions; read as a question 1,129
  → 1,825, **precision 98.5% → 98.4%, recall 71.6% → 59.2%**. Not a code change: the new Tatoeba lines are spoken and
  half of them are questions only by rising intonation once the ？ is taken off (財布を無くしたことある, 縄跳びってできる,
  それ科学的に証明されてんの), plus some English "?" on a Japanese statement (長いことお待たせいたしました). Left as it is;
  a card rule for these (docs/breakdown.md 7.5) would be new work, and a line read as a question wrongly costs more than
  one missed.
- **breakdown:eval** is unchanged by T5 (T4: 91.8 / 82.7 / 97.4).

Generated files made again:
- `npm run daily:crosswords`: stamp of the five files (the start day 2026-11-04 is kept); N5-N3 differ only in the
  stamp, N1 and N2 in a few clues.
- `npm run daily:narabekae -- --analysis 2.1.2` (with the parser data): N5 759 → 658 sentences, N4 618 → 602, N3 150 →
  154, N2 and N1 1,500 each; N5 and N4 lose lines because the short spoken lines Tatoeba's picks replaced Tanaka's with
  often fail the level's kanji or chunk rules; every pattern still has 1 or more (N5 49 of 60, N4 57 of 61, N3 10 of 12).
- "Try one of these" (`reader/src/study/breakdownExamples.ts`): three ids were replaced Tanaka lines and are not stored
  any more; now 158276, 138203 and 149078 (a new line each for たい, ている and a request).

Pins moved (each new pick read, all short, spoken, with its English; none shows a real problem):
- `examples.integration.test.js`: the three best lines of 食べる, 学校, たい and ている are now spoken Tatoeba lines.
- `queries.integration.test.js` ("fewest other words"): 食べる's best line has no other kanji word now, so the test takes
  the first of 食べる, 飲む, 読む, 買う, 作る, 使う, 待つ whose best line still has one; the rule it checks is unchanged.
- `dbBudgetCapture.json`: the words picked by `usage` / `learn_rank` moved with the corpus counts (queues, knowledge list).
- `crosswords.integration.test.js` and `daily.integration.test.js`: the regenerated files above.

Flaky "database is locked" (examples, sync suites, once each in a full run): `nodeDatabase.js` attached the dictionary
read-write, so every `BEGIN IMMEDIATE` in a parallel test file took a write lock on the shared `dict.db`, and SQLite
does not use the busy timeout for a lock it could deadlock on. It is attached read-only now (a `file:` URI, `mode=ro`).
The review stream's 60 s timeout in `tatoeba.integration.test.js` is plain load, not a flake.

### 8.6 T4b as built

The learner's decision (20 November 2026): stored lines over 100 characters are too long; a word the cut leaves with
no sentence gets one line written by an AI, marked as such.
- **The cut** (`storeSentences`, `scripts/etl/sentences.js`): a line over `MAX_STORED_LENGTH` (100, in
  `sentenceScore.js`) characters is not stored. Characters are code points (`Array.from(text).length`, as the store
  already measured lines; SQLite's `length()` agrees). A cut line takes no part in the near-duplicate choice, so a
  shorter twin stays. `maxLength: Infinity` gives the old store (the legacy comparison in `tatoebaStore.test.js`). 140
  scored lines are over 100; 91 of them were stored: 72,072 → 71,981 real sentences, 89,078 → 88,899 links, 26,297 →
  26,266 words with a sentence (31 lost their only one). 92 lines left and one came in (5147257, a Nietzsche quote, 35
  characters, in a per-word place a cut line held); nothing else changed quality or flags.
- **AI lines** (`scripts/etl/aiSentences.js`, `scripts/etl/data/aiSentences.json`, committed): `{ wordId, word,
  japanese, english, surface?, by: "ai:claude-opus-5-5", written: "2026-11-20" }`, written by hand, nothing generated at
  build time. `db:build` stores an entry only while its word has no real sentence (skipped and counted otherwise, so
  they fall away as Tatoeba grows), with `flags` 256 (`FLAGS.ai`), `quality` 0 and one `sentence_words` row: the word,
  with `surface` (default the word's spelling), which must be in the line. Id: **1,000,000,000 + word id**
  (`AI_SENTENCE_ID_BASE`): Tatoeba ids are under 14 million, word ids under 300 million, so no collision and still
  32-bit. 29 lines for the 31 words, each under 30 characters, each checked through the phone's breakdown
  (`aiSentences.test.js` fails if a line stops linking its word). Two words have none: 序 (ついで; the breakdown reads
  ついで as 注ぐ's て-form whatever the context) and 僕 read やつこらま (archaic "servant"; any line reads 僕 as ぼく).
- **No schema bump**: `flags` already exists and dict.db ships with the code that reads it (prepare.ts bumps only for
  tables and columns); the dictionary schema stays 9.
- **Where they show**: only as their word's example: the word page (`WordPage`), Onigi Reader's word pane
  (`WordPane`) and the card back (phone `FlashcardContent`, reader `CardFaces`), all through `getSentencesForWord` /
  `getWordExamples`. An amber ✦ before the English, as for an AI translation of a saved line (`colors.amberText`;
  the reader's `.ai-mark`), labelled "AI-written example" (`AI_EXAMPLE_LABEL`, `isAiExample`, `FLAG_AI` in
  `utils/exampleRanking.ts`).
- **Where they don't**: the cloze / reading / listening drills (`drills.ts`, `notAiSql`), the grammar examples, probes
  and lesson-page lines (`candidateArm` in `grammar.ts`), the daily games, so the crosswords' clues and the Narabekae
  pools (`UNFIT_FLAGS` in `dailyPools.ts` gains 256), and the parser evals' samples (`card-parse`, `grammar-flips`,
  `questions`, `ai-prompt`). `usage` and `word_bigrams` are counted from the Tanaka index alone (`countCorpus`), and
  `breakdown:eval` reads the index file, so neither can see them. "Try one of these" is a fixed list of short Tatoeba
  lines.
- `breakdown:eval` is identical (91.8 / 82.7 / 55 / 97.4).
- Stored: 72,010 sentences (71,981 + 29 AI), dictionary 42.3 MB.
- Tests: `tatoebaStore.test.js` (the cut, code points; the legacy comparison runs with `maxLength: Infinity`),
  `aiSentences.test.js` (the store's rule, the file, the breakdown), `sentences.integration.test.js` (no line over 100,
  an AI line linked to its word alone, Tatoeba's-text check skips flag 256).
- Generated files made again: `npm run daily:crosswords` (the stamps); `npm run daily:narabekae -- --analysis 2.1.2`:
  N5-N3 differ only in the stamp, N2 and N1 (1,500 each) pick other free lines, because the one new line moves the
  rotation over the ids. No AI line in any of them. Pins of T5 (examples, queries, dbBudget capture, "Try one of these")
  held unchanged.

### 8.7 T6 as built

Attribution and docs (20 November 2026), everything in section 7, including the reader's Data page (`reader/src/study/DataView.tsx`, the
same line as Settings → About; done 20 November 2026, with Onigi Reader 0.12.0).
- **Where the credit appears**: `THIRD_PARTY_NOTICES.md` (a Tatoeba row with the licence URI and the author's page
  pattern; the Tanaka row now says index only), Settings → About (the line "Example sentences from Tatoeba
  (tatoeba.org), CC BY 2.0 FR; word counts from the Tanaka Corpus", and the source rows "Tanaka corpus (index)" and
  "Tatoeba sentences"), the word page's line ("Sentences from Tatoeba (CC BY 2.0 FR)"). Per-sentence authors: the id
  option (7, recommended); no authors table.
- **`source_tatoeba`**: `db:build` now writes `meta.source_tatoeba` (the sentences export's date). The shipped
  `dict.db` has no such value until the next rebuild, so the row shows empty until then.
- **Docs**: `example-sentences.md` 3.6, 4.1, 6, 7; `breakdown.md` 3 (the index stays Tanaka's); docs/rules.md 4;
  `docs/README.md`.
- **Version**: 2.16.0 in `app.json`, `package.json` and `package-lock.json`.
