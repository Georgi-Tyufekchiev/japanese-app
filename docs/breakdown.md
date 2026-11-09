# The sentence breakdown and the sentence card

Shared by both apps: KanjiApp's Words → Breakdown and every line Onigi Reader shows (subtitles, lyrics, pages,
texts) go through the same code. No ML: the breakdown scores every split against the dictionary and undoes
conjugations by rules; the sentence card is built from rules over its pieces. The only AI is optional, on the PC,
and only translates (5). CLAUDE.md item 13 has the rules for changing it; this file explains how it got this way and
what is planned (a real parser, 6).

## 1. Overview

- **Code**: `utils/sentence.ts` (the path search), `utils/deinflect.ts` (rules generated from `utils/conjugation.ts`),
  `utils/grammar.ts` (the grammar table), `services/db/breakdown.ts` (`breakDownTexts`: every line of a track in one
  dictionary query), `utils/readingHints.ts`; the card in `utils/sentenceCard.ts` and `utils/formEnglish.ts`.
- **Tuning**: keep `breakdown.integration.test.js`, `deinflect.dictionary.test.js` and
  `sentenceCard.integration.test.js` passing, and compare `npm run breakdown:eval` before and after (3). The eval's
  held-out sample (every 50th sentence, `EVAL_EVERY`) is never used to learn `word_bigrams`.
- **Speed**: about 2.5 ms a sentence on the PC, so a 500-line episode takes about a second; Onigi Reader also caches
  each batch's breakdown (pc-reader.md 6.5).

The quality track, all done in October and November 2026:

| Step | What | Result |
|---|---|---|
| Q1 | Measure against the Tanaka corpus' word index (`npm run breakdown:eval`) | the baseline below (3) |
| Q2 | Fix the measured causes: less common words, kana-written words | recall 89.2 → 91.0%, precision 78.2 → 82.2% |
| Q3 | Learn context from the corpus (which word follows which) | sentences fully right 52.2 → 54.3% |
| Q4 | Spoken Japanese: contractions, endings, song Japanese (2) | pinned in `breakdown.integration.test.js`; names and emphasis not done |
| Q5 | The sentence card's code parts, both apps (4) | `utils/sentenceCard.ts`, `utils/formEnglish.ts` |
| Q6 | The local AI on the PC: a translation for lines without English (5) | built 2 November 2026 |

Today's numbers (2,957 held-out sentences): recall 91.7%, precision 82.7%, complete sentences 55%.

## 2. Spoken Japanese and subtitles

KanjiApp's breakdown was tuned on textbook and corpus sentences, and subtitles are spoken Japanese. These gaps are
fixed in the shared code, so KanjiApp's breakdown improves too:

- **Spoken contractions** (`utils/deinflect.ts` rules + the grammar table):
  - てる / てた (ている), とく (ておく), ちゃう / じゃう / ちまう (てしまう)
  - なきゃ / なくちゃ, んだ / んです (のだ), ねえ / ねー for ない (知らねえ)
  - たって, ちゃ (ては), っす, じゃん, かな, っけ, って (quotative)

  Each gets a round-trip test like `deinflect.dictionary.test.js`, and the pinned splits in
  `breakdown.integration.test.js` must keep passing.
- **Names**: an unknown kanji or katakana run followed by さん / くん / ちゃん / 様 / 先生 is shown as "name", and
  so is any piece with a ruby reading that no dictionary word matches. Names count neither for nor against
  comprehension. A names dictionary (JMnedict) is spike V11s (pc-sources.md).
- **Readings from the file**: a reading the subtitles give (漢字(かんじ), Netflix's ruby) wins over the breakdown's:
  over one word it becomes the furigana (or picks the alternative read that way); over several pieces, a name the
  dictionary split, they become one piece outside the dictionary, read as the file says (`reader/src/subtitles/hints.ts`
  over the shared `utils/readingHints.ts`; tested on the real breakdown with 鬼塚(おにづか)さん).
- **Long vowels and small kana for emphasis** (すごーい, ええっ): normalised before lookup, shown as written (planned).
- **Song Japanese** (pc-reader.md 4.6):
  - sung readings given in brackets in the lyrics (運命[さだめ], 行[ゆ]く, 本気[マジ]) become reading hints, as Netflix's
    ruby does (only kana counts as a reading, 君[Chorus] is a note). A hint that differs from the dictionary is kept on
    the piece (`sung`) and the card says so; for song lines (`sentenceCards(pieces, { song: true })`) it also warns
    that songs read kanji freely
  - poetic forms: ゆく (a reading of 行く), ～ぬ (and せぬ, こぬ) and ～ず have deinflection rules
  - fragments stay fragments
- **All-kana lines** (children's shows, auto-generated captions) split less reliably. This is a known limit, and
  ruby hints don't help there.

## 3. Measuring and learning from the corpus

The breakdown should get context right (マッチをすった is 擦る "strike", not 吸う "inhale"; そのあいだ is その + 間)
without paying for anything: measure (Q1), fix what the measurement shows (Q2), learn context from the corpus (Q3),
spoken Japanese (Q4, 2). They cost nothing at runtime and improve both apps.

**Q1: measure (baseline, 26 October 2026).** The Tanaka corpus, already downloaded by the ETL, indexes the words
of each of its 147,836 sentences (its B lines: dictionary form, sometimes the JMdict entry, and the form in the
sentence). That is a free answer key. A first run over 3,000 of its sentences gave:

| Measure | Result |
|---|---|
| Corpus words found by the breakdown (recall) | 85.0% plain; 89.5% when helpers folded into a conjugated word count (勉強しています = 勉強 + する: KanjiApp folds する, ない, てしまう into the verb on purpose) |
| Breakdown words the corpus agrees with (precision) | 78.6% |
| Sentences with every corpus word found | 45.2% |

The corpus and the breakdown also split differently by convention: the corpus keeps set phrases (頭がいい,
大学を出る) and separates helpers. So a disagreement isn't always a mistake, and 100% is out of reach: compare runs,
not absolute numbers. In a sample of 40 disagreements about 15 were real mistakes, with three causes:

1. **Less common words were left out** (`AND common = 1`), so words in the dictionary went unseen and the text was
   split into wrong pieces: ペンキ, 渋々, 善人, 世間体, 逆上, ひけらかす, かんかん. The largest cause.
2. **Words written in kana** were split into kanji words by reading: そのあいだ → あい (藍), 目をさました → さま (様),
   したとしぶしぶ → としぶ (都市部), いっている → 要る, こつこつ → こ (子). Kana matches of kanji words are weak by
   rule, so between two weak options the rule can't tell which fits.
3. **True context**: one spelling, two words (すった: 吸う or 擦る). The rarest.

`npm run breakdown:eval` (a script over the cached corpus, with the fixed held-out sample) prints these numbers and the
most frequent disagreements, so every scoring change is judged by them, alongside the pinned sentences.

**Q2 + Q4 as built (26 October 2026)**, in `utils/sentence.ts`, `services/db/breakdown.ts`, `utils/deinflect.ts`,
`utils/grammar.ts`:

- Less common words and other spellings from `word_forms` (嘘 for うそ, ダメ for 駄目, ゆく for 行く) take part,
  a little behind common words (`UNCOMMON_WEIGHT`), and only where common words and grammar pieces can't tile
  the same text. 読み終わる stays 読み + 終わる and 彼の stays 彼 + の, while 善人, 世間体 and ペンキ are words.
- A single kana is never a kanji word by its reading (ら is not 等), except prefixes and suffixes (お as 御).
- Spoken forms: てん (してんの), ちゃ (ては), ちゃダメ, ねえ (知らねえ), てゆく. Endings in the grammar table: じゃん,
  じゃないか, ぞ, ぜ, さ, よな, っけ, っす, もん, だって.
- Missing onomatopoeia (こつこつ) is a dictionary-coverage question for the ETL (`EXTRA_MIN_USAGE`).

**Q3: context from the corpus**, what analyzers like MeCab and Sudachi do with costs learned from annotated text,
still no AI. The ETL counts, over the corpus' indexed sentences, which word follows which, and stores each pair's PMI
in `word_bigrams` (72,447 pairs, +0.7 MB). The path search (Viterbi) adds `CONTEXT_WEIGHT` (0.3) × PMI between
neighbours and tries up to 3 words per span (`MATCHES_PER_SPAN`). Raw counts made it worse (they reward splitting next
to frequent particles); PMI helped. Limits: the corpus is written, translated Japanese, not anime dialogue (2 covers
speech), its index was made semi-automatically, it indexes some phrases as one word (その間), so their parts never
form a pair, and kana verbs like さました still lose to a split.

## 4. The sentence card

A breakdown is a list of pieces: each word with its dictionary form, meaning and conjugation steps. The sentence card
explains the sentence as a tutor would. Example:

```
先生に言われたことを、まだ全然やってないんだ。

TRANSLATION   I still haven't done any of what the teacher told me to do.
              (from the video's English track · ✦ AI on this PC when there is none)

DECONSTRUCTION
  ┌ 先生に言われた ─────────┐  describes こと (a clause in front of a noun)
  │  先生 teacher  に by     │
  │  言われた = 言う → passive → past   "was told"
  └──────────────────────────┘
  こと を        the thing(s)          ← object of やってない
  まだ           still / not yet
  全然           (not) at all          ← needs a negative: ない ✓
  やってない     やる → て-form + いる (spoken: てる) → negative   "haven't done"
  んだ           explaining the situation

MEANING     A statement · casual · points: ～んだ, ている, passive

NOTES
  · Casual speech: plain forms; やってない is やっていない with い dropped.
  · No subject is said: in a statement it is usually "I".
  · まだ + negative ている = "haven't … yet".
  · 全然 + negative = "not at all" (Good to know).
  · Passive + に: に marks who did it (the teacher told).
  · Grammar: ～んだ, ている, passive  → links to the pattern pages
```

What makes each part:

| Part | Made by | Same every time? |
|---|---|---|
| **Deconstruction** | **Code**: pieces grouped into phrases (a content word + its particles and helpers), each phrase's role from its particle (topic は, subject が, object を, time, place, by / with, to / from), what modifies what (a clause before a noun describes it: 言われた → こと), connectors (から, ので, けど, て-form chains), the sentence-final tone (ね, よ, か, んだ) | Yes: deterministic, pinned tests |
| **Forms in English** | **Code**: the conjugation steps turned into English from templates. Potential + negative + past → "couldn't …", progressive → "is …-ing" / "has …", passive → "was …-ed", たい → "want to …", conditional → "if …". Combined with the word's gloss: 食べられなかった → "couldn't eat" | Yes |
| **Notes** | **Code**, rules over the structure and the words: politeness level, casual contractions, an unsaid subject, adverbs with a fixed partner (`ADVERB_PARTNERS`, checked: is the negative there?), the transitive / intransitive partner, counters, the grammar patterns found (`utils/grammarPatterns.ts`, linked) | Yes |
| **Meaning** | **Code**: what the sentence *does* (the type line: a question, a request, an apology, thanks, an invitation, a prohibition, plus the politeness level) and its key grammar points (`sentencePoints`: up to 3 from `GRAMMAR_PATTERNS` and the grammar table, skipping basics and what the notes say) | Yes |
| **Translation** | **The video's English line** at the same time (a human translation of this very line), else the Tanaka corpus' English if the sentence is in it, else **the local AI** on the PC (5), marked ✦ | Human ones yes; AI ones fixed once made |

- Pure, shared code (`utils/sentenceCard.ts` for phrases, roles, type and notes; `utils/formEnglish.ts` for forms in
  English), so **KanjiApp's breakdown screen has the same card** without the AI's translation. It gets better as the
  pieces get right.
- Tested like the breakdown: about 50 pinned sentences in `sentenceCard.integration.test.js`, each with its expected
  phrases, roles, modifier arrows and notes, written by us.
- Spoken Japanese is loose: particles get dropped (ケーキ食べた？) and order gets turned around (食べた？それ). A
  phrase without a particle gets the role "?" rather than a guess, and a predicate that comes first is marked
  "turned around (said first)".
- No translation on the phone: the phone shows a saved line's English (the video's, or the PC AI's with ✦).

## 5. The local AI on the PC

**The AI translates, and nothing else** (Q6, built 2 November 2026, `reader/src/ai/`). Spike S6 (5.1) found that
models of a size this PC runs translate well but invent grammar when asked to explain, and the learner wants natural
English (a word-for-word translation read too clunky). So:

- **One job**: a natural English line (`translation`, at most 200 characters) for a line that has no English of its
  own. Meaning, notes and grammar stay code (4).
- **Same input, same output**: temperature 0, a fixed seed, one model named in Settings, one fixed prompt
  (`PROMPT_VERSION`), and a JSON schema Ollama enforces (`format`).
- **Grounded**: the prompt is the line, the code-made card (type, phrases, notes) and the breakdown with each word's
  dictionary senses, after one worked example (俺はもう誰にも負けない。); `translationPrompt` builds it exactly as the
  spike measured it (`prompt.integration.test.ts`).
- **Checked**: an answer that isn't JSON, is empty, too long, or still Japanese is dropped; the card then shows only
  its code-made parts.
- **Made once, kept**: in the extension's own storage, keyed by line + model + prompt version, so the learner sees the
  same English every time; a new model or prompt makes it anew. Not in user.db, except on a saved line: when a word
  is saved with its line and the line has no English of its own, the AI's English that was *already made* goes
  with it, marked (`translation_by` = `ai:<model>`, pc-reader.md 5.2; `keptTranslationFor`). Saving never asks the
  model. KanjiApp shows it with an amber ✦, never as a human translation.
- **Marked**: ✦ and "Translated by the AI on this PC; it may be wrong".
- **Never in the way**: off by default (Study → Settings → Translation by AI · this PC). Asked only when a card opens
  on a line without English. A transcript or song without English loads the model ahead (Gemma 4 26B takes about
  35 s from disk; then under 1 s a line), with the same options as the lines (else Ollama loads it again), and Ollama
  keeps it 15 minutes after the last line, then frees its memory. The processor threads it may use are capped (6 by
  default).
- **Models**: **Gemma 4 26B A4B**, the default (a mixture of experts, about 4B active, 1.7 s a line, partly on the
  processor, about 18 GB while loaded; the better translations, songs above all), and **Gemma 4 E4B**, the light one
  (0.3 s, fully on the graphics card).
- **Engine**: **Ollama**, a free local server running open models on the GPU (an RTX 4060 with 8 GB here), spilling to
  the processor and memory when a model is bigger than the card. The background script talks to it on
  `127.0.0.1:11434`; `OLLAMA_ORIGINS` must name the extension (pc-reader.md 10.6), or Ollama refuses (403) and the card
  says so. Chrome's built-in model (Gemini Nano, Prompt API) is not used: in S6 it was the weakest and never the same
  twice.

**When translations are made**:

- On request, when a line's card opens on a line without English.
- Saved lines carry the AI's English when it has been made (a card opened, or Prepare this song), marked ✦ on the
  phone and in Study (KanjiApp 2.10.0). A line saved before its English exists has none.
- **Prepare this song**: in the lyrics panel's tools, "✦ Prepare N lines" (when the AI is on and some lines have no
  English) translates them one after another, with a count and a stop; each is kept, so every card then opens at
  once. A line with no usable English is skipped; Ollama off, refused or missing ends it with the reason
  (`reader/src/ai/prepare.ts`, `usePrepareSong.ts`).
- Not built: **Prepare this episode** (about 500 lines, roughly half an hour of GPU time, in the background before
  watching); KanjiApp asking Onigi Reader for a card over the home Wi-Fi link.

**Two more writing jobs** (R8b, R8d; built 2 November 2026, `reader/src/ai/tasks.ts`, `example.ts`; spike R8a). Same
rules as the translation: off by default, on a click, ✦, kept per input and prompt version (`EXAMPLE_VERSION`,
`READS_VERSION`), the model never grades.

- **An example for a word** (Words → a word → "Example by the AI"): the model writes a short sentence; code shows it
  only if the breakdown covers every part, it holds the word (by entry, so another spelling counts), and at most one
  other word is new to the learner (`checkExample`, `knowledgeSql` through `getWordKnowledge`). A refused sentence is
  named to the model on the next try, up to three; if none passes there is no example. **Keep as a saved line** saves
  it (`source_kind` 'text', `source_ref` `ai:<model>`, `translation_by` `ai:<model>`, so KanjiApp shows it as the
  AI's); anything not kept is only in the cache. In a live run with a stand-in learner who knows the core
  vocabulary, 8 of 12 words got a sentence (3 needed a second or third try).
- **What it reads as** (Breakdown → "What it reads as"): the model says in English what a sentence literally says, as
  written, so a wrong tense or particle shows in the English ("Yesterday, I watch a movie"). An answer that mentions
  particles, grammar, corrections or "wrong" is dropped (`readReading`). It does not say right or wrong and is never
  a review.
- **Not built, on purpose**: mnemonics for slipping cards (R8c): the stories invented parts and false look-alike
  differences in the trial.

**Not used**: paid APIs, and free tiers of cloud AI (limits and terms change, and the learner's text would leave
the PC). Apple's on-device model on the iPhone (Foundation Models) is free but needs native code and an Apple
Intelligence iPhone; translations made on the PC cover the need. The rules an earlier design had for an AI
*meaning* and *nuance* are in git history; they come back only if a model ever explains well enough.

### 5.1 Spike S6: choosing the model

Four runs on the RTX 4060 (8 GB, 32 GB of memory), 30–34 sentences, temperature 0. The spike's scripts and results
were in `docs/spikes/s6/` (deleted in the November 2026 docs consolidation; restore from commit `308d95f`).

- **Run 1 (26 October)**: Qwen3 8B 6.2 s a card, same on re-run 8/10, 2/30 cards failing the checks; Llama 3.1
  Swallow 8B 6.7 s, 3/10, 22/30; Gemma 3 12B 40 s (does not fit in 8 GB). Re-runs are not always identical even at
  temperature 0, which confirms "made once, kept"; models trust a wrong breakdown and invent grammar.
- **Run 2 (2 November)**, with the code-made card and its notes in the prompt: Qwen3 8B 1.7 s a card, 5/33 lines with
  wrong Japanese; Qwen3.5 9B 2.1 s, 2/33 wrong but 9/33 failing the checks; Gemma 4 E4B 0.7 s, 2/33 wrong; Chrome's
  Gemini Nano 3.6 s, never the same twice, 25/33 over the rules. The checks catch form, not meaning: all of them
  misread things like 怒られちゃう, ぬ and 忘れてきた, and the code's own mistakes leaked into the AI's.
- **The learner's read: none of them is good enough at explaining.** Run 3 split the work: **the AI only translates**
  (Gemma 4 E4B 0.3 s a line, Qwen3.5 9B 0.6 s, both identical on all 10 re-runs) and **the meaning comes from code**
  (the type line, `sentencePoints`, the notes, with new patterns and notes for the spoken and song Japanese the
  models got wrong).
- **Run 4**, a "close" prompt (every word shows, nothing added) and bigger mixture-of-experts models spilling to the
  processor: Gemma 4 E4B still garbles a few lines; **Gemma 4 26B A4B** 1.6 s median, the most literal and traceable
  (まま, とく, なんて come through), about 18 GB of RAM; gpt-oss 20B drops だけ and swaps who did what. Qwen, Sakura
  and dense 27B models ruled out.
- **Decided (2 November 2026)**: the natural prompt (run 3's) on Gemma 4 26B A4B by default, E4B as the light option.
  On 26B: 1.7 s a line, 9/10 identical on re-run, better than E4B on songs (泣いた分だけ "the more I cried", 届かぬ想い
  "unrequited feelings"). The close prompt traced back better but read too clunky for the learner. Still open: showing
  which Japanese became which English, if real use shows it's needed.

## 6. A real parser (plan)

Status: planned 8 November 2026, not started. Next step: Phase 0 (6.3, the spike and go/no-go, PC only). Decisions so
far: the structure stage is a model learned from a public treebank (no hand-written rules); evaluation uses public
gold data only (the learner is a beginner with few saved lines); size is not a constraint.

### 6.1 Context

The breakdown is a Viterbi search over JMdict words. It scores splits by length, corpus usage and bigram PMI, and has
no idea of part of speech or sentence structure. That shows up as:

- **Wrong word for the context:** ない taken as 有る (28 times in the held-out eval), あ as 我, ま as まあ.
- **Particles that can't be told apart:** が as subject vs が "but", から "from" vs "because", と "and" vs conditional
  と, の possessive vs nominaliser.
- **Readings guessed by hand:** 来 こ/き from the next character; 生, 行った, 一日.
- **A hand-made phrase and attachment guess** in `sentenceStructure` (`utils/sentenceCard.ts`). Here `describes`
  means "the next phrase", and negation scope means "any negative later in the sentence".
- **Grammar points with no marker word** (は…が adjective, noun modification) can't be detected at all.

**The learner's decisions:**
- **Space is not a constraint.** Expo Go no longer matters, but tests and the PC reader still need plain TypeScript.
- **Learned data, not hand-written rules.** The learner is a beginner and can't check rules, so the structure stage
  is a model learned from a public treebank, not rules written from memory.
- **Public gold data only.** The learner has few saved lines, so it can't be hand-checked; all evaluation uses public
  annotated corpora.

**What we're building:** a parser that runs in TypeScript on the phone (Hermes has no WebAssembly), in the reader's
worker and in Jest. All its knowledge is data built on the PC by the ETL. It is measured against public gold data
before any feature depends on it.

### 6.2 Approach

Three layers. Each one ships only if it beats the layer below it on held-out data.

1. **Morphology (MeCab-style lattice with UniDic).**
   - UniDic's word costs and connection costs were learned by NINJAL from annotated corpora; we ship them as data
     and don't retrain anything.
   - It gives each short unit its part of speech, lemma, conjugation form and context-correct reading.
   - UniDic rather than IPADIC, because the UD Japanese treebanks use UniDic short units and POS. That lets us score
     segmentation and POS directly against gold data, and train layer 3 on the same tokens it will see at runtime.
2. **A hybrid breakdown.**
   - The existing JMdict lattice stays the source of pieces. Consumers depend on its boundaries: helpers folded into
     the verb, step labels, JMdict ids, `pieceKey` and bigrams.
   - Morphemes act as evidence: spans that agree with morpheme boundaries and POS score higher, and readings come
     from the morphemes.
   - `Piece` only gains **optional** fields (`pos`, `role`, `reading`, later `head`), so the about 30 consumers and
     the hand-built fixtures keep working.
3. **Structure (learned bunsetsu dependencies).**
   - Phrase chunking and cascaded-chunking dependency parsing, the algorithm behind CaboCha (Kudo & Matsumoto 2002).
   - Uses averaged-perceptron weights trained on the PC from **UD Japanese-GSD** (CC BY-SA 4.0; its `BunsetuBILabel`
     column gives gold phrase boundaries).
   - It is a linear model over hand-picked features (POS, particle, distance, punctuation), not a neural network.
     The weights go into dict.db like `word_bigrams`.

### 6.3 Phase 0: spike and go/no-go (PC only, no app changes)

1. **Prototype the analyser.**
   - `scripts/parser/` downloads UniDic (cached in `.etl-cache/`) and loads the lexicon and the connection matrix
     into a scratch SQLite file.
   - A prototype `utils/parse/lattice.ts` (pure, no React or Expo) runs Viterbi with UniDic's unknown-word handling
     (`char.def` / `unk.def`).
   - **Measure:** lexicon and matrix size, and how the matrix could be stored if it is too big to load whole.
   - **Fallback dictionary:** unidic-lite (2.1.2), if the full UniDic matrix is too large.
2. **Score morphology against UD Japanese-GSD test:** segmentation F1, POS accuracy, lemma and reading accuracy.
3. **Hybrid prototype.** Add the morpheme agreement bonus to `breakDownSentence` behind a flag. Run
   `breakdown:eval`, and add a reading check: the breakdown's furigana against the corpus reading where the Tanaka
   index gives one.
4. **Go only if all of these hold:**
   - morphology F1 is at least 97% on GSD test;
   - `breakdown:eval` is no worse, and the ない=有る and interjection errors drop clearly;
   - reading accuracy improves;
   - the hybrid takes 10 ms or less per sentence on the PC, and the size is acceptable on the phone.
5. Write the findings into this section and decide on the dictionary variant.

### 6.4 Phase 1: morphology in the dictionary

- **ETL:** a new `scripts/etl/unidic.js` writes `morph_lexicon` (surface, left/right id, cost, POS, lemma, reading,
  conjugation type and form), `morph_matrix`, and the unknown-word classes into dict.db. Tests go in
  `scripts/etl/__tests__/`.
- **Schema:** bump `DICTIONARY_SCHEMA_VERSION` (`scripts/etl/database.js`) and `SUPPORTED_DICTIONARY_SCHEMA`
  (`services/db/prepare.ts`) together.
- **Lookup:** `services/db/morph.ts` fetches lexicon rows for every substring in one query, the same way
  `services/db/breakdown.ts` does. The matrix is loaded once (typed array) or fetched by pair, depending on Phase 0.
- **Analyser:** `utils/parse/lattice.ts` returns `Morpheme[]` (`surface`, `start`, `pos[]`, `lemma`, `reading`,
  `cType`, `cForm`). It is pure and shared, so it imports no React, React Native or Expo.

### 6.5 Phase 2: hybrid breakdown

- **Scoring in `breakDownSentence`** (`utils/sentence.ts`), through a new optional `morphemes` argument passed by
  `services/db/breakdown.ts`:
  - **Boundaries:** a bonus when a candidate's start and end fall on morpheme boundaries, and a penalty for cutting
    through a morpheme. JMdict compounds that cover whole morphemes, like 読み終わる, are not penalised.
  - **POS agreement:** compare the JMdict `senses[].pos` / `conjugation` with the UniDic POS; a grammar entry with an
    auxiliary or particle morpheme. Weights go next to `CONTEXT_WEIGHT` and are tuned on the eval, never on the
    held-out set.
  - **Readings:** pick among candidates and `alternatives` by the morpheme reading. Furigana comes from it in place
    of the 来 guess and the `guessFrom` first-reading fallback.
- **New optional `Piece` fields:**
  - `pos`: a coarse tag.
  - `role` on grammar pieces: `case | conj | topic | adnominal | nominaliser | final | copula`, from UniDic's
    格助詞 / 接続助詞 / 準体助詞 / 終助詞 / 助動詞 split.
  - `reading` on word pieces.
- **Furigana keeps the context reading:** `SentencePieces.tsx` `pieceFurigana` keeps it, unless the learner picked an
  alternative word.
- **Grammar detection:** `findPattern` gets a `roles` detection key. `kedo` then also finds conjunctive が;
  `kara-node` finds から "because"; `to-and`, `to-conditional`, `no-possessive` and `no-nominal` stop guessing.
  `isNoun` (`grammarPatterns.ts`) uses POS.
- **Tests:** update the pins in `breakdown.integration.test.js` that lock in wrong results (`ふく=ふぐ`). Keep the
  convention pins: です folded into adjectives, set phrases kept whole.

### 6.6 Phase 3: learned structure

- **Training:** `scripts/parser/train.js`:
  - reads the UD Japanese-GSD train/dev split;
  - learns the phrase chunker (BI tags) and the cascaded-chunking dependency model, both with averaged perceptrons;
  - features come from **our** analyser's output on the raw text, so training matches runtime;
  - writes `parser_weights` into dict.db.
- **Evaluation:** phrase F1 and unlabeled attachment on GSD **test**, which is never trained or tuned on. Published
  CaboCha-class parsers sit around 89–91%; the gate is no more than a few points below that. If the licence allows,
  add a second test set closer to everyday text (KWDLC web text).
- **Runtime:** `utils/parse/dependency.ts` (pure) returns phrases with `head`. `Piece` gains an optional `phrase` /
  `head`.
- **The sentence card:** `sentenceStructure` (`utils/sentenceCard.ts`) uses the parse:
  - `describes` is the real head, not the next phrase;
  - `clauseStart` and negation scope (`isNegatedAfter`) come from the parse;
  - `sentenceType` reads the main predicate only, which makes the `WAKE_JANAI` patch unnecessary.
  - The phrase starts still drive Narabekae chunks (`utils/daily/narabekae.ts`).
  - Update `sentenceCard.integration.test.js` where its phrase indexes change.

### 6.7 Phase 4: features that use it

- **Grammar patterns:** は…が adjective (L16/L23), noun modification by head (L22), the subordinate-clause subject が
  (L25). These are the points left out today.
- **Reader:** context readings in the overlay popup and lyrics. "Could also be" sorted by the parse. `kindLabel` on
  the breakdown screen shows the part of speech.
- **Local AI prompt** (`reader/src/ai/translate.ts`): send the real structure; update `EXAMPLE_PROMPT`.

### 6.8 Where the work goes, risks, verification

- Shared code; KanjiApp never imports from `reader/`.
- **New files:** `utils/parse/{lattice,dependency,features}.ts`, `services/db/morph.ts`, `scripts/etl/unidic.js`,
  `scripts/parser/{fetch,train,evaluate}.js`. Findings go in this section.
- **Changed files:** `utils/sentence.ts`, `services/db/breakdown.ts`, `utils/grammarPatterns.ts`,
  `utils/sentenceCard.ts`, `components/SentencePieces.tsx`, `services/db/prepare.ts`, `scripts/etl/database.js`,
  `scripts/seed-kanji.js`.
- **CLAUDE.md:** item 2: the new tables; item 4: the data sources, UniDic and UD Japanese-GSD; item 13: "no ML"
  becomes "dictionary costs and a learned linear dependency model, no neural nets, trained on the PC".
- **Licences:** UniDic (BSD option); UD Japanese-GSD (CC BY-SA 4.0, credited here and on the about screen).
- **Risks:** UniDic's matrix may be too large to load on the phone (Phase 0 measures it; fallbacks are unidic-lite, a
  matrix fetched by pair, or merging ids that share costs). GSD is Wikipedia text and subtitles are spoken (UniDic
  has spoken variants, and the second test set checks informal text). Speed in Hermes: the overlay breaks down 200
  lines at a time, so the gate is a speed budget per sentence, checked on the phone. dict.db grows for both the
  phone's first-launch copy and the reader's in-memory load: measure in Phase 0.
- **Verification**, each phase: the usual checks (work-plan.md 1); `npm run breakdown:eval` before and after, no
  worse, the gains recorded here; a new `npm run parser:eval` (GSD test segmentation F1, POS and reading accuracy,
  phrase F1, attachment score, ms per sentence); `grammar.integration.test.js`, `sentenceCard.integration.test.js`,
  `deinflect.dictionary.test.js` (untouched), `hints.integration.test.ts`, `prompt.integration.test.ts` stay green; on
  the installed IPA, time a 30-line subtitle breakdown and the first-launch dictionary copy.
