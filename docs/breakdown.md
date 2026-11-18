# The sentence breakdown and the sentence card

Shared by both apps: KanjiApp's Words → Breakdown and every line Onigi Reader shows (subtitles, lyrics, pages,
texts) go through the same code. No ML: the breakdown scores every split against the dictionary and undoes
conjugations by rules; the sentence card is built from rules over its pieces. The only AI is optional, on the PC,
and only translates (5). CLAUDE.md item 13 has the rules for changing it; this file explains how it got this way and
the real parser (6, PC only) and the spoken-lines steps (7).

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
| Q4 | Spoken Japanese: contractions, endings, song Japanese (2) | pinned in `breakdown.integration.test.js`; names came later (JMnedict, PC only) and emphasis with Q7 (7.4) |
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
- **Names**: not recognised yet. A name splits into single kanji or rare words (田|中|さん), unless a ruby reading
  over it makes it one piece (below). A names dictionary from JMnedict was measured in spike V11s; its results and
  the plan for V11 are in pc-sources.md.
- **Readings from the file**: a reading the subtitles give (漢字(かんじ), Netflix's ruby) wins over the breakdown's:
  over one word it becomes the furigana (or picks the alternative read that way); over several pieces, a name the
  dictionary split, they become one piece outside the dictionary, read as the file says (`reader/src/subtitles/hints.ts`
  over the shared `utils/readingHints.ts`; tested on the real breakdown with 鬼塚(おにづか)さん).
- **Long vowels and small kana for emphasis** (すごーい, ええっ): っ and ー after a word are joined to it (Q7, 7.4), shown as written.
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
- **Never in the way**: off by default (Study → Settings → Translation by AI · this PC), and **only on the learner's
  click** (18 November 2026: the model took the whole of the PC's memory without being asked). Nothing translates when a
  card opens, a transcript or song loads, or a page is shown, and nothing loads the model ahead (the warm-up was
  removed); `noAutoStart.test.ts` reads the sources and fails if a request could start without a click. The Settings
  toggle, "Translate lines without English", now only decides whether the button is offered (stored as `enabled`, so
  every earlier value reads as before). **After the last running request has ended** (done, failed or stopped) the
  background script, `reader/src/ai/ollama.ts`, waits 3 s (so a batch's next line finds the model still loaded) and
  then sends Ollama `/api/generate` with `keep_alive: 0`, which frees the model's memory (about 18 GB for 26B); every
  model asked since the last unload is freed. Every chat request also carries `keep_alive: '2m'`, never Ollama's
  default of 5 minutes, as a net if the browser stops the background script before the unload. The cost: the next click
  loads the model again (about 35 s from disk for Gemma 4 26B, then under 1 s a line), which is why a whole transcript
  has its own button. The processor threads it may use are capped (6 by default).
- **Models**: **Gemma 4 26B A4B**, the default (a mixture of experts, about 4B active, 1.7 s a line, partly on the
  processor, about 18 GB while loaded; the better translations, songs above all), and **Gemma 4 E4B**, the light one
  (0.3 s, fully on the graphics card).
- **Engine**: **Ollama**, a free local server running open models on the GPU (an RTX 4060 with 8 GB here), spilling to
  the processor and memory when a model is bigger than the card. The background script talks to it on
  `127.0.0.1:11434`; `OLLAMA_ORIGINS` must name the extension (pc-reader.md 10.6), or Ollama refuses (403) and the card
  says so. Chrome's built-in model (Gemini Nano, Prompt API) is not used: in S6 it was the weakest and never the same
  twice.

**When translations are made**:

- **A line**: its sentence card (the line's ⓘ, B) on a line without English shows the kept AI translation if there is
  one (read from storage, never from Ollama), else a quiet **✦ Translate** button (`LineTranslation.tsx`); while it
  runs, "Translating on this PC…" and a Stop. A problem (Ollama off, refused, no model) is said once with Try again.
- **A whole transcript or song**: "✦ Translate N lines" (`TranslateLines.tsx`): in the transcript's own row under its
  header, and in the lyrics panel's tools (before, "Prepare this song"). It translates every line without English one
  after another, with a count and a Stop (pressing it, or closing the transcript, cuts the line being translated
  short); each is kept, so the cards then show it. A line with no usable English is skipped; Ollama off, refused or
  missing ends it with the reason (`reader/src/ai/prepare.ts`, `usePrepareSong.ts`). The video's own English is never
  replaced.
- Whichever way a run ends, the model is unloaded (above). A tab that closes during a run does not leave it loaded: the
  request in flight finishes and the unload follows.
- Saved lines carry the AI's English when it has been made (Translate on its card, or on the whole script), marked ✦ on
  the phone and in Study (KanjiApp 2.10.0). A line saved before its English exists has none; saving never asks the model.
- Written examples and "reads as" (below) are clicks too, and free the model the same way.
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

Status: planned 8 November 2026. Built for Onigi Reader only (the phone has none of it): Phase 0 (6.3), morphology and the
hybrid (6.4, 6.5), the phrase parser (6.6), and on 13 November 2026 part of speech and particle roles on pieces and the
sentence card reading the parse (6.5, 6.6), and the local AI prompt carrying the heads. Attachment stays at about 88%: features,
training and a graph attacher were all measured (6.6), so the 6.7 grammar points wait; Narabekae's chunks come from the parse
(6.6). The plan is done until new information (a bunsetsu treebank, or spoken data) is available. Decisions so far: the structure stage is a model learned from a public treebank (no hand-written rules); evaluation uses public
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

**Phase 0 result (9 November 2026).** Code: `scripts/parser/` (`fetch.js`, `load.js`, `nodeDictionary.js`, `oracle.py`, the
evals in `__eval__/`), `utils/parse/lattice.ts` (pure analyser, tested), and the optional `hybrid` argument of
`breakDownSentence` / `options` of `breakDownTexts` (`utils/sentence.ts`, `services/db/breakdown.ts`); nothing in the apps
passes it yet, and with it off every number is today's. Commands: `npm run parser:fetch`, `parser:load -- 2.1.2|3.1.1`,
`parser:eval` (`PARSER=`, `SPLIT=`, `LIMIT=`), and `breakdown:eval` with `SAMPLE=dev|heldout`, `HYBRID=off|2.1.2|3.1.1`,
`HYBRID_WEIGHTS='{...}'`.

- **Sources**: both UniDic zips download through Node `fetch` (curl fails the TLS handshake). The 2.1.2 `_src` zip (140 MB)
  has `lex.csv`, `matrix.def`, `char.def`, `unk.def`; so has 3.1.1 full (1.75 GB); the 3.1.1 light zip has no matrix.
- **Analyser**: 2.5 ms a sentence. Against MeCab (fugashi + unidic-lite) it is **identical on 543 of 543 GSD test
  sentences**, once the single digits and letters are left out of the lexicon (as unidic-lite does, so 2013 is one token) and
  the ASCII `, ; - " '` UniDic has no entries for are looked up as their full-width forms. So the lattice has no bugs of
  its own: what differs from GSD is convention.
- **Morphology against GSD test** (543 sentences): 2.1.2: segmentation F1 **99.1%**, POS 99.4% (levels 1-2 99.1%, GSD's
  助動詞-助動詞 counted as 助動詞), lemma 90.8%, reading 96.5% (numbers made of unknown words have no reading). 3.1.1: 99.3%,
  99.4%, 90.9%, 96.7%. GSD does not say which UniDic it follows; the two are within 0.2 points.
- **Size**: 2.1.2: 756,267 lexicon entries, matrix 5,981 x 5,981 = 68 MB raw Int16, 25 MB gzipped, 40 MB with the
  identical rows and columns merged (4,595 / 4,613 distinct); every cost fits Int16. 3.1.1: 879,002 entries, matrix
  15,626 x 15,388 = 459 MB raw, 389 MB gzipped, no duplicates to merge. **Decision: UniDic 2.1.2.** As evidence for the
  hybrid the two tie (dev sample: 92.9 / 86.0 / 58.6 against 92.9 / 86.0 / 58.7), so 3.1.1's seven times larger matrix buys nothing.
- **The hybrid** (`HybridWeights`, added to each candidate's score, scaled by its length): `boundary` (both ends on morpheme
  boundaries), `cut` (per end that cuts through a morpheme), `posMismatch` / `posAgree` (the word's JMdict part of speech against
  the first morpheme's, only on spans that are one word to the analyser), and `readingMatch` / `readingMiss` (the word's
  reading against the first morpheme's lemma reading; it only orders words that fit the same text). Tuned on the **dev
  sample** (Tanaka sentences at offset 25 of every 50, never the held-out ones; they are inside `word_bigrams`' training data,
  so only compare runs on it). Alone, `cut` and `boundary` help; the part-of-speech term is neutral to slightly negative
  because the Tanaka index follows its own conventions (a bare ない is 無い for UniDic but the index often has 有る or nothing); a reading *penalty* breaks
  私たち / 誰も (compounds) and 私 (UniDic ワタクシ), so `readingMiss` is 0. Chosen: boundary 1, cut 3, posAgree 0, posMismatch 0.25, readingMatch 0.5, readingMiss 0.
- **What the percentages mean (audit of 45 disagreeing dev sentences)**: about 6 were real mistakes; the rest were convention
  (the corpus lists する as its own word, 為る is its top "miss" with 114; it keeps 暮らし向き, 一定量 whole; 注意深く is an
  adverb). So the eval measures agreement with the Tanaka index, not correctness, and "complete sentences" is the strictest
  figure. The real mistakes were the same word for the same text chosen wrongly (もって as 以て, 抜ける as 抜く, 吹き飛ばされた as
  吹き飛ぶ), spoken forms (すいません), compounds (成りきって), and names (春樹, 真知子). `services/db/__tests__/hybridBreakdown.integration.test.js`
  pins the fixed ones, with and without the analysis.
- **Within-span ranking** (`lemmaMatch`, `readingMatch`): when several words fit the same text, the one whose spelling is the
  first morpheme's lemma (UniDic's lemmas use JMdict's spellings: 持つ, 成る, 為る) and whose reading is its lemma reading
  ranks first; each other word loses the difference, the best keeps its score, so a span is not favoured over other splits.
  (A first version only reordered the list, which the path search ignores; it changed nothing.) The lemma also lets a less
  common word past the "common words can tile this" filter (吹き飛ばす). A mismatch *penalty* for lemmas and readings is
  off (`lemmaMiss`, `readingMiss` 0): conventions differ (私 ワタクシ / わたし).
- **Held-out `breakdown:eval`** (2,957 sentences), off -> hybrid: recall 91.7 -> **92.6%**, precision 82.7 -> **85.3%**,
  complete sentences 55 -> **58.3%**, corpus readings right (2,079 homograph words) 97.4 -> **98.1%**. The weights were tuned on the dev
  sample; the held-out sample was run once after the first version and once more after the ranking and lemma terms. ない=有る,
  あ=我 and ま=まあ are no longer among the most frequent errors. About 4 ms a sentence with the analysis included.
- **UniDic's own readings are not better**: on the same corpus tokens UniDic's lemma reading is right 80.9% against the
  breakdown's 97.4%, so furigana is not taken from UniDic; its readings only rank words.
- **Still wrong**: すいません (UniDic reads it as すい + ません itself; needs a spoken-form rule), compounds like 成りきる that
  JMdict lacks, and names.
- **Not done in Phase 0**: speed and size on the phone itself (dict.db growth from the lexicon, loading the matrix in Hermes).
  The lexicon in the scratch file is 165 MB with its index; the matrix could be stored merged, as one BLOB, or fetched by pair.
- **Go / no-go**: morphology gate met (99.1% against 97%), speed met (about 4 ms against 10), `breakdown:eval` clearly better,
  corpus readings better, size known for 2.1.2; the phone itself has not been measured.

### 6.4 Phase 1: morphology in the dictionary

**Built so far (9 November 2026), for Onigi Reader only.** `dict.db` is committed and the iOS workflow needs it in the repo, and
UniDic adds about 240 MB (GitHub's limit is 100 MB per file), so the data is a separate local file, `morph.db` (162 MB),
instead of the tables below in dict.db. The phone does not have it yet; that needs pruning or Git LFS.

- **Build**: `npm run parser:fetch`, `parser:load -- 2.1.2`, `parser:build` (`scripts/parser/build-morph-db.js`) write
  `.etl-cache/parser/morph.db`: `meta`, `lexicon` (WITHOUT ROWID, key surface + n), `matrix` (one row per right id, the costs to
  every left id as base64 text, because a BLOB would not cross the reader's message ports), `char_class`, `char_map`, `unk`.
  `npm run copy:dict` in `reader/` copies it into `reader/public/` (gitignored) and removes a stale copy when it is not built.
- **Read**: `services/db/morph.ts` (`prepareMorphAnalysis(db, texts)`) fetches one batch's lexicon rows and only the cost rows
  its words can end with (cached between batches), then returns a synchronous analyser; null when `morph` is not attached.
  `utils/parse/lattice.ts` `candidateSurfaces` lists the substrings both sides use. Tested against the scratch dictionary
  (`services/db/__tests__/morph.integration.test.js`: 60 GSD sentences identical) and on SQLite WebAssembly
  (`reader/src/db/__tests__/morph.integration.test.ts`).
- **Used**: the reader's worker attaches `morph.db` as `morph` when the package has it (`reader/src/db/open.ts`,
  `db.worker.ts`); the offscreen document and the extension pages call `setDefaultAnalysis(...)`
  (`services/db/breakdown.ts`), so every breakdown there (overlay, Study, saved lines) uses the second opinion. KanjiApp
  never sets it. The e2e checks that Study's breakdown makes もっている one word (持つ).
- **Memory**: the reader now holds about 210 MB of dictionaries in memory (dict.db 39 MB + morph.db 170 MB, in the extension package).
- **Songs and subtitles (9 November 2026)**, from the learner's lyric files (`npm run parser:eval` prints what the breakdown
  cannot read in `.etl-cache/lyrics*.txt`, to `.etl-cache/lyrics-eval.txt`; `SHOW_DIFF=1` and `SHOW_ALL=1` add the lines).
  What was left of the Japanese there was missing words, not scoring: adverbs, mimetic words and adjectival nouns written in
  kana (しっとり, ありきたり, バレバレ; about 2,200 words) are now in dict.db (`isKanaDescriptive`, `scripts/etl/jmdict.js`);
  three or more plain katakana that are no dictionary word are looked up as hiragana when nothing matches as written
  (トキメキ → ときめく; `stylisedKana`, `utils/sentence.ts`, phone and reader alike); and the grammar table has
  んでしょう, んでしょ, んだろう, んじゃない. Left: English words (shown as unknown). People's names are one piece of their own in the PC reader (docs/pc-sources.md V11).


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

**Built (13 November 2026), for Onigi Reader only.** Pieces gain optional fields; without the analysis they are absent and
everything below is exactly what it was.
- **`Piece.pos` and `Piece.role`** (`utils/parse/roles.ts`, set by `annotatePieces` at the end of `breakDownSentence` when `hybrid`
  is given). `pos` is coarse (noun, verb, い-adjective, な-adjective, particle, …) from the piece's first morpheme that is not a
  prefix (お茶 is a noun). `role` is a particle's job, a table of UniDic's second-level tags: `case` 格助詞 (の is `adnominal`),
  `conj` 接続助詞, `topic` 係助詞, `focus` 副助詞, `nominaliser` 準体助詞, `final` 終助詞, and だ / です `copula`. Study's detail
  pane for a grammar piece says it ("joins two clauses"); the overlay popup stays as it was.
- **Gate 1, the tags** (`parser-eval` `roles`): our analyser's role against GSD's tag, on the tokens both cut the same. Test: が 100%,
  から 100%, と 99.7%, の 99.8%, に 99.2%, で 93.4% (case or だ), も 98.7% (dev: 100, 100, 99.6, 100, 99.5, 92.5, 100). For の, が,
  から and と the roles are used; で is under the 95% bar, so nothing depends on it. This gate is necessary but was **not enough**, see と below.
- **Grammar** (`detect.roles` adds a hit for that text and role and removes the others the pattern's other keys found for the
  same text; `detect.onlyRoles` only removes; `searchRoles` is more text for the corpus and saved-line lookups, used when
  `hasDefaultAnalysis()`, never for Narabekae's pool). **Gate 2, the flips** (`parser-eval` `grammar-flips`): every 10th Tanaka
  sentence (5,155), detection with the roles and with them taken off, flips read by hand:
  - `kedo` finds the conjunctive が: 17 → 83 sentences; of the 66 gained, about 3 are a subject が the tagger got wrong
    (右上の親知らずが痛みます), so about 95% precision. `kara-node` +7, all "because" から.
  - `to-and` −52 (conditional and quoted と, not "and / with"), `no-possessive` −138 (の at the end of a question or turning a
    clause into a noun), `kara-made` −25 ("because"). Read: the first 30 of the first two and all 25 of the third (`grammar-flips.txt`
    lists 30 a direction, `SHOWN=` more); every one read was right to drop, the rest were not read.
  - **`to-conditional` keeps no roles.** UniDic's 接続助詞 と is not "conditional と": all 6 sentences it would add were
    quotations (べきだと力説する), and it would drop true conditionals tagged 格助詞 (綱を離すと犬は走り去った). The tags agree with GSD
    and still don't fit the pattern: an agreement figure does not make a rule safe. `no-nominal` with a rule changed nothing in
    5,155 sentences, so it has none.
  - **`isNoun` uses `pos`**: `noun-modification` −153 of 839 sentences, every one a non-noun the old rule took for a noun
    (な 36, べき 23, という 15, なんて 7, かもしれない, らしい, この / その). `demo-example` −1.
- **The hybrid and grammar entries (found and half fixed, 13 November 2026).** With the analysis the pattern examples `made-ni` and
  `sou-desu-ka` were not found, with or without roles, so those two were never detected on the PC. Cause: a word candidate gets the
  boundary bonus for agreeing with the morphemes, and a grammar entry only the penalty for cutting one, but its score also has the
  word's score as a floor (1.01 ×, bonus included): so まで + に (both with a word behind them) got the bonus and までに (none) did
  not. Now the span term goes into the grammar entry's own score (`utils/sentence.ts`), and the floor keeps the word's own, so each
  route is counted once. `made-ni` is found again; dev recall 92.9 / precision 86.2 / complete 59.6 → 92.9 / 86.2 / 59.4, held-out
  92.6 / 85.3 / 58.3 / readings 98.1, the figures of 6.3. **`sou-desu-ka` (fixed in the pattern, 13 November 2026).** The analysis
  reads そう|です|か, and the breakdown chooses the word そうです + か over そう + ですか; adding the span term on top of the floor too
  fixed this one and not `made-ni`, so it is a choice between the word and the table entry, not a missing bonus. The breakdown is
  left alone: the pattern takes either split, only where the sentence starts or after punctuation (`detect.atStart`), and not before
  も (そうかもしれない). The start rule also drops the hearsay そうですね the old pattern found mid-sentence (8 of 14 corpus sentences,
  合格なさったそうですね). `hybridBreakdown.integration.test.js` now checks every pattern's own example with the analysis.
- **Dropped: context readings on `Piece`.** UniDic's reading is right 80.9% of the time against the breakdown's 97.4% (6.3), and
  ranking by it already raised the corpus readings from 97.4 to 98.1%, so furigana stays the dictionary's.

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

**Built (9 November 2026), for Onigi Reader only, as the plan above with these changes:**
- **Training:** `npm run parser:train` (`scripts/parser/__eval__/train.parser-train.js`, run by Jest because it imports the TypeScript
  analyser) trains on GSD train, reports on dev, and with `FINAL=1` on test; it writes `.etl-cache/parser/structure.json` (6.8 MB, weights
  below 0.02 pruned, no change in the figures), which `parser:build` packs into `morph.db` (table `structure`), not dict.db: the phone
  has no structure. Features come from our analyser's output; a seeded shuffle and fixed epochs make a run repeatable.
- **Gold data** (`scripts/parser/gsd.js`): UD marks phrase starts and gives word heads; a phrase's head is the phrase that holds the head of
  its one word attached from outside. 0.9% of phrase arcs point left (a conjunct to the one before it); they are turned head-final
  (in AとB, A attaches to B and B takes A's old head). 24 of 7,050 train sentences still cross and are left out of the attacher.
- **The splitter** decides before each morpheme whether a phrase starts; **the attacher** is a left-to-right shift-reduce over the phrases
  (a stack of phrases still waiting for a head; for the top one, "does it depend on the phrase just read?"), so every arc points right and
  none cross. Both are averaged perceptrons (`utils/parse/dependency.ts`, pure).
- **Results on GSD test** (looked at once; dev gave the same within a point): phrase starts F1 98.9%; attachment with the gold phrases (the
  attacher alone) 87.0%; end to end (the phrase and its head both right) 82.6%. That is 2-4 points under the 89-91% of CaboCha-class
  parsers, so it is good enough to show but not to trust blindly; what would raise it is below. A word-level UD parse is not the same
  question as a CaboCha one: the gold here comes from converting UD, not from a bunsetsu treebank.
- **Runtime:** `SentenceBreakdown.phrases` ({ start, end, head } in UTF-16 offsets, joined where one breakdown piece spans two phrases) when
  `morph.db` has the weights (`services/db/morph.ts` `loadStructure`, `setDefaultAnalysis`'s second argument). Without them there is no
  `phrases`, and the sentence card is exactly what it was.
- **The sentence card** (`sentenceStructure(pieces, parse)`): with a parse, what a phrase *describes* is the phrase it really depends on
  (not the next noun), the clause of a describing verb is everything that depends on it, and every phrase gets `dependsOn`, which Study's
  "How it's built" shows as "→ head".
- **Negation scope and the sentence type (13 November 2026).** `Phrase.unit` says which of the parse's phrases a card phrase is in
  (the card cuts finer: すたれ and ない are two here, one there).
  - *Negation* (adverbs that need a negative, 誰にも + a negative): from the adverb's phrase up the chain of heads, a negative
    counts; the chain stops at a clause that ends (a て-form, a ので / から clause, a condition) and goes on through a predicate
    that sits inside another (滅多にやりあうことがない). A phrase that depends on nothing, or no parse, gives the old "any negative
    later".
  - *Type* (`sentenceType(text, pieces, phrases)`): request, command, obligation, invitation, question … are read from the main
    predicate, the parse's one root and what follows it; thanks, apologies and politeness stay sentence-wide; a wish looks
    sentence-wide but skips clauses that describe a noun (言いたいこと). Without a parse, or if the parse names more than one root
    unit, nothing changes (`WAKE_JANAI` stays for that).
  - *Gate* (`parser-eval` `card-parse`; no gold data exists for either, so it was read): every 10th Tanaka sentence, 5,277 cards.
    **64 change type.** invitation → statement 29 (all 〜ようと, "trying to", never an invitation), command → statement 11,
    obligation → statement 5, wish → statement 7, explanation → statement 3, and 9 others; read by hand, about 55 are better. The
    debatable ones: 〜たいものです / 〜たい気 are wishes that now read "statement", and こい、負かしてやる loses its command
    because the last clause is the root. **Of 110 negative notes one differs**, and it is right (あまり太ったので…: the あまり is
    "too much", the negative belongs to the main clause).
  - *Limit seen:* when the parser cuts a phrase wrongly the negative can land in another one (持って|いなくても); that sentence
    came out right only because both pieces were in one parse phrase. Better attachment (below) is what fixes this.
- **The local AI's prompt (13 November 2026).** `translationPrompt` (`reader/src/ai/translate.ts`) now passes the parse to the card,
  so the "describes …" lines name the phrase a phrase depends on. It also fixed a bug of the first version: `describes` is an
  index into the card's phrases but was looked up as a piece index, so with a particle before the phrase the prompt could say
  "買った, describes 買った". Measured with the learner's Ollama (`AI_COMPARE=1 npm run parser:eval`, `ai-prompt.parser-eval.js`,
  gemma4:e4b, temperature 0): of 20 Tanaka sentences whose two prompts differ, the answers are identical in 17 and reworded in 3
  (equal quality). **`PROMPT_VERSION` was not bumped**: a bump would drop every kept translation (prepared songs included) for a
  gain nobody can see; `EXAMPLE_PROMPT` is unchanged (the test builds it without a parse). To re-make the lines anyway, bump it.
- **Narabekae chunks (13 November 2026)** come from the parser's phrases, the card's where those give no window
  (docs/daily-games.md 3.6). Not built: the grammar patterns of 6.7 (attachment did not improve, below).
- **What would raise the accuracy:** word vectors or a larger corpus for the lexical features, and a second treebank closer to everyday
  speech for tuning.
- **Tried (13 November 2026), no gain.** Dev, attacher alone / end to end (507 sentences, 3,659 arcs): the shipped model 87.9% / 82.4%
  (3,215 / 3,015 right). A **dynamic oracle** (`ORACLE=dynamic`, after 2 warm-up epochs the attacher follows its own answers and learns
  the cheapest one: attach when the head is the phrase just read, wait when it is ahead, attach when it has been passed) 3,218 /
  3,016, +0.1 points. **More epochs** (16, 30; either oracle) at most 88.2% / 82.7%, +0.3. So the attacher is limited by what its
  features know, not by how it is trained; the shipped weights are unchanged and static training stays the default. The gap between
  the two figures is the splitter (phrase F1 98.8%): a wrong boundary costs the arcs on both sides. A real gain needs new
  information; the word-class idea was then measured and is **not worth building** (next entry).
- **Word classes: headroom measured, not built (13 November 2026).** The idea was to learn lemma classes from the Tanaka corpus and
  add them next to the attacher's sparse lemma features. Two checks before writing any clustering (`train.parser-train.js`,
  `NO_LEMMA=1`, `EVAL_ONLY=1`): (1) **training without every lemma feature** (`t.hl`, `k.hl`, `t.fl`, `k.fl`, `tend,khl`,
  `thl,tend,khl`, `thl,khl`) costs only 0.4 points on dev (attacher alone 87.9% → 87.5%, end to end 82.4% → 82.0%), so the lemma
  identity the model has today is worth little and a smoothed version of it has little room; (2) **arcs whose dependent or head
  lemma was seen under 5 times in train are not worse**: 11.8% wrong against 12.3% for the rest on dev, 13.4% against 12.6% on PUD.
  So the errors are not caused by rare words. The gate was +2 points on dev; published cluster-feature gains are about one, so the
  clusters were not written. What is left in the 12% is structural (which of several later predicates a phrase takes). A graph
  parser was then tried for it and did no better (next entry), so the limit is shared by both kinds of model.
- **A graph attacher: tried, no gain (13 November 2026).** Every arc scored, the best head-final projective tree found exactly
  (`bestHeadFinalTree`, O(n³), checked against brute force in `utils/parse/__tests__/dependency.test.ts`), an averaged structured
  perceptron (`ATTACHER=graph npm run parser:train`, written to `structure-graph.json` so a trial never replaces the shipped
  weights; `parser:build` would pack it as `attach-graph` and `loadStructure` read it). Arc features: the stack model's pairs plus
  what lies between the two phrases (predicates, commas, topics, phrases like the head, whether it is the nearest of its kind).
  Dev, attacher alone / end to end: **87.1% / 81.8%**; with stand-ins for the stack's `given` (the endings waiting since the last
  predicate, the same ending between, the phrase just before the head) **87.5% / 82.2%** (best epoch 87.6%); about 0.6 ms a
  sentence. The shipped shift-reduce model has 87.9% / 82.4%. The gate was +2 points, so it was stopped there. A second-order
  version (siblings) was in the plan and was not built: it would carry what the shift-reduce model already has (`given`) plus
  exact decoding, which gained nothing here, and published second-order gains are about one point, short of the gate. Both models
  stop near 88%, so what is missing is information (or the converted UD gold, which is not a bunsetsu treebank), not the search.
- **A second test set (licences read 13 November 2026, not built).** KWDLC (web leads, closest to everyday text): the README says the
  lab never got the web pages' copyright owners' permission and removes text on request, and no licence is stated, so at most a local
  evaluation, never shipped or trained on. UD Japanese-PUD: CC BY-SA 3.0, 1,000 news and wiki sentences, all test (use
  cross-validation if trained on); free to use, independent of GSD, but the same kind of text. Neither is spoken Japanese.
  **PUD is now the second test set** (`ja_pud-ud-test.conllu` in `.etl-cache/parser/`, fetched by hand from the UD_Japanese-PUD
  repository like the GSD files; `readGsd('pud')`, `SPLITS=pud EVAL_ONLY=1 npm run parser:train`; it has the same
  `BunsetuBILabel` marks as GSD, so the gold phrases come out the same way). The shipped weights on it: phrase F1 99.1%, attacher
  alone 87.1% (7,741 of 8,885 arcs), end to end 83.7%; GSD dev 87.9 / 82.4 and test 87.0 / 82.6. So the GSD figures are not
  over-tuned to GSD. Never trained on.

### 6.7 Phase 4: features that use it

- **Grammar patterns:** は…が adjective (L16/L23), noun modification by head (L22), the subordinate-clause subject が
  (L25). These are the points left out today. **Measured 13 November 2026, none built** (`parser-eval` `clauses`; the bar was 90%
  precision against a UD relation, because the learner cannot check a pattern that is wrong one time in eight):
  - *A clause before a noun* (L22) against gold `acl`: the card's `describes` role also covers な-adjective prenouns and ような, so it
    is cut to verbs and い-adjectives. Precision 82.4% dev / 80.5% test, recall 48% / 48%. Adjacent `verb + noun` (the existing
    `noun-modification` pattern) already finds what a predicate right before a noun gives, so the parse adds little here.
  - *が in a subordinate clause* (L25) against gold `nsubj` of an `acl` / `advcl`: the predicate must describe a noun or be a condition or a
    because / when / although / even-if clause (not けど / が "but", which UD calls coordination). Precision 90.2% dev (51 hits) / 86.4%
    test (59 hits), recall 36% / 31%: below the bar on test, on a sample too small to call, and it would miss two thirds.
  - *は…が adjective* has no gold data (象は鼻が長い is a double subject; UD does not mark it), so it stays out rather than get a rule
    written from memory.
  Both are worth asking again when attachment improves (6.6); the eval is the measure. (A graph attacher did not improve it,
  13 November 2026, 6.6: these stay unbuilt until new information, such as a bunsetsu treebank, is available.) A parse-only pattern also needs `findPattern`
  to be given the phrases, an exemption in the "found in its own example" test, and a way to keep it off the phone's list.
- **Reader (closed 13 November 2026, none built):** context readings were dropped (6.5: UniDic's reading is right less often
  than the dictionary's); "Could also be" is already ordered by the analysis (the lemma and reading ranking, 6.3); `kindLabel` is
  the phone's breakdown screen, which has no `pos`.
- **Local AI prompt** (`reader/src/ai/translate.ts`): send the real structure. Done, see 6.6; `EXAMPLE_PROMPT` stays.

### 6.8 Where the work goes, risks, verification

- Shared code; KanjiApp never imports from `reader/`.
- **New files:** `utils/parse/{lattice,dependency,features}.ts`, `services/db/morph.ts`, `scripts/etl/unidic.js`,
  `scripts/parser/{fetch,train,evaluate}.js`. Findings go in this section.
- **Changed files:** `utils/sentence.ts`, `services/db/breakdown.ts`, `utils/grammarPatterns.ts`,
  `utils/sentenceCard.ts`, `components/SentencePieces.tsx`, `services/db/prepare.ts`, `scripts/etl/database.js`,
  `scripts/seed-kanji.js`.
- **CLAUDE.md:** item 2: the new tables; item 4: the data sources, UniDic and UD Japanese-GSD; item 13: "no ML"
  becomes "dictionary costs and a learned linear dependency model, no neural nets, trained on the PC".
- **Licences:** UniDic (BSD option); UD Japanese-GSD (CC BY-SA 4.0); both credited here and under Sources on Onigi Reader's Data page (the
  phone has neither, so its Settings credits the dictionary sources only).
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

## 7. Spoken lines (plan)

Status: planned 13 November 2026; Q7 and Q8 built 16 November 2026 (7.4, 7.5), Q9 and Q12 built 18 November 2026 (7.6,
7.9), the pure halves of Q10 and Q11 built the same day (7.7, 7.8), and the reader parts of Q10 and Q11 too (7.7, 7.8), so the track is built, awaiting the learner's review. Steps Q7–Q12 continue the quality track of section 1. Each is its own
session (`.\scripts\session.ps1 q7` … `q12`) and its own commit, in this order. A step that misses its gate stops
and writes down why, as the attacher trials did (6.6).

### 7.1 Why

Every score so far comes from written text: the Tanaka corpus, UD Japanese-GSD and PUD. The attacher has stopped near 88%
after four attempts (6.6), and subtitle and lyric lines are two to four phrases long, so attachment is rarely what goes
wrong there. A probe of spoken-style lines (7.2) put the errors in spoken forms and in the card's labels. So the effort
moves there, and the reader gets four things it lacks: a worklist taken from what is actually watched, the whole sentence
across lines, the word sense that fits the line, and a count of the grammar met.

No free spoken gold data exists: UD Japanese-CEJC (everyday conversation, CC BY 4.0) ships without its text, which has to
be recovered from the CEJC corpus itself. So each step names its own gate from free data.

Not planned: more attacher work, morphology on the phone, anything more on the video than today's rows.

### 7.2 The probe (13 November 2026)

38 lines written for the probe (so they can be committed and pinned), run through the PC pipeline: `breakDownTexts` with
the analysis and the structure, then `sentenceCards(pieces, { phrases })`, as `structure.parser-eval.js` does. The names
database was not loaded, so 田中さん is not counted. It is a probe, not a measurement.

- The heads were right on every line.
- 5 lines split wrongly; about 10 more had a wrong label, type or note.
- The hybrid fixed らしい, すいません, わかんない (as a word) and ない = 無い in these lines.

| Line | What came out | Problem |
|---|---|---|
| そんなこと言ったって / 泣いたって笑ったって | 言 + っ (unknown) + たって; 泣いた + って (quote) | "even if" たって is not a verb ending |
| うるせえな | うる (unknown) + せえ | no rule for rough い-adjectives (すげえ, やべえ) |
| ええっ | ええ + っ (unknown) | small っ for emphasis (2) |
| きみがいないよるをこえて | よる not read as 夜; labels "verb" | all-kana, the known limit (2) |
| さっぱりわかんない | note "usually comes with a negative, and there is none here" | 分かんない is a dictionary word, so its negative is not seen |
| 先輩に見られたくなかったから隠れてた | type "A wish" | a たい inside a から clause sets the type |
| こんなとこで何してんの / 僕らは何を探してたんだろう | type "A statement" | no ？, so a question and a wondering are missed |
| 帰ったら電話するって伝えといて | type "A statement"; 電話するって "topic (casual)" | a て-form request; a quote before 伝える |
| わけじゃないんだからね | から "from" | "because" |
| マジでやばいって / わかってるって | って "quote: (someone) says"; マジで "and then" | insisting って; an adverb |
| 別に, 早く, ほんとに | "predicate" | adverbs |
| 明日休みだって | "ends the sentence" | hearsay だって |
| 食べたいなら, 来るとは, 言ってんのか, やるしか | "verb" | the particle's link is not named |
| 見たことないやつだな | no grammar point | 〜たことがある with が dropped |

The lines, to run again and to pin as they get fixed:

```
お前、何やってんだよ！
そんなこと言ったって、しょうがないじゃん。
行かなきゃいけないって言ってたでしょ。
あいつが来るとは思わなかった。
別にあんたのためにやったわけじゃないんだからね。
ちょっと待ってくれない？
俺が行くから、お前はここで待ってろ。
食べたいなら食べればいいのに。
昨日言ってた店、もう閉まっちゃったらしいよ。
知らねえよ、そんなの。
どうしてもっと早く言ってくれなかったの？
先輩に見られたくなかったから隠れてた。
なんか変な音しなかった？
まさか、あの人が犯人だったなんて。
やっぱり無理かもしれない。
すいません、ちょっといいですか。
マジでやばいって。
それ、俺のじゃないけど。
見たことないやつだな。
帰ったら電話するって伝えといて。
あんなに練習したのに負けちゃった。
言わなくてもわかってるよ。
めっちゃおいしそう！
田中さんが言ってたんだけど、明日休みだって。
ケーキ食べた？
うるせえな、わかってるって。
何言ってんのかさっぱりわかんない。
やるしかねえだろ。
こんなとこで何してんの
きみがいないよるをこえて
君がいない夜を越えて
忘れられない言葉がある
泣いたって笑ったって明日は来る
届かぬ想いを抱きしめて
僕らは何を探してたんだろう
すごーい！ほんとにできたんだ！
ええっ、うそでしょ？
彼女が作ってくれた料理を全部食べてしまった弟は、母に怒られた。
```

### 7.3 What changes and what does not

The breakdown that exists is kept; these steps add to it.

- **Untouched**: the path search and its weights (`utils/sentence.ts`), the UniDic second opinion, the phrase parser and
  its trained weights, `morph.db`, `dict.db`, user.db, backups, sync and saved lines.
- **Q7 and Q8 add rules** to two tables that already grow this way (the deinflection rules and the card's labels). A line
  that is right today stays as it is: every pinned test still passes and `breakdown:eval` is not worse. Only lines that
  are wrong today come out differently, and every such change is listed and read before the step is committed.
- **Q9–Q12 are new**: new files, one optional field on a piece (`cut`), new rows in the reader. Without the analysis (the
  phone, the tests) the new field is absent.
- Pieces change in Q7, so check afterwards whether Narabekae's pool files need rebuilding (`npm run daily:narabekae`).

### 7.4 Q7: spoken forms (shared code, both apps) · Opus, medium

Files: `utils/deinflect.ts`, `utils/sentence.ts`; tests `deinflect.dictionary.test.js` (round trip),
`breakdown.integration.test.js`, `hybridBreakdown.integration.test.js`.

0. **Keep the probe as an eval**: the lines of 7.2 in a file beside `scripts/parser/__eval__/`, and a `spoken.parser-eval.js`
   that writes their pieces, parse, card labels, type and notes to `.etl-cache/spoken-eval.txt` (the pattern of
   `structure.parser-eval.js`). Run it before and after every step below.
1. **Past + って, "even if"** (言ったって, 泣いたって, 読んだって): a generated rule beside the たり rule in `buildRules`
   (`${past}って`), label `たって: even if … (casual ても)`, and the label in `CONDITION_STEPS` (`utils/sentenceCard.ts`).
   Read every Tanaka sentence whose split changes; where it is past + quoting って (行ったって言ってた), keep the split
   when the next piece is a verb of saying or thinking.
2. **Rough い-adjectives** (うるせえ, すげえ, やべえ, いてえ, 食いてえ): rules from え-row kana + え / ー / ぇ to あ-row + い
   and お-row + い, `outType: 'adj-i'`, label `えー: rough い`, worded with "(rough" so `sentenceType` already reads the
   line as rough. The ねえ rule stays first: negatives are recognised by its label (`NEGATIVE_STEPS`).
3. **んない for らない** (わかんない, つまんない): a rule `んない → らない`. Where JMdict has the contraction as its own
   word (分かんない), the reading through the rule must win so the card sees the negative; if ranking cannot do that
   safely, `isNegativePiece` takes a short list of such words. Pin さっぱりわかんない without the "there is none here" note.
4. **Emphasis** (2): a trailing small っ / ッ, ー or 〜 joins the piece before it and is shown as written (ええっ,
   そうだねー), never an unknown piece.

Gate: `npm run breakdown:eval` on the held-out sample not worse, with `HYBRID=off` and `HYBRID=2.1.2`; the lyrics eval's
unknown count not higher; the fixed probe lines pinned.

**Built 16 November 2026.** The probe is `scripts/parser/__eval__/spoken-lines.txt` (the 38 lines of 7.2 and 12 more for
emphasis and rough forms) and `spoken.parser-eval.js`, which writes `.etl-cache/spoken-eval.txt` (the phone's pieces, the
pieces with the analysis, the card's phrases, type, notes and points).

- **たって** (`TATTE` in `utils/deinflect.ts`): past + って, label `たって: even if … (casual ても)`, `even if …` in
  `CONDITION_STEPS`. The split stays past + って (`QUOTED_AFTER`, `utils/sentence.ts`, a filter on the candidates; the path
  search is untouched) at the end of the sentence (越えたって。, 書いたって？; a comma is not the end), before a verb of saying,
  thinking or hearing, before 感じ / こと / わけ / 本当 / ん, after ってば (言ったってば！), and before いる (並んでたっている is
  立っている in kana); spaces after it are skipped (取ったって 言ってた). A common word of its own that ends there wins
  (いたって = 至って, also inside はいたって when the text before it is kana).
- **Rough い-adjectives**: え-row kana + え / ー / ぇ back to あ-row or お-row + い (`せえ: an い-adjective (rough さい)`, one
  label per ending, so the note says which: うるせえ → せえ = rough さい). Not ね (the ねえ negative), not え (ええ "yes"), not
  もい (おめー is お前). みてえ is the rough みたい "like" (`みてえ: like (rough みたい)`; a result of type `any`, since みたい
  has no conjugation class). Kanji stems (凄え, 痛え) are not read: no kana to take the vowel from. A rough たい stands only
  as an adjective spelled with a kanji (冷てえ = 冷たい) or as "want to" right on a godan verb's stem (食いてえ, 帰りてえ): for
  ichidan verbs, する and 来る the stem + て is the て-form, so 助けてー！, やめてー, してー, 待っててー stay a request drawn
  out. The cost: 見てえ and 食べてえ are not read as "want to", and いてえ in kana stays いて + え (both as before).
- **んない** (`NNAI`): `んない → らない`, inflecting like ない, so わかんなかった and わかんねえ chain. It loses to a common word
  that is the text itself (なんなく = 難なく; つまんない stays the word "boring"); 分かんない is a less common word, so the
  rule's reading wins and the card sees the negative. あらない is never offered (ある's negative is ない: あんないい is
  あんな + いい).
- **Emphasis**: an unknown っ / ッ / ー after a word or grammar piece, before punctuation or the end, joins that piece as
  written (ええっ, すごいっ, 行くぞっ, ただいまー). Not a ー after katakana (ハリー, メアリー: the word's own long vowel). 〜 was
  already punctuation. The phone's ええっ stays え + えっ (no unknown piece to join).

Figures: held-out `breakdown:eval` unchanged with `HYBRID=off` (recall 91.8%, precision 82.7%) and `HYBRID=2.1.2` (92.6%,
85.3%); the lyrics eval has no Japanese unknown pieces before or after, and no lyric line changed; `card-parse` and
`grammar-flips` unchanged. Fixed in the probe: そんなこと言ったって, 泣いたって笑ったって, うるせえな (now rough), さっぱりわかんない
(the note now says さっぱり + negative ✓), ええっ (with the analysis).

Read by hand: the 1,071 non-held-out Tanaka sentences where a rule could fire, plain and with the analysis; 85 changed.
29 are past + って, all "even if" (どう考えたって, 行ったって意味はない, 説いたって無駄, 見たっていい, 抜いたって、別に…);
4 rough forms (すげー, すげえ, うぜー, みてえ); 6 んない (分かんない, わかんねー, なんとかなんない,
分かんなくなってきた), all right; 46 emphasis joined (離れてっ, 我慢できないっ, よっ, ぞっ, そっかー, でしょー). Still wrong, as before: ふっ (不), いたっ ("ouch",
read as いる), あいたたたー. No line is wrong in a new way. Not caught by the guard, and left: 私がいたって (= even if I
were there) keeps いた + って because 至って ends there; 言ったってば keeps its old split (言 + ったって + ば).

Pinned: `breakdown.integration.test.js` (the phone), `hybridBreakdown.integration.test.js` (with the analysis),
`sentenceCard.integration.test.js` (the たって label, the rough type, わかんない's negative), `deinflect.test.ts`.
Narabekae's pools rebuilt (`npm run daily:narabekae -- --analysis 2.1.2`): 見つけようとしたって無駄だ (したって is now one
piece) leaves N1–N4; N1 and N2 take another sentence in its place (still 1,500), N3 1,015 → 1,014, N4 357 → 356, N5 unchanged.

### 7.5 Q8: card rules for spoken lines (shared code) · Opus, medium

File: `utils/sentenceCard.ts` (the role branch of `sentenceStructure`, `LINKS`, `CASE`, `sentenceType`); tests
`sentenceCard.integration.test.js`.

- **Adverb forms**: a last step `Adverb (く)` or `に: adverb` gives the role `adverb` (早く, 別に, ほんとに).
- **から after だ / です / んだ or a ない-expression** is "because …", not "from".
- **って**: last in the sentence, "insisting, or passing on what was said"; before 言う / 伝える / 聞く / 思う, a quote;
  noun + だって at the end, "I heard …".
- **Links after a verb**: なら "if that is so", とは "that … (surprise)", のか "a question inside the sentence", しか.
- **A する-noun written with する** counts as a predicate (電話するって is a quoted verb, not a topic).
- **Questions without a mark**: a question word (the list in `utils/questions.ts`; not when か / も / でも follows it, as
  `NOBODY` already excludes) with a plain or の / んだ ending is a question; with だろう / でしょう / かな it is "wondering".
  Songs never have ？ and many subtitle lines don't.
- **Wish**: a たい inside a because-clause or a condition no longer makes the sentence a wish.
- **A て-form at the end** with a quote or a condition before it reads as a request in the type line, as its phrase label
  already says.
- **〜たことない** with が dropped is found as `koto-ga-aru`, if it holds on the corpus (found in its own example and in the
  corpus, as every pattern must be).

Gates:
- The question rule has real gold: Tanaka sentences with the final ？ / 。 taken off, the rule against whether ？ was
  there. Bar: 95% precision. A new `questions.parser-eval.js`.
- Everything else: `card-parse.parser-eval.js` (every 10th Tanaka sentence) extended to write every card's labels and
  type to a file; run before and after, the flips read by hand and written here.

**Built 16 November 2026** (`utils/sentenceCard.ts`; one detection key in `utils/grammarPatterns.ts`).

- **Adverbs**: a last step `Adverb (く)` or `に: adverb` with no particle is `adverb (how)` (早く, 別に, ほんとに, 急に, 確かに),
  not before 違い (ばかに違いない).
- **Because**: から after だ / です / んだ / のだ, or after a ない-expression (わけじゃないんだから), and だから / ですから / んだから
  as one piece after a noun (雨だから) are `because …` (`BECAUSE`, `COPULA_BEFORE_KARA`).
- **って**: last in the sentence, after a verb or a noun, `って at the end: insisting, or passing on what was said`
  (`QUOTE_AT_END`: わかってるって, かかるって, とられるんだって); noun + だって at the end `…, I heard (だって …)`; before a verb
  of saying it stays the quote.
- **Links after a verb** (`VERB_LINKS`): なら `if (that is so) …`, か inside the sentence `a question inside the sentence`,
  しか `nothing but … (with a negative: no choice but to …)`; とは by what follows: `not necessarily … (〜とは限らない)`,
  `that … (〜とは思わなかった: often a surprise)`, else `that … (とは: what is said or thought)`.
- **する-nouns written with する** (電話する, 感心する: the breakdown folds する into the noun) are predicates (`isPredicate`).
- **Two old bugs fixed on the way**: a verb + の + が was "but …" (the link was read before the の that makes the verb a
  noun: 聞くのが大好き is now `subject: the act of …`), and a particle word was a noun to describe (恐れるな was
  "describes な", すごいな likewise).
- **Questions without a mark**: でしょうか and かい said as words end a question (かい after a verb, an adjective or の, not
  after a noun); だろうか is `Wondering`, and after a negative neither changes the type (ではないだろうか "surely",
  いただけませんでしょうか a request). A question word (`utils/questions.ts` and kin: なぜ, なんで, どの, どちら, 何年 …)
  ending in の / んだ / だ, or the question word itself last (これ何), is a question; with だろう / でしょう / かな / かしら it
  is wondering. Not when it is followed by か later, a particle with も (誰にも, 何よりも, どちらとも), と / という / だって /
  とか / やら, a ても; nor 何十 / 何百, 何は, 何たる, 何から何まで, or なんで right after a noun (なので). A plain verb ending is
  not enough: on dev it gave 58% precision.
- **Wish**: a たい in a because-phrase or a condition does not make the sentence a wish (見られたくなかったから隠れてた,
  食べたいなら…).
- **Request**: a て-form at the end after a condition or a quote (帰ったら電話するって伝えといて).
- **〜たことない** with が dropped: `koto-ga-aru` gets `orSequence: ['@Past', 'こと|事', 'ある|有る|無い|ない|@Negative']`
  with `notAfter: ['たい']` (kana たいした splits as たい + した). In the corpus it finds 4 new lines, all right
  (聞いたことない, 乗ったことありますか), none lost; its own example and the corpus test still pass.

The question gold had to change: Tanaka ends most questions in か。, not ？ (2,056 sentences end in か。, 603 in ？), so
whether ？ was there says little. `questions.parser-eval.js` uses the English instead: one-sentence Tanaka lines, the final
mark taken off, "A question" against an English ending in "?" (wondering is listed, not scored: "I wonder …" has no "?").
Tuned on the odd ids (dev), measured once on the even ids (test):

| | precision | recall | new questions, right |
|---|---|---|---|
| dev, before | 98.5% | 59.2% | |
| dev, after | 98.2% | 67.1% | 112 / 116 (96.6%) |
| test, before | 98.8% | 61.7% | |
| test, after | 98.4% | 68.9% | 105 / 110 (95.5%) |

The 5 wrong on test: rhetorical (自画自賛してどうするの, ちんたら歩いてんだ), a mis-split あったかい ("warm"), one ということになる
でしょうか, and 何を考え込んじゃってるの (whose English has no "?"). No line read as a question before is lost.

Card labels (`card-parse.parser-eval.js` now writes every card's type, labels and notes, phone and PC, to
`.etl-cache/card-labels.txt`): 626 of the 5,155 sampled sentences change. The largest families: 290 (PC) / 244 (phone)
`predicate → adverb (how)`; 72 `ends the sentence → main verb` and 24–29 `(particle left out) → verb`, 15 `→ describes こと`
and the like (する-nouns); 35 `describes な → verb`; 23 `but … → subject: the act of …`; 9 と after a する-noun `when / if …`;
9 + 4 `a question inside the sentence`; 21 sentence types (11 question, 10 wondering), all right. Read by hand; the full list
with every sentence was given to the learner before the commit. Still wrong: 健康に有害 is "adverb (how)" (に: adverb is the
deinflection's reading; it was "predicate" before), and うるせえな's な stays "topic (は left out)".

### 7.6 Q9: lines the breakdown could not read (Onigi Reader) · Sonnet, high

The worklist for every later spoken round, from the learner's own watching.

- **`Piece.cut?: true`** (optional, with the analysis only): set beside `annotatePieces` (`utils/parse/roles.ts`) when a
  word piece starts or ends inside a UniDic morpheme, so the two analysers disagree about it.
- **`reader/src/overlay/unreadLines.ts`**, modelled on `wordTally.ts` (a pure `addTrack` and the storage around it): per
  source, the lines with a Japanese unknown piece (Latin text and names left out) or a `cut` piece, capped at about 500.
  Called in `readTrack` (`reader/src/overlay/track.ts`) beside `recordTrack`. Key `onigi-reader:unread` in
  `reader/src/data/pcStorage.ts` as `cache`: it is subtitle text, so never in the PC file.
- **Study → Data** (`reader/src/study/DataView.tsx`): "Lines the breakdown couldn't read: N · Download · Clear". The
  download is `watched-lines.txt`; dropped into `.etl-cache/`, `lyrics.parser-eval.js` reads `watched*.txt` as it reads
  `lyrics*.txt` and lists what is unknown, most frequent first.
- **Word popup**: for a `cut` piece, one quiet line above "Could also be": "The split here is uncertain."
- **Sentence card** (`reader/src/overlay/LineCard.tsx`): a small "Looks wrong" button adds the line to the same list.

Gate: unit tests like `wordTally.test.ts`; `pcStorage.test.ts`; the e2e (`ONLY=player`) shows the count after a track.

**Built 18 November 2026** (tests `utils/parse/__tests__/roles.test.ts`, `reader/src/overlay/__tests__/unreadLines.test.ts`;
the e2e was not run, the learner looks in their own Chrome).

- **`cut`**: `annotatePieces` sets it on a `word` piece whose start falls inside a UniDic morpheme, or whose last character
  is in a morpheme that goes on past the piece (`isCut`, `utils/parse/roles.ts`). Punctuation, unknown and grammar pieces
  never get it; without the analysis nothing changes. On the 165 lyric lines in `.etl-cache/lyrics*.txt` six words are
  cut (ながら, 迷い, 込んだ, 晴れ, 泳ぎ, 回る), so the list stays short.
- **`unreadLines.ts`**: per source `{ found, marked }`. `found` is replaced whenever the track is read again; `marked` (the
  "Looks wrong" lines) stays until Clear. A line counts when it has an `unknown` piece with Japanese in it and no `name`
  (English words in a song, names: left out) or a `cut` word. Capped at `UNREAD_MAX_LINES` (500) lines in all, the oldest
  source dropped first. Stored in `chrome.storage.local` (`onigi-reader:unread`, `cache` in `pcStorage.ts`, so never in the
  PC file). `readTrack` calls `recordUnread` beside `recordTrack`, so only tracks with a video or song id are counted;
  a marked line from a page with no id goes under the source `other`.
- **Study → Data** (`UnreadLinesSection.tsx`): the count, Download and Clear. `watched-lines.txt` is one line each, lines
  you marked first, then the ones met in more than one source. `lyrics.parser-eval.js` reads `watched*.txt` with
  `lyrics*.txt`, and now also lists the `cut` words after the unknown pieces.
- **Word popup**: Study's word page (`BreakdownView.tsx`, where "Could also be" is) says "The split here is uncertain." for
  a `cut` piece. The overlay's popups have no such list, so they say nothing.
- **Sentence card** (`LineCard.tsx`, on the video panels and the lyrics panel): a quiet "Looks wrong" button at its foot
  adds the line to `marked`, and says "Added to the list".

### 7.7 Q10: the whole sentence across lines (pure code shared, UI in Onigi Reader) · Opus, medium

A lyric line or a Netflix cue is often half a sentence: 君がいない夜を越えて is labelled "a casual request, or left open".

- **`utils/lineJoin.ts`** (pure, shared):
  - `continuesAfter(pieces)`: the line is clearly unfinished: it ends in a て-form, a ます-stem, たり, a condition step,
    a case or linking particle, or 、. Never after 。！？ or a final particle.
  - `sentenceRange(lines, cues, index)`: the lines around `index` that make one sentence, at most 3, with a limit on the
    time between cues.
- **Gate, free gold** (`line-join.parser-eval.js`): Tanaka sentences cut at an inner comma or connector. First halves
  must read "continues"; whole sentences must not. Bar: 98% precision, because a wrong join is worse than a miss.
- **Reader**: a hook in `reader/src/overlay/` used by `Panel.tsx` and `reader/src/lyrics/LyricsPanel.tsx`. When the open
  card's line is in a range the card says "Part of a longer sentence · Show the whole sentence", then breaks the joined
  text down through the same `breakdown` call and cache and shows that card, the line breaks marked. Check first how the
  breakdown takes the join (nothing after 、, else a full-width space). The English lines are joined too;
  `useAiTranslation` works unchanged on the joined line.
- **Lyrics** also get "＋ previous line" and "＋ next line" on the card: a line that ends in a plain verb before the next
  line's noun (君がいない / 夜を越えて) cannot be known by its form.
- Saved and mined lines stay single lines: no data change.

**Pure half built 18 November 2026** (`utils/lineJoin.ts`, tests in `utils/__tests__/lineJoin.test.ts`); the reader's
part followed on 18 November 2026, after P9 (below, "Reader part built").

- `continuesAfter(pieces)` looks at the last piece (trailing spaces skipped): 、 or a step in `OPEN_STEPS` (て-form,
  で, ます-stem, たり, たら, ば, なら, ても, たって, ながら, ずに), the copula なら, a particle in `OPEN_PARTICLES` (the case
  particles, ので, でも, けれども …) or そして, それから, しかし, つまり. Left out because a speaker ends on them: けど, から,
  のに, し, って, the final and adverbial particles. Three readings of the piece before (`particleEnds`): が after a
  predicate or a copula is the softening "but" (行きたいのですが), で after a negative is the request ないで, に after
  だろう or a volitional is "if only". A lengthened ending (助けてー) is said whole.
- `sentenceRange(lines, cues, index)` takes `{ pieces } | null` lines and `{ startMs, endMs }` cues (a subtitle `Cue` and
  a `LyricLine` both fit): earlier lines first, then later ones, `MAX_JOINED_LINES` 3, `MAX_GAP_MS` 2000 from one cue's
  end to the next one's start; a line not broken down yet stops it.
- `joinLines(texts)`: nothing after 、, else a full-width space.
- **Gate** (`line-join.parser-eval.js`, in `npm run parser:eval`; needs only dict.db and the corpus): the corpus
  sentences of the held-out sample (`EVAL_EVERY`, offset 0; tuned on offset 25 with `SAMPLE=dev`), one sentence each,
  the final mark taken off. A first half is cut at the first inner comma (the comma taken off, as a lyric has none),
  else after the first connector by the eval's own list; each half is broken down on its own. Held-out: 2,885 sentences,
  416 comma and 868 connector cuts; **precision 98.5%** (15 whole sentences read as continuing, 0.5%); recall 77.3%
  (comma 54.6%, connector 88.1%). Dev: 98.9%, 79.2%. The first try (no `particleEnds`) was 97.7% on dev, 11 of its 26
  misses the softening が. Most comma misses end in a plain word (昨日、, 彼が来た時、): no form tells.
- **Joining**, against the sentence as written: a full-width space where the comma was gives the same pieces in 100% of
  the comma cuts (a space is punctuation, as 、 is); running on with nothing changes 3.6% (子供の頃 becomes one word). After
  a connector the space keeps the split in 99.7% and the word ids in 98.5% (the corpus pairs do not reach across a mark,
  so a sense can change: つく). So the plan's rule holds.
- **Limit**: the corpus is written text. A bare て-request (待って, 伝えといて) has the form of half a sentence and reads as
  continuing; of the 56 spoken probe lines (marks off) 4 read as continuing, 3 of them real halves of songs. Subtitles
  without 。 will show the offer on some requests, so the reader keeps it an offer ("Show the whole sentence"), never an
  automatic join.

**Reader part built 18 November 2026** (after P9), for the learner's try:

- `reader/src/overlay/lineJoin.ts` (pure, tested in `__tests__/lineJoin.test.ts`): `joinRange` is `sentenceRange` plus
  the lines added by hand, one at a time while they are broken down, never past `MAX_JOINED_LINES` (a line added by
  hand needs no form and no short gap); `canExtend`; `joinedEnglish` joins each line's English, a repeat once (a
  subtitle's English often spans two cues), and is null when a line has none, so half an English is never shown as the
  sentence's: the card then offers the AI's translation of the joined line (`useAiTranslation`, unchanged, keyed by the
  joined text).
- `reader/src/overlay/useLineJoin.ts`: the hook for the open card (the panel's `explained` line), used by `Panel.tsx`
  (cues) and `LyricsPanel.tsx` (the song's lines, with `byHand`). The learner's choice belongs to the open line and
  goes when another card opens. The joined text (`joinLines`) is broken down by `breakDownText` (`track.ts`): the same
  `breakdown` call and cache as the track. A file's own readings (`cue.ruby`) are not applied to the joined text.
- `LineCard` takes `join`: a quiet first row, "Part of a longer sentence · Show the whole sentence"; once shown, the
  joined lines with ／ where each line ends, "The whole sentence, N lines · Just this line", and the joined line's card
  (type, English, phrases, notes, grammar) in place of the line's. A song's card also has "＋ previous line" / "＋ next
  line", also on a line nothing joins; adding a line shows the whole sentence at once. "Looks wrong" keeps the line
  itself, never the joined text. Nothing on the video changes. Saved and mined lines stay single lines.

### 7.8 Q11: the sense that fits this line (pure code shared, UI in Onigi Reader) · Opus, medium

The popup shows a word's first senses whatever the line means.

- **`utils/senseMatch.ts`** (pure): `matchSense(senses, english)` compares each sense's gloss words with the line's
  English (lower case, stop words out, light stemming) and returns a sense only when it clearly beats the others.
- **Gate, free gold**: the Tanaka index names the sense for some words (`[01]` in its B lines; check how many) and has
  each sentence's English. On held-out sentences: at least 90% right when it answers; coverage reported. Under the bar,
  the step stops there.
- **Popup** (`reader/src/overlay/Overlay.tsx`): the matched sense first, marked "fits this line's English". Only with
  the video's own English track, never the AI's translation.

**Pure half built 18 November 2026** (`utils/senseMatch.ts`, tests in `utils/__tests__/senseMatch.test.ts`); the popup's
part came after P9 (below).

- `matchSense(senses, english, others?)` takes a word's `Sense[]` as the popup has them (`word.senses`; only `glosses`
  and, when there, `pos` are read) and gives a sense index or null. Gloss words are lower-cased, stop words and the light
  verbs (make, get, take, give, go, come, put, set, let, keep) taken out, stemmed lightly (endings off, a few irregular
  forms, cut to 6 letters so "satisfied" meets "satisfaction"). A gloss word counts only for the one sense that has it;
  words in brackets count half; the best sense needs 1 and a lead of 1. Never for particles, auxiliaries, copulas and
  conjunctions (the first sense's `pos`), and glosses that explain ("indicates …", "used to …") never match.
  `others`, the senses of the line's other words, take their English words out first (いつもテレビばかり: "always" is
  いつも's); one argument more than planned, and the one that lifted precision most.
- **Gold**: the corpus's B lines mark 232,164 words with a sense number (`[01]`, always one), in 147,836 indexed
  sentences; 85% are `[01]`. Found as the ETL finds a headword (the reading or `(#ent_seq)` in brackets, one entry
  only), the n-th sense is index n − 1 of what dict.db stores. dict.db keeps no sense numbers: it drops senses whose
  `stagk` / `stagr` exclude the spelling and keeps at most 6 (`MAX_SENSES`, `scripts/etl/jmdict.js`), so for an entry
  with restricted senses the index can be off; JMdict is not in `.etl-cache/` to count those. Left out: one stored
  sense, a number past the stored ones, no entry or several.
- **Gate** (`sense-match.parser-eval.js`, in `npm run parser:eval`; dict.db and the corpus): held-out (`EVAL_EVERY`,
  offset 0), 2,957 sentences, 4,709 marked words, 3,931 kept. **Precision 91.3%** (822 of 900), coverage 22.9%;
  always the first sense is right on 84.4% of the kept words and 81.6% of the answered ones. Split: naming the first
  sense, 98.8% (678 / 686); putting a later sense first, 67.3% (144 / 214). Tuned on dev (offset 25, `SAMPLE=dev`):
  first try 87.8%; particles and explaining glosses out 89.5%; light verbs and 6-letter stems 90.5%; the other words
  91.6% (coverage 24.0%, later senses 66.0%).
- **The gold leans to `[01]`**: of dev's 64 misses that put a later sense first, read by hand, about 45 give the sense
  the English shows and the index's number does not (話 "story", 約束 "appointment", 開く "be held", ここ "the past
  ten years", 一番 "best", 時間 "hours"), about 12 are wrong (山 from "high", 近く "close at hand", 回る, 敵) and the rest
  could be either. So the later-sense figure understates; it is still the weak part, and the popup should mark the
  sense ("fits this line's English") rather than hide the others.

**Reader part built 18 November 2026** (after P9), for the learner's try:

- `reader/src/overlay/senseFit.ts` (pure, tested in `__tests__/senseFit.test.ts`): `fittingSense(pieces, i, english)`
  calls `matchSense` with the line's other words (another entry's) as `others`, as the gate measured it; `sensesInOrder`
  puts the matched sense first, even one past the three the popup lists, and the rest in the dictionary's order.
- The word popup (`Popup` in `Overlay.tsx`, so also the lyrics panel's and the any-page card's) marks it "· fits this
  line's English", quiet grey after the glosses; nothing is hidden, and nothing on the video changes.
- The English is the cue's own (`english[cue]`: the video's English track, or the song's own translation), and only while
  the English line is shown (English: on), as everywhere else the English shows. Never the AI's translation (✦): it is
  kept apart (`ai/kept.ts`) and never reaches `english`. A joined sentence (7.7) does not change it: the word's own
  line's English is used, since the gate measured one sentence's English against that sentence's words.

### 7.9 Q12: grammar met in your videos (Onigi Reader) · Sonnet, high

- **`reader/src/overlay/grammarTally.ts`**, as `wordTally.ts`: per pattern id and source, the lines it came up in, from
  `linePatterns` (`reader/src/overlay/GrammarCard.tsx`) after `readTrack`, in idle chunks; time a 500-line track first.
  Opens of a refresher are counted as `lookups.ts` counts popups.
- Key `onigi-reader:grammarTally` in `pcStorage.ts` as `history`, merged in `reader/src/data/pcFile.ts` as the word
  tally is.
- **Study → Grammar** (`reader/src/study/grammar/GrammarView.tsx`): an order "From your videos": times met, times
  opened, beside the N level and the Minna no Nihongo lesson. The overlay's quiet grammar row is unchanged.

**Built 18 November 2026** (`reader/src/overlay/grammarTally.ts`, tests `grammarTally.test.ts` and
`grammarTally.integration.test.ts` beside it, merge tests in `reader/src/data/__tests__/pcFile.test.ts`).

- **Timing**: `linePatterns` over 500 subtitle-sized corpus lines (6 to 30 characters, broken down first) takes about
  70 ms in one go (0.14 ms a line, 98 of the 126 patterns found), so a 1,500-line episode is about 0.2 s. It is still done
  in idle slices (`countTrack`: 8 ms of work, then `requestIdleCallback`, `setTimeout` where there is none), so nothing
  holds the video; 500 lines take about 9 slices. The integration test fails only on a gross slowdown (2 s).
- **Data**: key `onigi-reader:grammarTally`, `history` in `pcStorage.ts`, one value per pattern id,
  `{ met: { "site:video id": lines }, opened, at }`. A track counted again replaces its own counts, as the word tally does.
  Opens are counted in `GrammarCard` itself (`compact`, the overlay's refresher: video, transcript, lyrics, any page), one
  open per pattern a minute (`GRAMMAR_OPEN_GAP_MS`), as `lookups.ts` counts popups; the Study page's own pattern pane is
  not an open. Counts and opens go through one write queue per page. Caps: 30 sources a pattern, 1,000 patterns.
- **Where it is counted**: `readTrack` (`overlay/track.ts`) hands the lines and `linePatterns` to `recordGrammarTrack`
  after the knowledge is in, beside `recordTrack`. `grammarTally.ts` takes `linePatterns` as an argument, so it imports
  no UI (and `GrammarCard` imports the tally, not the other way round). The only edit to `GrammarCard.tsx` is the effect
  that records the open.
- **PC file**: part `grammarTally` (`pcFile.ts`): per pattern the larger count per source, the larger `opened` and the later
  `at`; damaged entries are dropped when it is read; commutative and idempotent, and loading a file twice writes nothing
  (tested like the word tally).
- **Study → Grammar → Patterns**: a switch "By topic · From your videos" above the level chips. From your videos is a flat
  list, the most met first, then the most opened: the title with "met 12 · opened 2" beside it, then "N4 · MNN 14" and the
  meaning. The N chips and the search still apply, ↑ / ↓ walk it. Nothing met or opened yet: a quiet line ("Nothing here
  yet. Patterns appear as the overlay reads the videos and songs you watch, and when you open one from a line's grammar
  row."), no table. The default stays By topic.
- **Look at**: Grammar in dark at 2560 × 1440 (`reader/.e2e/review/q12-before`, `q12-after`); with real data, watch a
  video with the overlay on, open a grammar row's refresher, and see the order fill.

### 7.10 At the end of each step

- The step's figures and flips go into its part of this section; reader features into pc-reader.md (the word popup, the
  panel, songs); the step moves from Next to Built in work-plan.md; things to see by hand go into `testing-checklist.md`;
  CLAUDE.md items 13 and 18 get a line where a rule is new.
- Q7 and Q8 are shared code: KanjiApp's next IPA carries them, with its version bump. Onigi Reader goes to 0.10.0 after
  Q9.
- Checks: the usual ones (work-plan.md 1). Q7 and Q8: `npm run breakdown:eval` before and after (`SAMPLE=heldout`,
  `HYBRID=off` and `2.1.2`) and `npm run parser:eval`. Q9–Q12: the reader's tests, type check and lint, then in `reader/`
  `npm run build` and `npm run e2e`.
- By hand, with the learner: one Netflix episode, one YouTube video and one Apple Music song. Open cards from the
  families of 7.2, use "Show the whole sentence" on a split cue and on a lyric, look for the marked sense in a popup,
  and download the unread lines after watching.
