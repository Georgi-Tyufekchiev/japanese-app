# Example sentences: a quality score and one selection rule

Built 18–19 November 2026 (E1 the score in the ETL, E2 the shared choice, E3 the screens). Status and the open items
are in `docs/work-plan.md` (item 3a) and section 7 here.

## 1. Why, and what the learner decided

- **The shortest sentence used to win.** The ETL kept 4 sentences per word, checked ones first, then the shortest. In
  Tanaka the shortest lines are mostly proverbs with an English equivalent (花より団子 → "A loaf of bread is better
  than the songs of birds"), fragments (お昼にね, 貸し間あり) and blunt commands or insults (卑屈な奴, 助けてくれ).
- **Only the flashcard back knew the learner**: it picked the sentence with the fewest words the learner couldn't read.

The learner's decisions (19 November 2026):

1. A **quality + level score** for every sentence, computed in the ETL. Selection takes a **length band** (8–30
   characters), best first, with near-duplicates removed.
2. Harsh or rude lines and proverbs are **ranked lower, not removed**. Only **violence and sex** are filtered out.
3. **One learner-aware rule everywhere**: saved lines first, then the sentences with the fewest unknown words (section
   5); furigana on the word page; more sentences kept per N5–N4 word.
4. Built as its own step (docs/tatoeba.md, T1-T6): the current Tatoeba export (CC BY 2.0 FR) is the source of the stored lines. The score and the selection carry
   over unchanged (3.6).

## 2. The labelled sample

`scripts/etl/__tests__/fixtures/example-sentences-labelled.tsv`: 535 sentences of `examples.utf`, labelled by hand (label,
reason for `weak`, source, Japanese, English). Rows are keyed by the Japanese text. It is the test fixture for the score
(`scripts/etl/__tests__/sentenceScore.test.js`) and for the ETL's near-duplicate key (`utils/__tests__/exampleRanking.etl.test.js`).

Drawn from: what the app showed before (word page examples, grammar pattern pages, question-word probes, cloze; 275),
random lines (60), the 8–30 and up-to-10-character bands (25 / 25), lines with violence, sex or insult cue words, false
friends included (90), and a held-out `check` set labelled after the tuning (60).

Labels: `good` 362 (natural, translated, fit for an N5–N4 learner); `weak` 84 (`hard` 44, `stilted` 18, `long` 10, `two`
8, `dialogue` 2, `names` 2); `harsh` 19; `proverb` 21; `fragment` 11; `bad-english` 14; `violence` 13; `sex` 11.

What the labels can't measure: a word used in another sense (買う "appreciate") is a matter of the word, not the sentence.

## 3. The score

Computed once per corpus line in the ETL, from the A line (Japanese, English), its B line (the linked JMdict words) and
`dict.db`'s own data. Pure: no learner data, no randomness. Code: `scripts/etl/sentenceScore.js` (`scoreSentence`,
`nearDuplicateKey`, the word lists); `parseTanakaCorpus` calls it.

### 3.1 Signals

Each signal subtracts points from a base of 70 (a checked `~` line adds 5).

| Signal | Rule | Points |
|---|---|---|
| Hard words | each linked word outside the 5,000 most used in the corpus, or unknown to the dictionary; at most 3 | −8 each |
| Fragment | after stripping final particles, the line ends on a case particle after a noun or on までに; questions never | −30 |
| No predicate | ends on a kanji, katakana or digit, no verb, adjective, copula or auxiliary in the B line; not a question | −25 |
| JMdict proverb | contains a spelling of a JMdict entry marked `&proverb;` (every such entry, `scripts/etl/jmdict.js`) | −35 |
| English saying | "is better than", "as the saying goes", "many a", "he who" and a few more | −15 |
| Classical ending | ends on かな けり なり べし ざる ぬ 得る 得ない あり たり | −10 |
| English too long | English over 6 × the Japanese length on a line of 12 characters or fewer | −15 |
| No gloss in the English | 2+ linked content words, none with a gloss word in the English | −15 (≤12 characters) or −5 |
| Insult | 奴 (not 奴隷), 馬鹿, バカ, 阿呆, アホ, てめえ, 貴様, クソ, 黙れ, 間抜け, 野郎, 陰険, 卑屈, くたばれ and a few more | −25 |
| Mild register | 馬鹿げ, お前, ざます, a final おくれ | −8 |
| Plain command | ends on ろ, くれ, or an e-row kana after a verb (行け, やれ); not これ それ あれ; not a question | −5 |
| Two sentences | a 。！？ inside the line | −15 |
| Dialogue | 「 or 『 | −15 |
| Latin letters or ・・・ | in the Japanese | −15 |
| English too short | English under 0.9 × the Japanese length | −10 |
| Name | a katakana run no linked word covers | −5 |
| Long | over 30 characters: −10, plus 1 a character beyond, up to −25; 25–30: −3 | |

Tried and dropped (they fired on as many good lines as bad): a weak gloss match, a predicate missing on a line ending in
kana, and the kanji's JLPT level. A very short line is not penalised in the score: the band handles length.

### 3.2 The hard filter: violence and sex

A line that matches is not stored in `sentences` (its words still count for `usage` and `word_bigrams`, 4.2). False
friends are removed first: 殺虫, 殺到, 殺菌, 相殺, 黙殺 (Japanese); "killing time", "dressed to kill", painkillers,
"the naked eye" (English). Death on its own is not violence. Sex words are matched as words (性的 only at the start of a
word, not 女性的). The filter drops 572 of 147,836 corpus lines (488 violence, 84 sex).

### 3.3 Combining, and how well it separates

`quality = clamp(70 + 5·checked − signal points − 8·min(3, hard words), 0, 100)`: one number, level included, so a query
can order by it. 114,890 corpus lines score 60 or more, and 113,747 of them are in the 8–30 band. The selection orders by
`quality` and never drops a line for it (decision 2).

On the labels, at the time of the spike (the measure is now the fixture test):

| Measure | Result |
|---|---|
| Filter, tuning rows | precision 0.88, recall 0.96 |
| Good vs the rest, tuning rows | ranking AUC 0.84; at 60, precision 0.86, recall 0.92 |
| Held-out `check` rows | AUC 0.78; at 60, precision 0.86, recall 0.93 |

Bad English is the weak spot ("There comes our teacher." for 先生が来る); Tatoeba's reviews (3.6) are the better signal.

On the word page, against the old rule (checked, then shortest), over the 5,336 N5–N4 words and their first 4 sentences:
lines scoring under 60 fall from 28.9% to 9.5%, lines with an insult, command, proverb or fragment flag from 2.6% to 0.4%,
and lines under 8 characters from 1.3% to 0.1%.

### 3.4 Where it is stored

- `sentences.quality INTEGER NOT NULL` (0–100) and `sentences.flags INTEGER NOT NULL`, a bit per reason: 1 proverb, 2
  insult, 4 plain command, 8 fragment or no predicate, 16 two sentences or dialogue, 32 doubtful English, 64 name, 128
  Latin letters or ・・・. No index: the queries that use them already scan `sentences`.
- Dictionary schema 9 (`DICTIONARY_SCHEMA_VERSION` in `scripts/etl/database.js`, `SUPPORTED_DICTIONARY_SCHEMA` in
  `services/db/prepare.ts`). Shared with the word score (`docs/example-words.md`).
- The breakdown never reads `quality` or `flags`.

### 3.5 Near-duplicates

`nearDuplicateKey`: NFKC, punctuation and spaces removed, final よね かな よ ね の わ な ぞ さ removed. Of two lines with the
same key the ETL keeps the higher score (then the shorter). The same key drops repeats at query time (5.1): 誰かいる？ and
誰かいるの？ have one key.

### 3.6 Carrying over to Tatoeba (built, docs/tatoeba.md)

`scoreSentence` takes `{ japanese, english, words, unknownWords, checked, extra }`, nothing specific to B lines. For a
Tatoeba sentence without B lines the words come from the breakdown at ETL time. Tatoeba adds signals through `extra`:
tag `proverb` (−35, the flag); owner native in Japanese (+5, as checked); reviews −1 → −20, +1 → +5; tags such as
"@needs native check" −10. The violence and sex lists stay. The fixture stays the check: its Japanese texts are
Tatoeba's, so a later source keeps the labels. As built: the store takes Tatoeba's current text and English; the
Tanaka index stays the answer key and the source of `usage` and `word_bigrams` (docs/tatoeba.md 4, 8.3). Lines over
100 characters are not stored, and a word left with none gets an AI-written line (flag 256, 8.6).

## 4. Sentences kept per word

### 4.1 The numbers

- **12 per word for N5–N4 words, 4 for the others.** An N5–N4 word is a common word with `words.jlpt` 4–5, or one of the
  3,000 most used content words in the corpus (kana words like いる have no `words.jlpt`).
- **Per word**: candidates in the 8–30 band first, then by `quality`, then closest to 16 characters, then id; a line
  outside the band only when the band has too few.
- **Size** (the Tanaka-only store of E1-E3): `sentences` + `sentence_words` 9.6 MB (+2.5 MB over the old 4 per word): 68,268
  sentences, 94,797 links. With Tatoeba (docs/tatoeba.md 8.3, 8.6): 72,010 sentences (29 of them AI lines), dictionary 42.3 MB.
  3,552 of the 5,336 N5–N4 words get 8 or more sentences. 808 words have no corpus sentence at all (numbers and
  compounds); only the Tatoeba switch added lines for those (docs/tatoeba.md 3.1).
- **Not built, the learner's choice (7)**: a grammar and reference pool of every good line in the band (131,420
  sentences, +6.9 MB, slower pattern searches on the phone).

### 4.2 What must not change

- `usage` and `word_bigrams` are counted in one pass over **every** line, before any choice of what to store, and the
  bigrams skip the held-out every-50th line (`EVAL_EVERY`). Filtering, scoring and the cap only decide what goes into
  `sentences` / `sentence_words`.
- So `npm run breakdown:eval` (it reads `examples.utf.gz`, not `sentences`) gives exactly the same numbers as before.
- The parser evals that sample stored sentences by id (`card-parse`, `grammar-flips`, `questions`, `ai-prompt`) see a
  different sample after the rebuild (every 10th stored line: 5,232 before, 5,763 now; the questions eval 25,392 and
  27,918 lines on the dev sample). They were re-baselined on 19 November 2026, old and new `dict.db` in one step, same
  code: `DICT_DB=<path>` points `nodeDatabase.js` (the tests' and evals' dictionary) at another copy, so the old
  dictionary can be kept outside the repo (`git show <commit>:assets/dict.db`). Every difference between the two runs is
  the sample. `breakdown:eval` is the same on the old, the pre-E1 and the new dictionary (recall 91.7, precision 82.7,
  complete 55.0, readings 97.4). The questions eval's gold is the English "?", so it needs no hand labels; `card-parse`
  and `grammar-flips` have none (read by hand). `ai-prompt` needs a running Ollama model and was not re-run (it prints
  prompts whose answers are read by eye, no numbers to baseline).
- Held-out lines may still be stored and shown: the eval reads its own copy.

## 5. One selection rule

When a correction precedes a rebuild, `getSentencesForWord` excludes word and sentence pairs marked `wrong` in `scripts/auditN5/reviewed.json` before applying the limit. The rebuild handles reassignment to a different word.

### 5.1 The rule

For every place that shows example sentences for a word, a pattern or a probe:

1. **The learner's saved lines first**, newest first (the pages keep them in their own row where they already have one).
2. **Corpus candidates from SQL**: in the 8–30 band, by `quality` descending, then closest to 16 characters, then id; the
   same `LIMIT` as before (60 for patterns). A second query outside the band only when the first gives fewer matches
   than the page shows. Patterns are still checked by the breakdown (`findPattern` / `findProbe`).
3. **Ranked for the learner** (`rankExamples`):
   1. in the band;
   2. for a word's lines, those the breakdown finds the word in (`hasWord`: the piece or one of its alternatives); a
      corpus link can be wrong, and such a line would otherwise win, having no hurdle of its own word;
   3. for a word's lines, those that write the word in kanji as its card shows it (`writtenAsShown`: 猫, not ネコ; 昨日,
      not きのう): a piece matched to the word, or holding it among its alternatives, written with kanji in its own
      spelling (another spelling of the entry, 鉤 for 鍵, is marked less common by the breakdown and doesn't count). A
      word usually written in kana (`uk`), or that the corpus writes in kana at least half the time (`kanaShare` ≥ 0.5,
      from `words.kana_usage`: ところ, あげる, たぶん, ただいま), counts every line as written its way; so, for want of
      its own spelling, does no line of a less common word;
   4. **fewest hurdles** (`hurdles` / `hurdleList`): each word the learner can't read yet and each grammar pattern
      beyond their lesson is one. Grammar they haven't met (〜となると, 〜として) stops them as surely as an unknown word,
      so the two are counted together;
   5. fewest unstarted kanji, then `quality`, then closest to 16 characters, then id.
4. **Near-duplicates dropped** (`nearDuplicateKey`), then the first `limit`.

**A word the learner can't read yet** (`unknownWords`): a word other than the one the lines are for, with knowledge
`new`, and

- written with a kanji the learner hasn't started; or
- written in hiragana, not easy, and covered by no grammar pattern of the line (that pattern counts it instead:
  ために, らしい, かもしれない). Easy (`isEasyKanaWord`): on Waller's N5 list, among the `EASY_CORE_RANK` (300) most used
  words (`core_rank`), or a small grammar word by its first part of speech (particle, prefix, suffix, auxiliary,
  copula: な, お, さん, なんです). Set phrases (として, となると, について) are not small grammar words: the course's
  patterns name only some. かなわない is the case this is for: a learner can sound it out, not understand it.
- Katakana words (loanwords, places) and numbers never count: they can be sounded out and mostly understood.

Why 300: the most used words written in kana up to rank 300 are a beginner's (もし, ずっと, すぐ, どんな, いっぱい,
だから); after it come そんなに (371), かなり (386), きっと (443), まま (449), ゆっくり (603), mostly N4 and N3.

**A pattern the learner hasn't met** (`unseenGrammar`, `grammarMet`), from the `grammar` setting's lesson: taught in a
later lesson (`mnn` > lesson), or not in the book (`mnn` null) and above N5; with no lesson set, every pattern above
N5. The patterns are `patternsInLine`'s (all of `GRAMMAR_PATTERNS`, through `lineGrammar`).

**The eval**: `npm run examples:eval` (`scripts/examples-eval.js`, not part of `npm test`) writes the card example of
every lesson word the presets hold (lessons 1-25) and every N5 word, for a learner at lesson 10 with the kanji of
lessons 1-10 started, to `.etl-cache/examples-eval.txt` (`word<TAB>reading<TAB>example`, sorted, so two runs diff).
Its summary gives the mean hurdles and the lines the breakdown doesn't find the word in, and the same for the last
run's file, counted now. `WORDS=猫,料理` prints those words' ranked candidates with their hurdles. First run
(30 November 2026): 706 of 709 words have an example; the hurdle rule changed 344 of them, mean hurdles 2.02 → 1.16,
lines without the word 31 → 12 (喫茶店: 喫茶店でコーヒーを一杯飲んだの → あそこに喫茶店があります). The own-spelling key
and the breakdown's kana rule (docs/breakdown.md 2) changed 45 more: words with a kanji spelling whose example writes it
425 → 437 of 587 (猫: じゃあ、ネコの世話は誰がするの → 猫はテーブルの上で寝ています; 昨日: 私たちはきのう… → 私は、昨日サッカーを
しました; 切る: この花、すごくきれいだよ → トランプをよく切ってください), mean hurdles 1.16 → 1.18.

### 5.2 Where it lives

Shared code, so Onigi Reader uses the same rule; neither file imports React, React Native or Expo.

- `utils/exampleRanking.ts`, pure: `rankExamples`, `hurdles` / `hurdleList`, `unknownWords`, `unseenGrammar`,
  `lookupWordIds` (the words the knowledge query must ask about), `hasWord`, `nearDuplicateKey`, the band
  (`EXAMPLE_BAND`), `EASY_CORE_RANK` and the card rotation (`CARD_ROTATION`, 3). `view` is
  `{ knowledge, startedKanji, lesson }`.
- `services/db/examples.ts`: `getLearnerView(wordIds)` (one knowledge query, and one statement for the started kanji
  and the `grammar` setting's lesson, `grammarLesson` in `services/db/grammarSettings.ts`), `rankSentences`,
  `chooseCardSentence` and `getWordExamples(wordId, limit)`: the word's sentences (`sentence_words`, up to 12),
  broken down in one batch (`breakDownCorpus`), ranked, with the word's pieces to highlight.
- `getCardExample` (`services/db/cardExample.ts`) is the saved line, else `chooseCardSentence` (5.4);
  `corpusExamplesFor` (`services/db/grammar.ts`) calls `rankExamples` on the pattern matches. The breakdown's words
  carry `vocabJlpt` and `coreRank` (`toWord`), which the hiragana rule reads.

### 5.3 Cost on the phone

One breakdown batch per page (up to 12 short sentences for a word, 60 for a pattern), plus one knowledge query and one
statement for the started kanji and the lesson (the statement budgets of `dbBudget.integration.test.js` are unchanged).
Each candidate is also checked against the grammar patterns (`lineGrammar`; the eval's 709 words take about as long as
before). The word page loads its examples after the rest of the page.

### 5.4 Stable or rotating

- **Reading pages are stable** (word page, grammar, reference, lesson Lines): the same learner state gives the same
  sentences. The order still changes as the learner learns words, starts kanji and moves on through the lessons.
- **The card back**: stable while the word is not known; once it is known, the day picks one of the best 3
  (`dayIndex` over a key with the word id).
- **Cloze**: random among the best 10 of the ranked candidates.

### 5.5 Call sites

| Place | File | Now |
|---|---|---|
| Word page Examples (phone) | `components/WordPage.tsx` (`ExampleRow`) | `getWordExamples` with 12 stored: 5 shown with furigana and the word highlighted (`SentencePieces`), the rest behind "More examples" (`EXAMPLES_SHOWN`, `EXAMPLES_STORED`); a proverb flag shows a quiet amber "✦ proverb" tag |
| Word pane (Onigi Reader) | `reader/src/study/words/WordPane.tsx` | the same as the phone |
| Word card back | `components/FlashcardContent.tsx`, `reader/src/study/review/cardDetails.ts` | `getCardExample` (5.4) |
| Grammar pattern page | `app/(tabs)/lessons/grammar/[id].tsx`, `reader/src/study/grammar/GrammarView.tsx` | `getPatternExamples` → `corpusExamples` (5.1) |
| Grammar sheet, reference pages | `components/referenceLoaders.ts`, `reader/src/study/grammar/ReferencePane.tsx` | `getPatternExamples` / `getProbeExamples` |
| Lesson page Lines | `services/db/lesson.ts` (`getLessonLines`) | the notes' lines, then per pattern 2 saved lines and 2 corpus lines (`getPatternLines`, `services/db/grammar.ts`) |
| Cloze drill | `services/db/drills.ts` (`getClozeDrill`) | the band and `quality` in SQL (24 candidates), `rankSentences`, random among the best 10; a saved line of the word first when its surface is in it |
| `getSentencesForWord` | `services/db/queries.ts` | in the band first, then `quality` descending, then closest to 16 characters, then id; limit 12 |

Not switched, on purpose:

- **The listening and reading drills** show words, not sentences.
- **The daily games** (`services/db/dailyPools.ts`: crossword clues, Narabekae) give the same puzzle to everyone
  (`daily-games.md` 2), so they never use learner data. They order by `quality` inside their length windows and skip
  lines flagged insult, plain command, proverb or fragment (`UNFIT_FLAGS`). The Narabekae pool files were made again
  with the UniDic analysis (E3).

## 6. Status

Built: E1 (the score, the flags, schema 9), E2 (the shared choice on every call site above, the cloze drill, the
reader's word pane), E3 (the word page with furigana, 5 shown plus More examples, the proverb tag, the daily games'
ordering and flags, the regenerated Narabekae pools). The checks are in `docs/testing-checklist.md` (Example sentences).

## 7. Open

- **The grammar pool** (4.1): keep only the word lines (as now) or add every good line in the band (+6.9 MB, slower
  pattern searches on the phone). Still undecided after the Tatoeba switch.
- **`ai-prompt`**: run it again by eye with `AI_COMPARE=1` when Ollama is up (4.2); the other three evals are
  re-baselined.
- **Tatoeba** (3.6): built (docs/tatoeba.md 8); attribution in Settings → About, the word page and THIRD_PARTY_NOTICES.md.
  Open: the reader's Data page line, and per-sentence authors (docs/tatoeba.md 7: the id is the credit for now).
- **Blunt commands** (〜てくれ, 〜ろ): −5 (`SENTENCE_SCORE.command`): kept, only a little lower, since they come up in videos.
