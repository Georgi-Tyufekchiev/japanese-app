# Example sentences: a quality score and one selection rule (planned)

Designed 19 November 2026 from the example-sentence review (its fixes 3 and 4; fix 1, the sentence ids, and fix 2, the
grammar false positives, are separate steps). Not built yet: status is in `docs/work-plan.md`. When it is built this
doc becomes the feature's "as built" text and the step list (6) goes.

## 1. Why, and what the learner decided

- **Today the shortest sentence wins.** The ETL keeps 4 sentences per word, checked ones first, then the shortest
  (`MAX_SENTENCES_PER_WORD`, `scripts/etl/sentences.js`); the word page shows them shortest first; grammar, reference
  and lesson pages break down the 60 shortest that contain the pattern's text (`corpusExamples`,
  `services/db/grammar.ts`). In Tanaka the shortest lines are mostly proverbs with an English *equivalent*
  (花より団子 → "A loaf of bread is better than the songs of birds"), fragments (お昼にね, 貸し間あり) and blunt
  commands or insults (卑屈な奴, 助けてくれ). About one shown sentence in four is weak.
- **Only the flashcard back knows the learner.** `getCardExample` (`services/db/cardExample.ts`) picks the sentence
  with the fewest words the learner can't read yet. Nothing else does.

The learner's decisions (19 November 2026):

1. A **quality + level score** for every sentence, computed in the ETL. Selection takes a **length band** (about 8–30
   characters), best first, with near-duplicates removed, instead of the shortest first.
2. Harsh or rude lines and proverbs are **ranked lower, not removed**. Only **violence and sex** are filtered out.
3. **One learner-aware rule everywhere**: the learner's saved lines first, then the sentences with the fewest unknown
   words (the card back's rule, lifted into a shared helper); furigana on the word page; more sentences kept per
   N5–N4 word.
4. Later, as its own step: the current Tatoeba export (CC BY 2.0 FR) as the source. The score and the selection must
   carry over unchanged (3.6).

## 2. The labelled sample

`scripts/etl/__tests__/fixtures/example-sentences-labelled.tsv`: 535 sentences of `examples.utf`, labelled by hand.
Each row has a label, a reason (for `weak`), where it came from, the Japanese and the English. Rows are keyed by the
Japanese text, because sentence ids change with the id fix.

| Drawn from | Rows | Why |
|---|---|---|
| What the app shows today: word page Examples (14 common words, 53), grammar pattern pages (38 N5/N4 patterns × 5, 184), question-word probes (22), cloze (16) | 275 | the sentences the learner actually sees |
| Random lines, any length | 60 | the corpus as a whole |
| 8–30 characters / 10 or fewer | 25 / 25 | the band the selection uses, and the short lines where proverbs and fragments live |
| Lines with violence, sex or insult cue words (Japanese or English) | 90 | enough positives to measure the filter, and its false friends (殺虫剤, "killing time", "the naked eye", 奴隷) |
| `check`: random lines up to 30 characters, labelled after the rules were tuned | 60 | a held-out check of the tuning |

| Label | Rows | Meaning |
|---|---|---|
| `good` | 362 | natural, translated, fit to show an N5–N4 learner |
| `weak` | 84 | shown only if nothing better: `hard` (words far above N4, 44), `stilted` (18), `long` (10), `two` (two sentences, 8), `dialogue` (2), `names` (2) |
| `harsh` | 19 | insults and blunt commands (陰険な奴, 早く起きろ, 出してくれ) |
| `proverb` | 21 | proverbs and slogans, mostly with an English equivalent |
| `fragment` | 11 | no sentence: お昼にね, ご参考までに, 長寿と繁栄を |
| `bad-english` | 14 | the English is not what the Japanese says (静かにしてくれ → "We are not here for fun and games.") |
| `violence` | 13 | killing, murder, suicide, assassination, threats, execution |
| `sex` | 11 | sexual content (not "sex discrimination" as a topic, not "naked" for a baby) |

What the labels can't measure: a word used in another sense (買う "appreciate", 食べていく "make a living") is a matter
of the word, not the sentence (the review's JMdict_e_examp idea), and a sentence that is not the pattern it is shown
for is fix 2.

## 3. The score

Computed once per corpus line in the ETL, from the A line (Japanese, English), its B line (the linked JMdict words) and
`dict.db`'s own data. It is pure: no learner data, no randomness.

### 3.1 Signals

Each signal subtracts points from a base of 70 (a checked `~` line adds 5). The last column is from the spike, on the
475 tuning rows: how many lines the signal fires on that are `good` / not `good`.

| Signal | Rule | Points | Fires on good / other |
|---|---|---|---|
| Hard words | each linked word outside the 5,000 most used in the corpus (`usage` rank), or a B-line word the dictionary doesn't have, or a kanji with no `kanji` row; at most 3 | −8 each | one or more: 72 / 69 (of the `weak:hard` lines, 31 of 36) |
| Fragment | after stripping 。！？ and final particles (よ ね な わ ぞ ぜ さ の か かな かしら よね), the line ends on に で を へ より まで と が は から after a noun, or on までに; not ように ために のに ないと けど ので; questions never | −30 | 0 / 8 |
| No predicate | ends on a kanji, katakana or digit, no B-line word is a verb, adjective, copula or auxiliary, and no よ / ね / さ was stripped; not a question | −25 | 0 / 13 |
| JMdict proverb | the line (punctuation and width folded) contains a spelling of a JMdict entry marked `&proverb;` (2,543 spellings of 4+ characters) | −35 | 0 / 5 |
| English saying | the English has "is better than", "as the saying goes", "many a", "he who", "is thicker than", "one man's" and a few more | −15 | 0 / 7 |
| Classical ending | ends on かな けり なり べし ざる ぬ 得る 得ない あり たり | −10 | 0 / 2 |
| English too long | English over 6 × the Japanese length on a line of 12 characters or fewer | −15 | 0 / 4 |
| No gloss in the English | 2+ linked content words and none has a gloss word in the English (crude stems, 4-letter prefix match) | −15 up to 12 characters, else −5 | 13 / 19 |
| Insult | 奴 (not 奴隷), 馬鹿 / ばか (not ばかげ, ばかり), バカ, 阿呆, アホ, てめえ, 貴様, クソ, 畜生, 黙れ, 間抜け, 野郎, 陰険, 卑屈, うせろ, くたばれ | −25 | 0 / 7 |
| Mild register | 馬鹿げ, ばかげ, お前 / おまえ, ざます, a final おくれ | −8 | 1 / 5 |
| Plain command | ends on ろ, くれ, or an e-row kana after a verb (行け, やれ, 呼べ); not これ それ あれ どれ だけ っけ まえ; questions never | −15 | 0 / 16 |
| Two sentences | a 。！？ inside the line | −15 | 0 / 12 |
| Dialogue | 「 or 『 | −15 | 0 / 3 |
| Latin letters or ・・・ | in the Japanese | −15 | 0 / 2 |
| English too short | English under 0.9 × the Japanese length | −10 | — |
| Name | a katakana run that no linked word covers (Tanaka's Tom, Meg, Jones) | −5 | 5 / 8 |
| Long | over 30 characters: −10, plus 1 a character beyond, up to −25; 25–30: −3 | | 0 / 15 |

Tried and dropped, because they fired on as many good lines as bad: a weak gloss match (under a third of the words),
a predicate missing on a line that ends in kana, and the kanji's JLPT level (`kanji.jlpt` puts 誰 nowhere and 傘 at
N1). A very short line is not penalised in the score: the band (5.1) handles length.

### 3.2 The hard filter: violence and sex

A line that matches is not stored in `sentences` (its words still count for `usage` and `word_bigrams`, 4.2).
False friends are removed first.

- **Violence.** Japanese 殺 (not 殺到, 殺菌, 殺虫, 忙殺, 息を殺, 相殺, 黙殺, 悩殺), 処刑, 拷問, 強姦, 撃たれ, 射殺, 銃撃,
  襲撃, 虐待, 暴行, 刺し殺, 首を絞め, 首吊り. English kill… murder… assassinat… suicide, stab(bed), shot him / her /
  dead…, tortur…, executed / execution, strangl…, massacre, slaughter, behead, corpse, rape (not "killing time",
  "dressed to kill", "kill two birds", painkillers, pesticide). Death on its own is not violence (亡くなった母,
  のどがかわいて死にそうです).
- **Sex.** Japanese セックス, エッチ, エロ, 売春, 娼婦, 性交, セクシ, ヌード, 童貞, 処女, 中出し, 初体験, 愛をかわ,
  ノーパン, ポルノ, 乳房, and 性的 when it starts a word (not 女性的, 理性的, 個性的). English sex, sexual…, sexy, make
  love, erotic, porn…, prostitut…, whore, virgin…, nude, intercourse, ejaculat…, condom, lust (not "the naked eye").

On the whole corpus the filter drops 572 of 147,836 lines (488 violence, 84 sex).

### 3.3 How they combine, and how well it separates

`quality = clamp(70 + 5·checked − signal points − 8·min(3, hard words), 0, 100)`: one number, the level part
included, so a query can order by it. On the whole corpus 114,890 lines score 60 or more, and 113,747 of them are in
the 8–30 band.

60 is only where the measure below is taken: the selection orders by `quality` and never drops a line for it
(decision 2).

On the labels (spike scripts, not committed; the measure is to be rebuilt as the fixture test, step E1):

| Measure | Result |
|---|---|
| Filter (violence + sex), 475 tuning rows | precision 0.88 (23/26), recall 0.96 (23/24). Missed: a lunge for a knife. Caught wrongly: 病は気から ("Care killed a cat", a proverb anyway), a death in an accident, "sex discrimination" (both long lines) |
| Good vs the rest, tuning rows (451 after the filter, 70% good) | ranking AUC 0.84; at a cut of 60, precision 0.86 and recall 0.92 |
| Defects only (good + `weak:hard` vs harsh, proverb, fragment, bad English, other weak) | AUC 0.85; at 60, precision 0.89, recall 0.96 |
| Held-out `check` rows (60, 75% good, labelled after tuning) | AUC 0.78; at 60, precision 0.86, recall 0.93 |
| Pushed under 60, by label | proverb 17/20, harsh 17/19, fragment 9/11, two sentences 6/7, long 9/10, hard 20/36, bad English 5/13, stilted 3/14; good 24/317 |

Bad English is the weak spot: "There comes our teacher." for 先生が来る has the right words in it. Tatoeba's reviews
(3.6) are the better signal for that.

For the word page, compared with today's rule (checked, then shortest), over the 5,336 N5–N4 words of 4.1 and their
first 4 sentences: lines scoring under 60 go from 28.9% to 9.5% (from 23.5% to 1.5% for words with 8 or more
candidates; the rest is words with no better line), lines with an insult, command, proverb or fragment flag from 2.6%
to 0.4%, and lines under 8 characters from 1.3% to 0.1%.

### 3.4 Where it is stored

- `sentences.quality INTEGER NOT NULL` (0–100) and `sentences.flags INTEGER NOT NULL` (a bit per reason, so a page
  can tag a proverb later and tests can check why): 1 proverb (JMdict, English saying, classical ending), 2 insult,
  4 plain command, 8 fragment or no predicate, 16 two sentences or dialogue, 32 doubtful English (no gloss, length
  ratio), 64 name, 128 Latin letters or ・・・. No index: every query that uses them already scans `sentences`.
- The dictionary schema goes up by one (`DICTIONARY_SCHEMA_VERSION` in `scripts/etl/database.js` and
  `SUPPORTED_DICTIONARY_SCHEMA` in `services/db/prepare.ts`, 8 → 9 unless the id fix took 9 first).
- The code: `scripts/etl/sentenceScore.js`, pure, with the word lists, `scoreSentence` and `nearDuplicateKey`;
  `parseTanakaCorpus` calls it. JMdict's proverb spellings come from the JMdict pass (`scripts/etl/jmdict.js`): every
  entry with a sense marked `&proverb;`, not only the words the dictionary keeps (it keeps 9 of them).
- The breakdown never reads `quality` or `flags`.

### 3.5 Near-duplicates

`nearDuplicateKey`: NFKC, punctuation and spaces removed, final よね かな よ ね の わ な ぞ さ removed. Of two lines with
the same key the ETL keeps the higher score (then the shorter). Such pairs are rare in Tanaka (58 lines dropped), but
the same key also drops repeats at query time (5.1), where a saved line and a corpus line can meet: 誰かいる？ and
誰かいるの？ have one key.

### 3.6 Carrying over to Tatoeba

`scoreSentence` takes `{ japanese, english, words: [{ usageRank, pos, glosses }], unknownWords, checked, extra }`,
nothing specific to B lines. For a Tatoeba sentence without B lines the words come from the app's breakdown at ETL time
(the source switch's own work). Tatoeba adds signals through `extra`, with the same scale:

- tag `proverb` → the proverb points (−35), and the proverb flag;
- owner native in Japanese (skill 5) → +5, as a checked line;
- reviews: −1 → −20, +1 → +5; tags such as "@needs native check" → −10;
- the violence and sex lists stay; Tatoeba's own tags can add to them.

The fixture stays the check: its Japanese texts are Tatoeba's, so a later source keeps the labels.

## 4. Sentences kept per word

### 4.1 The new numbers

- **12 per word for N5–N4 words, 4 for the others.** An N5–N4 word here is a common word with `words.jlpt` 4–5, or one
  of the 3,000 most used content words in the corpus (kana words like いる have no `words.jlpt`, which comes from the
  kanji).
- **Per word**: candidates in the 8–30 band first, then by `quality`, then closest to 16 characters, then by id; a
  line outside the band only when the band has too few.
- **Size**, measured with the spike's word links (about 108 bytes a sentence and 24 a link in `dict.db` today):

  | Kept per word (N5–N4 / others) | Sentences | Links | `sentences` + `sentence_words` |
  |---|---|---|---|
  | today: 4 / 4, checked then shortest | 51,226 | 66,387 | 7.1 MB |
  | 8 / 4 | 60,960 | 81,185 | 8.5 MB |
  | **12 / 4 (recommended)** | **68,268** | **94,797** | **9.6 MB (+2.5 MB)** |
  | 16 / 4 | 74,935 | 107,845 | 10.7 MB |

  With 12, 3,552 of the 5,336 N5–N4 words get 8 or more sentences (today none has more than 4).
- 808 of the 5,336 words have no corpus sentence at all; no cap can fix that (mostly numbers and compounds, 十九,
  中前). The Tatoeba switch is what adds sentences.
- **Optional, the learner's choice (7)**: also keep every line in the band scoring 60 or more, linked or not, as the
  grammar and reference pool: 131,420 sentences, 16.5 MB (+6.9 MB over the 12 / 4 plan) in `dict.db` and in the IPA. A pattern search (`LIKE`
  over the table) then scans 2.5 times today's rows: 7 ms at 51,000 rows on the PC, about 11 ms at 154,000; several
  times that on a phone, for each pattern on a lesson page.

### 4.2 What must not change

- `usage` and `word_bigrams` are counted in the same pass over **every** line, before any choice of what to store,
  and the bigrams skip the held-out every-50th line exactly as now (`EVAL_EVERY`). Filtering, scoring and the cap only
  decide what goes into `sentences` / `sentence_words`.
- So `npm run breakdown:eval` (it reads `examples.utf.gz`, not `sentences`) must give **exactly** the same numbers
  before and after; any difference is a bug.
- The parser evals that sample the stored table by id (`card-parse`, `grammar-flips`, `questions`, `ai-prompt`) see a
  different sample after the rebuild. Run them on the old `dict.db` and the new one in the same step, and record the
  new numbers as the baseline (the difference is the sample, not the parser).
- Held-out lines may still be stored and shown: the eval reads its own copy, and the score learns nothing.

## 5. One selection rule

### 5.1 The rule

For every place that shows example sentences for a word, a pattern or a probe:

1. **The learner's saved lines first**, newest first (as today; the pages keep them in their own row where they
   already have one).
2. **Corpus candidates from SQL**: in the 8–30 band, by `quality` descending, then closest to 16 characters, then id;
   the same `LIMIT` as now (60 for patterns). A second query outside the band only when the first gives fewer
   matches than the page shows. Patterns are still checked by the breakdown (`findPattern` / `findProbe`).
3. **Ranked for the learner**: fewest unknown words (a word is unknown when its knowledge is `new` and it is written
   with a kanji the learner hasn't started: the card back's rule), then fewest unstarted kanji, then `quality`, then
   closest to 16 characters, then id.
4. **Near-duplicates dropped** (`nearDuplicateKey`), then the first `limit`.

### 5.2 Where it lives

Shared code, so Onigi Reader uses the same rule; neither file imports React, React Native or Expo.

- `utils/exampleRanking.ts`, pure: `unknownWords(pieces, view, exceptWordId)`, `rankExamples(candidates, view,
  options)` and `nearDuplicateKey` (the same rule as the ETL's; a test checks the two agree on the fixture).
  `view` is `{ knowledge: Map<number, WordKnowledge>, startedKanji: Set<number> }`.
- `services/db/examples.ts`: `getLearnerView(wordIds)` (one `getWordKnowledge` query, `knowledgeSql`, and
  `SELECT kanji_id FROM writing_progress`), and `getWordExamples(wordId, limit)`: the word's sentences
  (`sentence_words`, up to 12), broken down in one `breakDownTexts` batch, ranked, with the word's pieces to
  highlight.
- `getCardExample` becomes the saved line, else `getWordExamples(wordId, 1)`; `corpusExamples` calls `rankExamples`
  on the pattern matches.

### 5.3 Cost on the phone

One breakdown batch per page (`breakDownTexts` already batches its queries): up to 12 short sentences for a word,
60 for a pattern (as today), plus one knowledge query over the distinct word ids and one `writing_progress` read. The
word page loads its examples after the rest of the page, as it loads its saved lines now. To check by hand on the
installed app: the word page of a common word (12 candidates) opens without a visible wait.

### 5.4 Stable or rotating

Recommended:

- **Reading pages stable** (word page, grammar, reference, lesson Lines): the same learner state gives the same
  sentences, so "the" example can be learnt. The order still changes as the learner learns words, which is the point.
- **The card back**: stable while the word is not known; once it is known (`knowledgeSql`), the day picks one of the
  best 3 (`dayIndex` over a key with the word id), so a known word is seen in more than one sentence.
- **Cloze**: random among the best 10 (it is random among 10 today).

### 5.5 Call sites that switch

| Place | File | Today | After |
|---|---|---|---|
| Word page Examples (phone) | `components/WordPage.tsx` (`ExampleRow`) | `getSentencesForWord`, shortest first, plain text | `getWordExamples(id, 5)`, ranked, with furigana (`SentencePieces`, the word highlighted); the rest behind a "More examples" row |
| Word pane (Onigi Reader) | `reader/src/study/words/WordPane.tsx` | same | same as the phone |
| Word card back | `components/FlashcardContent.tsx`, `reader/src/study/review/cardDetails.ts` | `getCardExample` | unchanged call; the helper inside (and 5.4) |
| Grammar pattern page | `app/(tabs)/words/grammar/[id].tsx`, `reader/src/study/grammar/GrammarView.tsx` | `getPatternExamples`, shortest 60 | unchanged calls; `corpusExamples` uses 5.1 |
| Grammar sheet, reference pages | `components/referenceLoaders.ts`, `reader/src/study/grammar/ReferencePane.tsx` | `getPatternExamples` / `getProbeExamples` | unchanged calls |
| Lesson page Lines | `services/db/lesson.ts` | saved lines + `getPatternExamples(p, 2)` | unchanged calls |
| Cloze drill | `services/db/drills.ts` (`getClozeDrill`) | `ORDER BY random() LIMIT 10`, then kanji rules | the band and `quality` in SQL, then the learner rule, random among the best (5.4); a saved line of the word first when its surface is in it |
| `getSentencesForWord` | `services/db/queries.ts` | `ORDER BY length` | `ORDER BY quality DESC`, limit 12 (callers that rank get them all) |

Not switched:

- **The listening and reading drills** show words, not sentences: nothing to change.
- **The daily games** (`services/db/dailyPools.ts`: crossword clues, Narabekae) must give the same puzzle to everyone
  (`daily-games.md 2`), so they never use learner data. They take `quality` and `flags` only: order by `quality`
  inside their length windows and skip lines flagged insult, plain command, proverb or fragment (the puzzles change
  with the rebuild, as with any dictionary rebuild).

## 6. Steps

One commit per step, each only its own files. Fix 1 (the sentence ids) comes first: it rebuilds the same tables.

### 6.1 E1. The score in the ETL (Sonnet · high)

- `scripts/etl/sentenceScore.js` (3.1–3.5), called by `parseTanakaCorpus`; the proverb spellings from
  `scripts/etl/jmdict.js`; filter, near-duplicates, the per-word numbers (4.1); `quality` and `flags` in
  `scripts/etl/database.js`; the schema bump in both places (3.4).
- `scripts/etl/__tests__/sentenceScore.test.js`: reads the fixture and `.etl-cache/examples.utf.gz` (skipped when the
  cache is missing, as the ETL integration tests are), scores each row, and asserts: filter recall ≥ 0.9 and precision
  ≥ 0.85; good vs the rest at 60 precision ≥ 0.83 and recall ≥ 0.88 on all rows, and ≥ 0.80 / 0.85 on the `check`
  rows. Print the numbers, so a tuning step can compare them.
- `npm run db:build`. Checks: `npm run breakdown:eval` identical before and after (4.2); the parser evals' new
  baselines (4.2); every `sentence_words.surface` in its sentence (fix 1's test); the build's log of sentences, links
  and size; `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`.

### 6.2 E2. The shared rule (Sonnet · high)

- `utils/exampleRanking.ts`, `services/db/examples.ts` (5.2); `getCardExample` on top of them; `corpusExamples` with
  the band and the rule; `getSentencesForWord` by `quality`.
- Tests: `utils/__tests__/exampleRanking.test.ts` (unknowns, ties, near-duplicates, rotation); an integration test
  over the built `dict.db` that pins a few word and pattern examples for a fixed learner state; `nearDuplicateKey`
  equal to the ETL's on the fixture.
- Checks: `grammar.integration.test.js` (every pattern still found in the corpus; the なのに starter still has no
  corpus line, or the test's expectation is updated with a note), `sentenceCard.integration.test.js`,
  `queries.integration.test.js` (it covers `getCardExample`), `npm test`, typecheck, lint; `npm run reader:test`,
  `reader:typecheck`, `reader:lint`.

### 6.3 E3. The word page, the cloze drill and the daily pools (Sonnet · medium)

- `components/WordPage.tsx` and `reader/src/study/words/WordPane.tsx` with furigana and highlight; `getClozeDrill`;
  `dailyPools.ts` ordering and flags (5.5).
- Checks: `queries.integration.test.js` (the cloze drill), `daily.integration.test.js`,
  `crosswords.integration.test.js`, `npm test`, typecheck, lint, the reader checks and its build.
  By hand (section 4 of `docs/work-plan.md`, `docs/testing-checklist.md`): a word page with 12 candidates on the
  installed app, the cloze drill on Easy, a lesson page.

### 6.4 E4. Docs (Haiku · low)

This doc becomes the as-built text; `docs/work-plan.md` marks it built; CLAUDE.md item 4 names `quality` / `flags`.

## 7. Open for the learner

- **The grammar pool** (4.1): keep every good line in the band (+6.9 MB more, slower pattern searches on the phone),
  or only the lines kept for words (+2.5 MB over today)? Recommended: only the word lines now, the bigger pool with
  the Tatoeba switch, when the size is decided once.
- **Card-back rotation** for known words (5.4): yes, or always the same best sentence?
- **"More examples"** on the word page: 5 shown and the rest behind a row, or all 12 shown?
- **A proverb tag**: proverbs are ranked lower now; a later step could show the few that remain with a "proverb" tag
  (the flag is stored for that).
- **Blunt commands** (〜てくれ, 〜ろ) are scored as harsh, as in the review. If the learner hears them often in videos
  and wants them shown, the plain-command points can drop to −5.
