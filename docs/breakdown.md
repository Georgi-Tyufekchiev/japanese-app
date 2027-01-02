# The sentence breakdown and the sentence card

Shared by both apps: KanjiApp's Words → Breakdown and every line Onigi Reader shows (subtitles, lyrics, pages, texts) go
through the same code.
- **No ML**: the breakdown scores every split against the dictionary and undoes conjugations by rules, and the sentence
  card is built from rules over its pieces.
- **The PC adds** a morphological second opinion and a learned phrase parser (6), plus reader features for spoken lines
  (7).
- **The only AI** is optional, on the PC, and only translates (5).

docs/rules.md 13 has the rules for changing it.

## 1. Overview

- **Code**:
  - `utils/sentence.ts`: the path search.
  - `utils/deinflect.ts`: rules generated from `utils/conjugation.ts`.
  - `utils/grammar.ts`: the grammar table.
  - `services/db/breakdown.ts`: `breakDownTexts`, every line of a track in one dictionary query.
  - `utils/readingHints.ts`.
  - The card: `utils/sentenceCard.ts` and `utils/formEnglish.ts`.
- **Tuning**:
  - Keep `breakdown.integration.test.js`, `deinflect.dictionary.test.js` and `sentenceCard.integration.test.js` passing.
  - Compare `npm run breakdown:eval` before and after (3). Its held-out sample (every 50th sentence, `EVAL_EVERY`) is
    never used to learn `word_bigrams`.
  - With the PC's analysis, also run `npm run parser:eval` (6, 7).
  - After a dictionary rebuild, run `npm run breakdown:snapshot -- <out.json>` before and after, and read
    `npm run breakdown:diff -- <before.json> <after.json>` (how real lines break down) as well as `npm run db:diff`.
- **Speed**: about 2.5 ms a sentence on the PC (about 4 ms with the analysis), so a 500-line episode takes about a second.
  Onigi Reader also caches each batch's breakdown (pc-reader.md 6.5).

**How it got here**, each step measured:

| Step | What | Result |
|---|---|---|
| Q1 | Measure against the Tanaka corpus' word index (`breakdown:eval`) | the baseline (3) |
| Q2 | Less common words, kana-written words | recall 89.2 → 91.0%, precision 78.2 → 82.2% |
| Q3 | Context from the corpus (word bigram PMI) | complete sentences 52.2 → 54.3% |
| Q4 | Spoken Japanese: contractions, endings, song Japanese (2) | pinned in `breakdown.integration.test.js` |
| Q5 | The sentence card (4) | `utils/sentenceCard.ts`, `utils/formEnglish.ts` |
| Q6 | The local AI translating lines without English (5) | PC only |
| Phase 0–3 | The PC's UniDic second opinion and phrase parser (6) | precision 82.7 → 85.3% on the PC |
| Q7, Q8 | Spoken forms and card rules for spoken lines (7.4, 7.5) | both apps |
| Q9–Q12 | Unread lines, whole sentences, the fitting sense, grammar met (7.6–7.9) | PC only |

Today's numbers (2,957 held-out sentences):

| | Recall | Precision | Complete sentences |
|---|---|---|---|
| The phone | 92.1% | 83.6% | 56.5% |
| The PC, with the analysis | 92.8% | 85.8% | 59.2% |

## 2. Spoken Japanese and subtitles

Subtitles and lyrics are spoken Japanese, and the breakdown was tuned on written text. These rules are shared code, so
both apps have them:

- **Spoken contractions** (`utils/deinflect.ts` rules and the grammar table), each with a round-trip test:
  - てる / てた (ている), とく (ておく), ちゃう / じゃう / ちまう (てしまう)
  - なきゃ / なくちゃ, んだ / んです (のだ), ねえ / ねー for ない (知らねえ)
  - ちゃ (ては), っす, じゃん, かな, っけ, って (quotative)
  - The forms of 7.4: past + って "even if", rough い-adjectives, んない, emphasis.
- **Names**:
  - On the phone, a name splits into single kanji or rare words (田|中|さん), unless a reading in the text makes it one
    piece.
  - Onigi Reader has people's names from JMnedict (pc-sources.md V11).
- **Readings from the file** (`reader/src/subtitles/hints.ts` over `utils/readingHints.ts`):
  - A reading the subtitles give (漢字(かんじ), Netflix's ruby) wins over the breakdown's.
  - Over one word it becomes the furigana, or picks the alternative read that way.
  - Over several pieces they become one piece outside the dictionary, read as the file says (鬼塚(おにづか)さん).
- **Song Japanese** (pc-reader.md 4.6):
  - Sung readings in brackets (運命[さだめ], 行[ゆ]く, 本気[マジ]) become reading hints. Only kana counts, so
    君[Chorus] is a note.
  - A hint that differs from the dictionary is kept on the piece (`sung`), and the card says so. For song lines,
    `sentenceCards(pieces, { song: true })` also notes that songs read kanji freely.
  - Poetic forms have rules: ゆく, ～ぬ (せぬ, こぬ), ～ず. Fragments stay fragments.
- **All-kana lines** (children's shows, auto-generated captions) split less reliably: there are no kanji to anchor the
  words. This is a known limit.

## 3. Measuring and learning from the corpus

**The answer key.** (The stored sentences now come from Tatoeba's current text, but the index below stays Tanaka's: the
answer key, `usage` and `word_bigrams` are counted from it alone; docs/tatoeba.md 4.) The Tanaka corpus indexes the words of each of its 147,836 sentences (its B lines: the dictionary
form, sometimes the JMdict entry, and the form in the sentence). `npm run breakdown:eval` runs the breakdown over a fixed
held-out sample and prints:
- recall (corpus words the breakdown found, with helpers folded into a conjugated word counted as found);
- precision (breakdown words the corpus agrees with);
- complete sentences (every word found);
- corpus readings right;
- the most frequent disagreements.

The corpus and the breakdown split differently by convention. The corpus keeps set phrases (頭がいい) and separates
helpers. So the eval measures agreement with the index, not correctness, and 100% is out of reach: compare runs, not
absolute numbers.

**The first measurement** (Q1, 26 October 2026): recall 85.0% (89.5% with helpers folded), precision 78.6%, complete
sentences 45.2%. About 15 of 40 disagreements sampled were real mistakes, with three causes:
1. Less common words left out (ペンキ, 渋々, 善人). This was the largest cause.
2. Kana-written words split into kanji words by reading (そのあいだ → あい 藍).
3. One spelling with two words (すった: 吸う or 擦る). This was the rarest.

**What fixed them** (Q2, Q4, in `utils/sentence.ts`, `services/db/breakdown.ts`, `utils/deinflect.ts`, `utils/grammar.ts`):
- Less common words and other spellings from `word_forms` (嘘 for うそ, ダメ for 駄目) take part a little behind common
  words (`UNCOMMON_WEIGHT`), and only where common words and grammar pieces can't tile the same text. 読み終わる stays
  読み + 終わる, while 善人, 世間体 and ペンキ are words. A compound verb that is exactly its two parts is the exception
  (7.4, 撃ち抜く).
- A single kana is never a kanji word by its reading (ら is not 等), except prefixes and suffixes (お as 御).
- Spoken forms (てん, ちゃ, ちゃダメ, ねえ, てゆく) and endings (じゃん, じゃないか, ぞ, ぜ, さ, よな, っけ, っす, もん, だって)
  are in the grammar table.
- Kana descriptive words (しっとり, ありきたり, バレバレ; about 2,200) are in dict.db (`isKanaDescriptive`,
  `scripts/etl/jmdict.js`).
- Three or more plain katakana that are no dictionary word are looked up as hiragana when nothing matches as written
  (トキメキ → ときめく, `stylisedKana`).

**Context** (Q3): the ETL counts which word follows which over the corpus' indexed sentences and stores each pair's PMI
in `word_bigrams` (72,447 pairs).
- The path search (Viterbi) adds `CONTEXT_WEIGHT` (0.3) × PMI between neighbours, and tries up to 3 words per span
  (`MATCHES_PER_SPAN`).
- Raw counts made it worse (they reward splitting next to frequent particles); PMI helped.
- Limits: the corpus is written, translated Japanese, and it indexes some phrases as one word (その間).

**Kana written for kanji** (30 November 2026, dictionary schema 10): kana text read as a word normally written in kanji
was always a weak match (× 0.3, × 0.15 unused), unless JMdict says "usually kana" (`uk`). Many words the corpus mostly
writes in kana have no `uk`, so 雨がやんだら was や + んだ + ら, かまいませんか か + ま + いません, きれい 切る + いる.
- The ETL counts `words.kana_usage` (`countCorpus`, `scripts/etl/sentences.js`): of a kanji word's uses in the index,
  those written without kanji, over every sentence but the held-out ones. Its own reading (not another reading of the
  entry: 内 as ない stays weak) is lifted towards a full match by that share: weight `w + (1 − w) × kanaShare`,
  `kanaShare = kana_usage / (usage + 5)` (`KANA_SHARE_PRIOR`; 2–20 made no difference). 止む 0.57, 構う 0.68, 綺麗 0.88,
  入る (はいる) 0.06.
- `usage` is now counted per entry: a headword that is a spelling of the entry kept as no word of its own counts for the
  entry's word. The index writes 綺麗 as 奇麗, so 綺麗 had `usage` 0 (now 234); 412 words changed, most by one or two.
- breakdown:eval: recall 92.3 → 92.5%, precision 83.9 → 84.5%, complete sentences 57.1 → 58.3% (the kana share alone
  gave most of it, per-entry usage +0.1 / +0.2). Half the lift (× 0.5, × 0.7) or the share squared did worse. Card
  labels: 92 of 7,111 sentences changed, mostly helpers joined (すんでいた, ぬれていた, ズボンをはいた, きなさい, ご利益);
  a few got worse (情熱はさめない → はさめない 挟む, both verbs mostly kana: the longer span wins).
- ほうがいい in kana is now the set phrase 方がいい, as the corpus indexes it (the pattern 〜ほうがいい finds both).

## 4. The sentence card

A breakdown is a list of pieces: each word with its dictionary form, meaning and conjugation steps. The sentence card
explains the sentence as a tutor would:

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

| Part | Made by |
|---|---|
| **Deconstruction** | Code: pieces grouped into phrases (a content word with its particles and helpers); each phrase's role from its particle; what modifies what (a clause before a noun describes it); connectors; the sentence-final tone. With the PC's parse, what a phrase describes is its real head (6.6) |
| **Forms in English** | Code: conjugation steps turned into English from templates (potential + negative + past → "couldn't …"), combined with the word's gloss: 食べられなかった → "couldn't eat" |
| **Notes** | Code: politeness, casual contractions, an unsaid subject, adverbs with a fixed partner (`ADVERB_PARTNERS`, checking that the negative is there), the transitive / intransitive partner, counters, the grammar patterns found (linked) |
| **Meaning** | Code: what the sentence does (a question, a request, an apology, thanks, an invitation, a prohibition, plus politeness) and up to 3 grammar points (`sentencePoints`) |
| **Translation** | The video's English line at the same time; else the Tanaka corpus' English if the sentence is in it; else the local AI on the PC (5), marked ✦ |

- Pure, shared code, so **KanjiApp's breakdown screen has the same card** without the AI's translation.
- Pinned in `sentenceCard.integration.test.js` (about 50 sentences with their phrases, roles, arrows and notes).
- Spoken Japanese is loose. A phrase without a particle gets the role "?" rather than a guess, and the label "(particle left out)" or "topic (は left out)" only for one standalone noun in a spoken line before a verb, adjective or pause (`droppedParticleLabel`; parts of a compound, prefixes, numbers, time nouns and する-nouns get none), and a predicate said first
  is marked "turned around (said first)".
- No translation on the phone. The phone shows a saved line's English (the video's, or the PC AI's with ✦).

## 5. The local AI on the PC

**The AI translates, and nothing else** (`reader/src/ai/`). Models of a size this PC runs translate well but invent
grammar when asked to explain (5.1), and the learner wants natural English. So:

- **One job**: a natural English line (`translation`, at most 200 characters) for a line with no English of its own.
  Meaning, notes and grammar stay code (4).
- **Same input, same output**: temperature 0, a fixed seed, one model named in Settings, one fixed prompt
  (`PROMPT_VERSION`), and a JSON schema Ollama enforces (`format`).
- **Grounded**: `translationPrompt` (`reader/src/ai/translate.ts`, tested in `prompt.integration.test.ts`) gives the
  model the line, the code-made card (type, phrases with their heads, notes) and each word's dictionary senses, after one
  worked example.
- **With its context, where the caller passes it** (`context.ts`): the title, up to two lines before and one after, cut
  short, quoted and marked as not to be translated. It is page text: data, never instructions. Japanese leaves the
  subject unsaid, so the prompt asks the model to keep it open where nothing shows who is meant. "Translate N lines"
  and the line cards must build it the same way (`contextAt`), or a card won't find the batch's answer.
- **Checked** (`usableTranslation`, `checks.ts`, shared with songs): refused are an answer that isn't JSON or was cut off,
  is empty, too long or holds Japanese, markup, a note or a refusal; other yen, percentages or hours than the line's; a
  ません line with no "not"; and, with context, more sentences than the line can hold. A refused answer is asked once
  more in other words, then the card says so. Passing never certifies the meaning.
  Plain negatives and questions are not checked: on a made-up list of 70 right translations, a check of plain ない
  endings refused 17 (知らない: "Beats me") and "a question needs a ?" one (`agreement.test.ts`).
- **Made once, kept**: in the extension's storage, keyed by line + model + prompt version + the context it was read in.
  Cards and saved lines use only English made for the matching context. A missing match leaves the saved line without AI English.
  Stop cancels that context. After stopping a batch, choose Resume to reuse cached answers and continue.
  - The learner sees the same English every time, and a new model or prompt makes it anew.
  - It is not in user.db, except on a saved line: an AI English *already made* goes with a saved line, marked
    `translation_by` = `ai:<model>` (pc-reader.md 5.2, `keptInContext`). Saving never asks the model.
  - KanjiApp shows it with an amber ✦, never as a human translation.
- **Marked**: ✦ and "Translated by the AI on this PC; it may be wrong".
- **A whole song** can be prepared from the lyrics panel: each line with its neighbours as context, its own prompt and
  store (`reader/src/ai/song/`, `batch-c-song-translation.md`).
- **Only on the learner's click**, off by default (Study → Settings → Translation by AI · this PC).
  - Nothing translates when a card opens, a transcript or song loads, or a page is shown, and nothing loads the model
    ahead. `noAutoStart.test.ts` fails if a request could start without a click.
  - The Settings toggle decides whether the button is offered (stored as `enabled`).
- **The model's memory is freed**:
  - 3 s after the last request ends, `reader/src/ai/ollama.ts` sends `/api/generate` with `keep_alive: 0`, freeing
    every model asked since the last unload (about 18 GB for 26B).
  - Every chat request also carries `keep_alive: '2m'`, in case the browser stops the background script first.
  - The next click loads the model again (about 35 s from disk for 26B, then under 1 s a line).
  - Processor threads are capped (6 by default).
- **Models**:
  - **Gemma 4 26B A4B**, the default: a mixture of experts, 1.7 s a line, partly on the processor, about 18 GB while
    loaded; the better translations, above all for songs.
  - **Gemma 4 E4B**, the light one: 0.3 s, fully on the graphics card.
- **Engine**: **Ollama** on `127.0.0.1:11434` (an RTX 4060 with 8 GB here). `OLLAMA_ORIGINS` must name the extension
  (pc-reader.md 10.6), or Ollama refuses (403) and the card says so. Chrome's built-in Gemini Nano is not used: it was
  the weakest in 5.1 and never the same twice.

**When translations are made**:
- **A line**: the card of a line without English shows the kept translation if there is one (read from storage, never
  from Ollama), else a quiet **✦ Translate** button (`LineTranslation.tsx`).
  - While it runs: "Translating on this PC…" and a Stop.
  - A problem (Ollama off, too slow, refused, no model, interrupted) is said once with Try again.
- **A whole transcript or song**: "✦ Translate N lines" (`TranslateLines.tsx`), in the transcript's header row and in
  the lyrics panel's tools.
  - It translates every line without English in turn, with a count and a Stop; each is kept.
  - Ollama off, refused or missing ends it with the reason (`reader/src/ai/prepare.ts`, `usePrepareSong.ts`).
  - The video's own English is never replaced.
  - With the AI off (Settings), the same place says "No English for N lines · ✦ AI translation is off in Settings"
    rather than nothing (20 November 2026: a song with no English looked as if the button was missing).
- **A sentence card without the AI set up** says one quiet line (`CARD_PROBLEM_TEXT`), and Settings explains
  `OLLAMA_ORIGINS`.

**Two more writing jobs** (`reader/src/ai/tasks.ts`, `example.ts`). They follow the same rules: off by default, on a
click, ✦, kept per input and prompt version (`EXAMPLE_VERSION`, `READS_VERSION`), and the model never grades.
- **An example for a word** (Words → a word → "Example by the AI"):
  - Code shows the sentence only if the breakdown covers every part, it holds the word (by entry), and at most one other
    word is new to the learner (`checkExample`).
  - A refused sentence is named to the model on the next try, up to three.
  - **Keep as a saved line** saves it as `source_kind` 'text', `translation_by` `ai:<model>`.
- **What it reads as** (Breakdown → "What it reads as"): the model says in English what a sentence literally says, so a
  wrong tense or particle shows in the English. It is given the words as the code read them, with their dictionary
  meanings. An answer that comments on the sentence is dropped (`readReading`). It never says right or wrong.

**Quality is not measured**: no model runs in tests. Worth comparing on the learner's PC after the context change, the
same lines with and without it: a line with no subject, a line after a change of speaker, a very short reply (うん,
そうだね), a song's chorus, and whether any card shows the neighbour's English. `AI_COMPARE=1 npm run parser:eval`
compares prompts without context.

**Not used**: paid APIs and free tiers of cloud AI (limits change, and the learner's text would leave the PC); Apple's
on-device model (needs native code and an Apple Intelligence iPhone); mnemonics for slipping cards (they invented parts
in a trial).

**Not built**: preparing a whole episode ahead, and KanjiApp asking Onigi Reader for a card over the link.

### 5.1 Choosing the model (spike S6, 26 October to 2 November 2026)

Four runs on the RTX 4060 (8 GB, 32 GB of memory), 30–34 sentences each, at temperature 0. The scripts are in git
history (commit `308d95f`).

- **Run 1**: Qwen3 8B, Llama 3.1 Swallow 8B and Gemma 3 12B (which doesn't fit in 8 GB). Re-runs were not always
  identical even at temperature 0, hence "made once, kept". Models trusted a wrong breakdown and invented grammar.
- **Run 2**, with the code-made card in the prompt: Qwen3 8B 1.7 s, Gemma 4 E4B 0.7 s, Chrome's Gemini Nano never the
  same twice. All of them misread 怒られちゃう, ぬ and 忘れてきた, and the code's own mistakes leaked into the AI's.
- **The learner's read: none of them is good enough at explaining.** Run 3 split the work: the AI only translates, and
  the meaning comes from code.
- **Run 4**:
  - Gemma 4 26B A4B was the most literal and traceable, 1.6 s median.
  - gpt-oss 20B dropped だけ and swapped who did what.
  - Qwen, Sakura and dense 27B models were ruled out.
- **Decided**: the natural prompt on Gemma 4 26B A4B by default (9/10 identical on re-run, better on songs: 泣いた分だけ
  "the more I cried"), with E4B as the light option. A "close" prompt traced back better but read too clunky for the
  learner.

## 6. The parser on the PC

Onigi Reader only; the phone has none of it, and without it every result is the phone's.
- **What it is**: a morphological second opinion (UniDic), part of speech and particle roles on pieces, and a learned
  phrase parser that the sentence card reads.
- **Why learned**: the learner is a beginner and can't check hand-written rules, so the structure is a model learned from
  a public treebank.
- **Evaluated on public gold data only**: UD Japanese-GSD and PUD.
- **Size is not a constraint**, but tests and the reader need plain TypeScript.

### 6.1 What it fixes

The breakdown is a Viterbi search over JMdict words. It scores splits by length, corpus usage and bigram PMI, and knows
nothing of part of speech or structure. Without the parser:
- the wrong word is chosen for the context (ない as 有る, あ as 我, ま as まあ);
- particles can't be told apart (が subject or "but", から "from" or "because", と "and" or conditional);
- the card's phrase and attachment guesses are by hand: `describes` means the next phrase, and negation scope means any
  negative later in the sentence.

### 6.2 The layers

Each layer shipped only because it beat the one below it on held-out data.

1. **Morphology**: a MeCab-style lattice with UniDic's costs, learned by NINJAL and shipped as data, with nothing
   retrained. UniDic was chosen because the UD treebanks use its short units and tags.
2. **The hybrid**: the JMdict lattice stays the source of pieces (its boundaries, folded helpers, JMdict ids and
   bigrams are what every consumer depends on). The morphemes are evidence that changes the scores.
3. **Structure**: phrase chunking and shift-reduce dependency parsing over phrases (bunsetsu), as in CaboCha. It uses
   averaged-perceptron weights trained from UD Japanese-GSD: a linear model, not a neural net.

### 6.3 Morphology

- **Code**:
  - `scripts/parser/` (`fetch.js`, `load.js`, `nodeDictionary.js`, the evals in `__eval__/`).
  - `utils/parse/lattice.ts`: the pure analyser, with UniDic's unknown-word handling.
  - The optional `hybrid` argument of `breakDownSentence` / `options` of `breakDownTexts`.
- **Commands**: `npm run parser:fetch`, `parser:load -- 2.1.2`, `parser:eval` (`PARSER=`, `SPLIT=`, `LIMIT=`), and
  `breakdown:eval` with `SAMPLE=dev|heldout`, `HYBRID=off|2.1.2` and `HYBRID_WEIGHTS='{...}'`.
- **UniDic 2.1.2**:
  - 756,267 entries and a 5,981 × 5,981 matrix.
  - 3.1.1's matrix is seven times larger and tied as evidence, so 2.1.2 is used.
  - The zips download through Node `fetch` (curl fails the TLS handshake).
- **The analyser is identical to MeCab** (fugashi + unidic-lite) on all 543 GSD test sentences. On GSD test:
  segmentation F1 99.1%, POS 99.4%, lemma 90.8%, reading 96.5%.
- **The hybrid** (`HybridWeights`, scaled by each candidate's length):
  - `boundary` 1 (both ends on morpheme boundaries), `cut` 3 (per end that cuts a morpheme), `posMismatch` 0.25,
    `readingMatch` 0.5.
  - The `posAgree`, `readingMiss` and `lemmaMiss` penalties are 0: conventions differ (私 is ワタクシ for UniDic).
  - Within a span, the word whose spelling is the first morpheme's lemma ranks first (`lemmaMatch`), which also lets a
    less common word past the "common words can tile this" filter (吹き飛ばす).
  - Tuned on the **dev sample** (offset 25 of every 50), never on the held-out one.
- **Held-out**, off → hybrid:
  - recall 91.7 → 92.6%, precision 82.7 → 85.3%, complete sentences 55 → 58.3%, corpus readings 97.4 → 98.1%;
  - ない=有る, あ=我 and ま=まあ are gone from the top errors.
- **UniDic's own readings are worse** (80.9% against the breakdown's 97.4%), so furigana stays the dictionary's; UniDic
  readings only rank words.
- **What the percentages mean**: of 45 disagreeing dev sentences, about 6 were real mistakes; the rest were corpus
  convention (する listed apart, 暮らし向き kept whole). `hybridBreakdown.integration.test.js` pins the fixed ones.

### 6.4 The data: `morph.db`

- **Why a separate file**: `dict.db` is committed and the iOS workflow needs it, and UniDic adds about 240 MB (GitHub's
  limit is 100 MB a file). So the data is a separate local file, never committed.
- **Build**: `npm run parser:fetch`, `parser:load -- 2.1.2`, then `parser:build` (`scripts/parser/build-morph-db.js`).
  - It writes `.etl-cache/parser/morph.db` (about 170 MB): `meta`, `lexicon` (WITHOUT ROWID, key surface + n),
    `matrix` (a row per right id as base64 text, since a BLOB would not cross the reader's ports), `char_class`,
    `char_map`, `unk`, and `structure` (6.6).
  - `npm run copy:dict` in `reader/` copies it to `reader/public/` (gitignored).
- **Read** by `services/db/morph.ts` (`prepareMorphAnalysis(db, texts)`): one batch's lexicon rows and only the cost rows
  its words can end with, cached. It returns null when `morph` is not attached.
- **Used**: the reader's worker attaches it as `morph` (`reader/src/db/open.ts`), and the offscreen document and the
  extension pages call `setDefaultAnalysis(...)`, so every breakdown there uses it. KanjiApp never does.
- **Tests**: `morph.integration.test.js` (60 GSD sentences identical) and `reader/src/db/__tests__/morph.integration.test.ts`.
- **Memory**: the reader holds about 210 MB of dictionaries (dict.db 39 MB plus morph.db).

### 6.5 Roles and grammar

- **`Piece.pos` and `Piece.role`** (`utils/parse/roles.ts`, set by `annotatePieces` when `hybrid` is given):
  - `pos` is coarse (noun, verb, い-adjective, な-adjective, particle …), from the first morpheme that is not a prefix.
  - `role` is a particle's job, from UniDic's second-level tags: `case` (の is `adnominal`), `conj`, `topic`, `focus`,
    `nominaliser`, `final`, and だ / です `copula`.
  - Study's detail pane says it ("joins two clauses").
- **Gate 1, the tags against GSD** (test): が 100%, から 100%, と 99.7%, の 99.8%, に 99.2%, で 93.4%, も 98.7%. Roles are
  used for の, が, から and と. で is under the 95% bar, so nothing depends on it.
- **Grammar** (`detect.roles` adds a hit for that text and role and removes the others; `detect.onlyRoles` only removes;
  `searchRoles` for corpus and saved-line lookups when `hasDefaultAnalysis()`).
- **Gate 2, the flips**: every 10th Tanaka sentence (5,155), with and without roles, the flips read by hand:
  - `kedo` finds the conjunctive が, 17 → 83 sentences, about 95% precision.
  - `kara-node` +7, all "because" から.
  - `to-and` −52, `no-possessive` −138, `kara-made` −25: every one read was right to drop.
  - **`to-conditional` keeps no roles.** UniDic's 接続助詞 と is not "conditional と": it would add quotations and drop
    real conditionals. A tag that agrees with GSD is still not proof a pattern can use it.
  - `isNoun` uses `pos`: `noun-modification` −153 of 839 sentences, every one a non-noun the old rule took for a noun.
- **Grammar entries and the hybrid**: a grammar entry's span term goes into its own score, so までに is found with the
  analysis.
  - `sou-desu-ka` takes either split (そう|ですか or そうです|か), only at the start or after punctuation
    (`detect.atStart`), and not before も.
  - `hybridBreakdown.integration.test.js` checks every pattern's own example with the analysis.

### 6.6 Structure

- **Training**: `npm run parser:train` (`scripts/parser/__eval__/train.parser-train.js`, run by Jest because it imports the
  TypeScript analyser).
  - It trains on GSD train, reports on dev, and with `FINAL=1` on test.
  - It writes `.etl-cache/parser/structure.json` (6.8 MB, weights under 0.02 pruned), which `parser:build` packs into
    `morph.db`.
  - Features come from our analyser's output. A seeded shuffle and fixed epochs make a run repeatable.
- **Gold** (`scripts/parser/gsd.js`): UD marks phrase starts (`BunsetuBILabel`) and word heads. A phrase's head is the
  phrase holding the head of its one word attached from outside. Left-pointing arcs (0.9%) are turned head-final.
- **The model** (`utils/parse/dependency.ts`, pure):
  - The splitter decides before each morpheme whether a phrase starts.
  - The attacher is a left-to-right shift-reduce over phrases, so every arc points right and none cross.
  - Both are averaged perceptrons.
- **Results**:

  | Set | Phrase F1 | Attachment (gold phrases) | End to end |
  |---|---|---|---|
  | GSD dev | 98.8% | 87.9% | 82.4% |
  | GSD test | 98.9% | 87.0% | 82.6% |
  | PUD (`SPLITS=pud EVAL_ONLY=1`) | 99.1% | 87.1% | 83.7% |

  That is 2–4 points under CaboCha-class parsers: good enough to show, not to trust blindly. PUD (CC BY-SA 3.0, never
  trained on) shows the figures are not over-tuned to GSD. KWDLC has no stated licence, so it is not used.
- **Runtime**: `SentenceBreakdown.phrases` (`{ start, end, head }` in UTF-16 offsets), when `morph.db` has the weights
  (`loadStructure`, `setDefaultAnalysis`'s second argument). Without them there is no `phrases`, and the card is the
  phone's.
- **The card** (`sentenceStructure(pieces, parse)`):
  - **Heads**: what a phrase describes is the phrase it really depends on, and a describing verb's clause is everything
    that depends on it. Every phrase gets `dependsOn`, shown in Study's "How it's built" as "→ head". `Phrase.unit`
    says which parse phrase a card phrase is in.
  - **Negation scope**:
    - From an adverb's phrase up the chain of heads, a negative counts.
    - The chain stops at a clause that ends (a て-form, a ので / から clause, a condition) and goes through a predicate
      inside another.
    - With no parse, it is any negative later in the sentence.
  - **Sentence type** (`sentenceType(text, pieces, phrases)`):
    - A request, command, obligation, invitation or question is read from the main predicate (the parse's one root and
      what follows it).
    - Thanks, apologies and politeness stay sentence-wide.
    - A wish skips clauses that describe a noun.
    - With no parse, or more than one root, nothing changes (`WAKE_JANAI` stays for that).
  - **Gate** (`parser-eval` `card-parse`, 5,277 cards, read by hand): 64 types changed, about 55 for the better (all
    〜ようと "trying to" lost their "invitation"), and 1 negative note of 110 changed, rightly.
- **Elsewhere**: the local AI's prompt carries the heads (`translationPrompt`; `PROMPT_VERSION` not bumped, since the
  answers barely changed), and Narabekae's chunks come from the parse (daily-games.md 3.6).
- **Tried, no gain** (dev, attacher alone / end to end, against the shipped 87.9% / 82.4%):
  - a dynamic oracle: +0.1 points;
  - more epochs: at most +0.3;
  - training without any lemma feature: −0.4, so word classes have little room, and rare-word arcs are not worse;
  - a graph attacher with exact head-final decoding (`ATTACHER=graph`, `bestHeadFinalTree`): 87.5% / 82.2%.

  Both kinds of model stop near 88%. What is missing is information (a bunsetsu treebank, spoken data), not the search.

### 6.7 Not built: grammar points that need the parse

Measured on 13 November 2026 (`parser-eval` `clauses`) against a UD relation, with a bar of 90% precision (the learner
can't check a pattern that is wrong one time in eight):
- **A clause before a noun** (L22) against `acl`: 82.4% dev / 80.5% test, recall 48%. The existing `noun-modification`
  already finds what a predicate right before a noun gives.
- **が in a subordinate clause** (L25) against `nsubj` of an `acl` / `advcl`: 90.2% dev / 86.4% test, recall 31–36%,
  under the bar on test.
- **は…が adjective** (象は鼻が長い): UD doesn't mark it, so there is no gold.

These wait until attachment improves. A parse-only pattern would also need `findPattern` to get the phrases, an exemption
in the "found in its own example" test, and a way to keep it off the phone's list.

### 6.8 Files, licences, checks

- **Files**: `utils/parse/{lattice,dependency,roles}.ts`, `services/db/morph.ts`, `scripts/parser/`; and in the shared
  code, the optional fields and arguments in `utils/sentence.ts`, `services/db/breakdown.ts`, `utils/grammarPatterns.ts`
  and `utils/sentenceCard.ts`.
- **Licences**: UniDic (BSD option), UD Japanese-GSD (CC BY-SA 4.0) and PUD (CC BY-SA 3.0). The first two are credited on
  Onigi Reader's Data page; the phone has neither.
- **Checks** for any change here:
  - `npm run breakdown:eval` before and after (`HYBRID=off` and `2.1.2`, `SAMPLE=heldout`) and `npm run parser:eval`.
  - `hybridBreakdown.integration.test.js`, `morph.integration.test.js`, `grammar.integration.test.js`,
    `sentenceCard.integration.test.js`, `hints.integration.test.ts` and `prompt.integration.test.ts` stay green.
  - Then rerun `npm run daily:narabekae -- --analysis 2.1.2` if the pieces changed.

## 7. Spoken lines

Every score in 1–6 comes from written text, and subtitle and lyric lines are two to four phrases long, so attachment is
rarely what goes wrong there. A probe of spoken-style lines (7.2) put the errors in spoken forms and the card's labels.
That led to:
- two shared steps: Q7, spoken forms; Q8, card rules;
- four reader features:
  - Q9: a worklist of lines the breakdown could not read;
  - Q10: the whole sentence across lines;
  - Q11: the word sense that fits the line;
  - Q12: the grammar met in what is watched.

### 7.1 Data

No free spoken gold data exists (UD Japanese-CEJC ships without its text), so each step made its own gate from free
data: the Tanaka corpus with its English, and the probe.

### 7.2 The probe

The lines are in `scripts/parser/__eval__/spoken-lines.txt` (38 lines written for the probe, plus 12 for emphasis and
rough forms). `spoken.parser-eval.js` writes their pieces (the phone's and with the analysis), the card's phrases, type,
notes and points to `.etl-cache/spoken-eval.txt`. Run it before and after any spoken-line change.

What the first run found (13 November 2026): the heads were right on every line; 5 lines split wrongly and about 10 had
a wrong label. The families:

| Line | What came out | Fixed by |
|---|---|---|
| そんなこと言ったって / 泣いたって笑ったって | 言 + っ + たって; 泣いた + って (quote) | 7.4 たって |
| うるせえな | うる (unknown) + せえ | 7.4 rough い-adjectives |
| ええっ | ええ + っ (unknown) | 7.4 emphasis |
| さっぱりわかんない | "there is no negative here" | 7.4 んない |
| 先輩に見られたくなかったから隠れてた | "A wish" | 7.5 wish |
| こんなとこで何してんの / 何を探してたんだろう | "A statement" | 7.5 questions |
| 帰ったら電話するって伝えといて | "A statement"; 電話するって "topic" | 7.5 request, する-nouns |
| わけじゃないんだからね | から "from" | 7.5 because |
| マジでやばいって / わかってるって | って "quote"; マジで "and then" | 7.5 って, adverbs |
| 別に, 早く, ほんとに | "predicate" | 7.5 adverbs |
| 食べたいなら, 来るとは, 言ってんのか, やるしか | "verb" | 7.5 links |
| 見たことないやつだな | no grammar point | 7.5 〜たことない |
| きみがいないよるをこえて | よる not read as 夜 | the all-kana limit (2) |

### 7.3 What these steps don't touch

The path search and its weights, the UniDic second opinion, the phrase parser, `morph.db`, `dict.db`, user.db, backups,
sync and saved lines. Q7 and Q8 add rules to two tables that already grow this way. Only lines that were wrong come out
differently, and every such change was read before it was committed. Q9–Q12 are new reader files and one optional piece
field (`cut`).

### 7.4 Spoken forms (Q7, shared code)

In `utils/deinflect.ts` and `utils/sentence.ts`; tests `deinflect.dictionary.test.js`, `breakdown.integration.test.js`,
`hybridBreakdown.integration.test.js`, `deinflect.test.ts`.

- **Past + って, "even if"** (`TATTE`): label `たって: even if … (casual ても)`, also in `CONDITION_STEPS`.
  - The split stays past + quoting って (`QUOTED_AFTER`, a filter on the candidates) in these places:
    - at the end of the sentence (越えたって。);
    - before a verb of saying, thinking or hearing;
    - before 感じ / こと / わけ / 本当 / ん;
    - after ってば;
    - before いる.
  - A common word of its own that ends there wins (いたって = 至って).
- **Rough い-adjectives**: え-row kana + え / ー / ぇ back to あ-row or お-row + い, one label per ending
  (`せえ: an い-adjective (rough さい)`).
  - Not ね (the ねえ negative), え (ええ "yes") or もい (おめー is お前).
  - みてえ is the rough みたい.
  - Kanji stems (凄え) aren't read.
  - A rough たい stands only on a kanji-spelled adjective (冷てえ) or a godan stem (食いてえ). For ichidan verbs the stem +
    て is the て-form, so 助けてー stays a request drawn out.
- **んない** (`NNAI`): `んない → らない`, inflecting like ない (わかんなかった, わかんねえ). It loses to a common word that is
  the text itself (つまんない "boring"); 分かんない is a less common word, so the rule wins and the card sees the negative.
- **ら-less potential** (`RANUKI`, `Potential (can, ら dropped)`): the potential's られる as れる, inflecting like an ichidan
  verb (信じれない, 見れた, 食べれます, 来れなくなる). Only ichidan verbs and 来る in kanji (これ is "this", くれない is
  くれる). It loses to any common reading of the span without it (きれない = 切れない, いれない = 入れない). The card notes
  `れる = られる with ら dropped (can)`.
- **ん for ない** (`NN_NEGATIVE`, `ん: not (casual ない)`): 思わん, 知らん, 見ん, 来ん, せん (しない), past 知らんかった; the
  Negative step follows as for ない. Only on verbs, and not:
  - where a word is the text itself (やかん, 皆さん, 処方せん; kana せん not after a kanji stays the negative);
  - in 〜ません, on two kana of an ichidan verb (いん, ねん), or for じゃん / 〜くん;
  - before ばかり / とする, where ん is the old "will" (狂わんばかり, 言わんとする);
  - for an ichidan verb before の / だ / です (やめんの, 何見んの: the る said fast).
  - The explanatory ん (行くんだ, 食べるんです) never matches: 行くない is no form.
- **てらっしゃる** (`TERASSHARU`): ていらっしゃる with the い dropped, a て-helper like てる (してらっしゃる,
  してらっしゃい). A word of its own wins (行ってらっしゃい).
- **ございます** has no conjugation class in JMdict (ござる is v5r there), so its polite forms are rules of their own
  (`exp`, matching only words with no class): ございません, ございました, ございませんでした, ございましょう,
  ございましたら.
- **Emphasis**: an unknown っ / ッ / ー after a piece, before punctuation or the end, joins that piece as written (ええっ,
  行くぞっ, ただいまー). A ー after katakana is not joined (ハリー). On the phone ええっ stays え + えっ.
- **Measured**:
  - `breakdown:eval` unchanged (off and hybrid); the lyrics eval has no Japanese unknowns; `card-parse` and
    `grammar-flips` are unchanged.
  - Of 1,071 Tanaka sentences where a rule could fire, 85 changed, all right. They were 29 "even if", 4 rough, 6 んない
    and 46 emphasis.
  - Still wrong: ふっ, いたっ ("ouch"), 私がいたって.
  - ら-less, ん and てらっしゃる (25 November 2026): `breakdown:eval` unchanged; `card-parse` 12 of 5,155 sentences
    changed, all right (6 ございます, 口をきかん, わからん ×2, 寝れなかった, 起きれない, ございましたら).

### 7.4.1 Words from the watched lines (25 November 2026, shared code)

Lines from the learner's lyrics and videos (`lyrics.parser-eval.js`), all in `utils/sentence.ts`:
- **Compound verbs** (`compoundOfParts`): a less common v5 / v1 entry may stand in for its parts where those tile the
  text, when the text is a common verb's ます-stem plus a common verb in the same form that the entry's spelling ends with:
  撃ち抜かない, 振り払う, 愛しあいましょう (愛し合う spelled with kana あう), 寄りかかった, 勝ち得た. Not on する's し
  (演奏し + 始めた), and not with the helpers the `hajimeru` pattern teaches (`ASPECT_HELPERS`: 始める, 出す, 終わる,
  終える, 続ける), so 読み + 終わる and 降り + 出す stay two pieces.
- **Another reading of a kana word** counts as less common (`MatchedBy` `'other'`, × `UNCOMMON_WEIGHT`, and not a known
  piece for the tiling), like another spelling: おまんま is a word, not お + まんま (まま). Said with emphasis it is the word
  itself (`drawnOut`: ねー, ねえ, とっても), and on text the grammar table has it keeps its weight (んです).
- **い-adjectives in kana** as they stand (よい, うまい) are not a weak reading match; conjugated they stay weak, since they
  meet verbs (あつかった is 扱った). よいよい is よい + よい.
- **ヶ between kanji** (also ケ, ヵ): a grammar piece of its own, "of" in names (亀ヶ谷, 霞ケ関, read が) or the counter after a
  number (三ヶ所, read か); words that hold it (ヶ月, 一ヶ月, ヶ所) win. `KE_OF` / `KE_COUNTER` in `utils/grammar.ts`, outside
  the table.
- **Measured**: `breakdown:eval` phone 91.9 / 83.1 / 55.5% → 92.1 / 83.6 / 56.5% (recall / precision / complete), PC
  92.7 / 85.6 / 59.0% → 92.8 / 85.8 / 59.2%. Keeping the 〜始める helpers apart costs 0.1 precision and 0.2 complete on the
  phone; it keeps the grammar pattern and 読み + 終わる. `card-parse`: 108 of 5,155 sentences changed, read by hand: compound
  verbs joined, 好きな + んだ (an explanation, was 好き + なんだ), だまされた whole (was だ + ま + された), にすぎない, いくらか as
  an adverb. Lyrics: unknown pieces 375 → 373, cut words 34 → 32.
- **Left**: どうにかなりそう is right on the phone, but UniDic reads かなり there, so with the analysis it is どう + に +
  かなりそう. Changed but no better: 着たがらない (着 + た + がら, was 着 + たが + ら), じゃなくて's じゃ. Garbled lines, names,
  Latin words and interjections were not chased.

### 7.4.2 Spoken forms as data, kana readings, speed (16 and 17 December 2026, shared code)

From the audit of real cards (`docs/work-plan.md` 6a). `utils/sentence.ts` reads the tables below; it holds no spoken-form
condition of its own.
- **Conditions as data** (`utils/spokenForms.ts`): each spoken form is an entry plus conditions on the text round it
  (`before`, `notBefore`, `after`, `notAfter`, over `BEFORE_LENGTH` characters; ending, stress, katakana-run and
  Kansai-copula tables). `utils/__tests__/spokenForms.rules.test.ts` gives every condition a context where all hold and one
  where only it fails, and neutralises each in turn (always true, always false) to prove the context catches it; its
  completeness check (`every condition has a context where only it fails`) fails on a new condition without one. 84
  conditions, 95 tests. Before this, 13 of 25 deliberate breakages of these conditions went uncaught. A mutation pass over
  the source caught 340 of 345; the survivors are 3 scoring constants on the ending piece, 1 equivalent change and the
  `unread && overlaps` filter.
- **Kansai だった** (`KANSAI_COPULA_FORMS`: やった, やったら, やったり): only after a word said before だ (`COPULA_PREDICATES`,
  an adjectival noun) and never after an object's を, so やった stays やる's in 宿題をやった, よくやった, 見てやった; そうやって
  is "like that". Card: a past copula (だった, でした, Kansai やった) says "… was". Tests: `sentenceCard.kansai.test.ts`.
- **Spoken nouns in katakana** (`SPOKEN_NOUNS`, `utils/deinflect.ts`): オカン (お母さん), オトン (お父さん), only as a whole
  katakana run; in hiragana おかん is also 悪寒.
- **Which word kana text is** (`utils/sentence.ts`): a word JMdict marks "usually kana" counts in full only where the corpus
  writes it in kana (`UK_BACKING_FLOOR` 0.4 of the weight with no kana uses, the whole at `UK_BACKING_USES` 4 or more): 蓮 is
  not the はす of 宿題はすんだ, 摂る and 要る are not the とった and いった of 取った and 行った. Among words that fit the same
  kana text in the same form, one whose kana uses are under `HOMOGRAPH_SHARE` (0.07) of the most used one's keeps
  `HOMOGRAPH_PENALTY` (0.5) of its score; the leader needs `HOMOGRAPH_MIN_LEADER` (20) uses. Not higher: 吐く (18) beside 付く
  (158) must still win 嘘をついた.
- **Held-out check for readings** (`services/db/__eval__/readings.eval.js`, run by `npm run breakdown:eval`;
  `readings.heldout.json`: hand-judged "this piece is that dictionary word"; `__testSupport__/readingsCheck.js`,
  `breakdown.readings.integration.test.js`, `utils/__tests__/sentence.readings.test.ts`). The "dev" lines may be tuned on; the
  "heldout" lines come from `breakdown:eval`'s held-out sample and are not tuned on. The 34 held-out lines have been read
  (the audit's), so the set is contaminated and a fresh one is needed; they pass 4 → 7 of 34. とった as 摂る is still wrong
  and needs context.
- **Card label** (`droppedParticleLabel`, 4): "(particle left out)" on 783 of 2,067 phrases before, 32 after.
  Second pass, 23 December 2026, on 2,012 song lines and 2,000 bundled sentences (phone path): 212 phrases changed, each read. A
  label that cannot be right is empty.
  - 寒さは, 暑さで: a さ noun takes its particle's label ("predicate" before). 静かなその朝: describes 朝.
  - "ends the sentence (… is)" only on nouns, numbers and な- and の-adjectives; empty on な, らしい, みたい, はず; "even …" on 今でも, "although …"
    on なのに, "please …" on ご注意ください.
  - "exclamation" not on 話してごらん or 亡くなったそうです; no "by (who did it)" on 春に発表される; いつだって is "even …", not "I heard".
  - Left: 朝だって ("I heard"), 日本に and 発電に before a passive, 部分的には ("predicate"), words the breakdown splits wrongly.
- **Deinflection once per call** (`LookupCache`, `lookups()` in `utils/sentence.ts`): one list of what the dictionary is asked
  about a text, used by `breakdownTerms` (the fetch) and `breakDownLine` (the candidates), so the fetch cannot miss a
  candidate; `breakDownTexts` passes one cache to both. `utils/__tests__/sentence.terms.test.ts`. `deinflect` calls per 400
  lines 127,401 → 52,964, 2.02 → 1.71 s.

### 7.5 Card rules for spoken lines (Q8, shared code)

In `utils/sentenceCard.ts` (one detection key in `utils/grammarPatterns.ts`); tests `sentenceCard.integration.test.js`.

- **Adverbs**: a last step `Adverb (く)` or `に: adverb` with no particle is `adverb (how)` (早く, 別に, ほんとに), but not
  before 違い.
- **Because** (`BECAUSE`, `COPULA_BEFORE_KARA`): から after だ / です / んだ / のだ or a ない-expression, and だから /
  ですから / んだから after a noun.
- **って** (`QUOTE_AT_END`):
  - last in the sentence: "insisting, or passing on what was said";
  - noun + だって at the end: "…, I heard";
  - before a verb of saying: a quote.
- **Links after a verb** (`VERB_LINKS`):
  - なら: "if (that is so)";
  - か inside the sentence: "a question inside the sentence";
  - しか: "nothing but …";
  - とは, by what follows: 〜とは限らない, 〜とは思わなかった, or "what is said or thought".
- **する-nouns written with する** are predicates (`isPredicate`).
- **Questions without a mark**:
  - でしょうか and かい end a question; だろうか is wondering.
  - A question word (from `utils/questions.ts`) ending in の / んだ / だ, or a question word last, is a question. With
    だろう / でしょう / かな / かしら it is wondering.
  - It is not a question when the word is followed by か, a particle with も, と / という / だって / とか, or a ても.
  - A plain verb ending is not enough (58% precision).
- **Spoken questions with no mark or か** (Q8b, `spokenQuestion`, `askedLast` in `utils/sentenceCard.ts`; tests in
  `sentenceCard.integration.test.js`). After the switch to Tatoeba (docs/tatoeba.md 8.5) recall fell to 59.2% on dev, as many
  new lines are questions only by tone once ？ is off. Cues the eval found precise:
  - 〜っけ (いつだっけ);
  - 〜たことある with が dropped (食べたことある, 29 of 29 on dev; with が it is a statement), and 知ってる / 持ってる said
    alone, both only with no "I" (私, 僕 …);
  - a question word with at most 4 characters after it (どうする, 何個買った, どっちが好き), but not before か / も / でも,
    not before ね よ な は …, not after a negative, not どう致しまして;
  - question words in kana whose dictionary spelling is kanji (何処, 幾つ, 幾ら), by the kana written (not 動 read どう);
  - 〜ましょうか as a word ends a question; a final か / ですか beats an apology, order or "must" (すみません、…ありますか).
  - Measured and left out: a plain の ending (行ってるの) is 96% on dev for a short line with no topic or clause but 86% held
    out; a question word anywhere with a statement ending, 75%; ですよね 85%; 〜てもいい 60%.
- **Wish**: a たい in a because-phrase or a condition doesn't make a wish.
- **Request**: a て-form at the end after a condition or a quote.
- **〜たことない** with が dropped: `koto-ga-aru` gets an `orSequence`, `notAfter: ['たい']`.
- **Two old bugs fixed**: verb + の + が is `subject: the act of …`, and a particle is never a noun to describe.
- **Gate, questions** (`questions.parser-eval.js`): one-sentence Tanaka lines with the final mark taken off, "A question"
  against an English ending in "?". Tanaka ends most questions in か。, so the English is the gold.

  | | precision | recall |
  |---|---|---|
  | dev, before → after | 98.5 → 98.2% | 59.2 → 67.1% |
  | test, before → after | 98.8 → 98.4% | 61.7 → 68.9% |
  | Tatoeba, dev, Q8b before → after | 98.4 → 98.5% | 59.2 → 65.0% |
  | Tatoeba, test, Q8b before → after | 98.1 → 98.0% | 57.6 → 62.7% |

  - What is left of the 1,025 dev misses is mostly not a miss: 144 are invitations (ませんか) and 86 wondering, which the card
    types correctly but the gate does not count (counting invitation and wondering recall is 73.8%); 127 are English tag
    questions and 213 start with an offer or request ("May I have …?") for a Japanese request; 349 are Japanese lines that
    end in 。. Together about half (520) are gold noise or a correct other type, and 450 are real questions with no cue.
    Without them the ceiling is about 82%.

- **Gate, labels** (`card-parse.parser-eval.js` writes every card's type, labels and notes, phone and PC, to
  `.etl-cache/card-labels.txt`; compare before and after any card rule):
  - 626 of 5,155 sentences changed, all read by hand. The largest family was `predicate → adverb (how)`.
  - Still wrong: 健康に有害 as "adverb (how)", and うるせえな's な as "topic".
  - Q8b: 3 of 7,056 labels changed (a question after すみません, a command and a statement), all right.

### 7.6 Lines the breakdown could not read (Q9, Onigi Reader)

A worklist from the learner's own watching.
- **`Piece.cut`**: `annotatePieces` (`isCut`, `utils/parse/roles.ts`) sets it on a word piece that starts inside a UniDic
  morpheme, or ends in one that goes on past it. Only with the analysis. On 165 lyric lines, six words are cut.
- **`reader/src/overlay/unreadLines.ts`** keeps, per source, `{ found, marked }`.
  - `found` holds the lines with a Japanese unknown piece (not a name) or a cut word, replaced when the track is read
    again.
  - `marked` holds the "Looks wrong" lines, kept until Clear.
  - At most 500 lines (`UNREAD_MAX_LINES`), the oldest source first.
  - Stored in `onigi-reader:unread`, a `cache` key in `pcStorage.ts`, so never in the PC file.
  - `readTrack` calls `recordUnread` beside `recordTrack`.
- **Study → Data** (`UnreadLinesSection.tsx`): the count, Download and Clear.
  - Download gives `watched-lines.txt`: marked lines first, then the lines met in more than one source.
  - Dropped into `.etl-cache/`, it is read by `lyrics.parser-eval.js` along with `lyrics*.txt`, which lists the unknown
    pieces and cut words.
- **Study's word page** says "The split here is uncertain." for a cut piece.
- **More less common words** (25 November 2026, from the first `watched-lines.txt`): most unread lines were words not in
  dict.db. `isOpenEntry` (`scripts/etl/jmdict.js`) also keeps unranked, unused entries whose first sense inflects or
  attaches (振り払う, 不甲斐ない, 不埒), and nouns in Kanjium's accent list written with kana (木漏れ日, 流し目), usually in
  kana (つくね) or with a kanji the app lacks (一縷); not expressions, archaic-only entries, or nouns all in the app's kanji
  (桜吹雪, 秋雲 still split; widened in 7.6.2). 17,567 → 39,976 less common words, dict.db 42.4 → 55.6 MB; eval recall 91.8 → 91.9%,
  precision 82.8 → 83.1%, complete sentences 55.1 → 55.5%; Japanese unknown pieces on the lyric lines 28 → 19.
- **The sentence card** (`LineCard.tsx`) has a quiet "Looks wrong" button.
- **Honest figures** (`utils/unreadFigures.ts`): the list holds lines with an unread piece or a cut word; a piece that only
  carries a label (a sound, a term of the show, a guessed name) leaves it but is still no word, so the figures also give
  `labelledOnly` and `noWord` (their sum, which relabelling can't lower). Printed as `NO WORD` by `lyrics.parser-eval.js`;
  tests in `utils/__tests__/unreadFigures.test.ts` and `reader/src/overlay/__tests__/unreadLines.honest.test.ts`.

### 7.6.1 Sounds and names in watched lines (6 December 2026)

From the second `watched-lines.txt` (435 anime lines): about half failed only on gasps, grunts and stutters.
- **Sounds** (`utils/sounds.ts`, shared code): an `unknown` piece gets `sound: true` (like `name`, no new kind). Judged only
  on pieces that are already unknown; nothing is taken from a word.
  - Shapes (`isSoundShape`): ん or っ alone or repeated, one to three kana ending in っ ー ん or a small vowel (うっ, げほっ,
    ちょっ, どぉ), one vowel or ん repeated (うう, ううっ, うぅ, んん), katakana with a vowel or ー three times over (ギャアアア).
  - Only standing apart: before punctuation or the end, or at the start when no word follows straight away (はっ薄刃, not
    こっから). Three kana only at the start; a small vowel ending only after one kana (not レジィ, るせぇ, 好キダッ). ん right
    after a verb or adjective form is the explanatory ん (洗濯してるん？), as is ん inside a line (部屋ん中).
  - Also: one or two hiragana alone between punctuation (う!!, ぐわ!!, ぎゃ！), a stutter of one or two kana before …, 、 or a
    space when the next word starts with them (ど… どうして), one kana opening a cry the dictionary half knows (う + おおーっ),
    and with the analysis a span UniDic tags 感動詞 exactly (あちゃー).
  - A sound is not merged with a kanji unknown after it (はっ | 薄). Real misses stay unknown (がえ, いだ, ぼ, ちまえ, てりゃ,
    め, 近う; next round).
  - Shown like a name: "sound" for "?" under the piece, in the word popup, Study's piece pane, the card's phrase label and
    the phone's card. `isUnread` skips it.
- **Small kana stay with their mora** (`utils/sentence.ts`): no piece starts at a small katakana after katakana, or at
  ゃゅょゎ after hiragana (`bound`); the one-character fallback takes the bound kana with it, costing one unknown each, so
  ジャ + ネット never beats ジャネット. A small hiragana vowel may start a piece but joins the word before (`DRAWN_OUT`,
  ちょっとぉ, よぉ, がぁ) wherever it stands, beside the っ / ー emphasis rule.
- **Names from UniDic** (`utils/parse/unidicNames.ts`, Onigi Reader only): an unknown piece of two or more kanji or
  katakana covered exactly by UniDic people's names (固有名詞 人名, not guessed) is a name; kinds 姓 → surname, 名 → given,
  else none; a reading only when one morpheme covers it (憂太 is ゆう + ふとし to UniDic). Katakana must be a whole run, not
  after a kanji (好キダ). One kanji never (置き勉's 勉 would be a given name); places never (カマンベール, ツイッター).
  Of 羂索 憂太 堯 漏瑚 ドルゥヴ レジィ 鷺 it catches only 憂太 (2 of 5); 堯 is one kanji, the rest UniDic doesn't tag.
- **The download** writes `line<TAB>reason`: `marked`, `unknown 結 界`, `cut 術`, joined by "; ". The store keeps
  `why` per source (lists kept before have none and load as they were); `lyrics.parser-eval.js` reads up to the tab and
  lists names and sounds apart (`=name`, `=sound`, `✂` for cut with `SHOW_ALL`).
- **Measured**: watched lines with a Japanese unknown piece 369 → 208 of 435, unknown pieces 453 → 242 (194 sounds, 7
  names); with cut words, 286 still unread. `card-parse`: 234 of 7,181 sentences changed, read by hand: 228 people's names
  (トム, メアリー, ケン), four sounds (うっ, フーッ, ブブー, あちゃー), two small kana (即席で + しゃべら, カートゥーン whole).
  `breakdown:eval` unchanged.

### 7.6.2 Nouns in the app's kanji (6 December 2026)

The rest of the second `watched-lines.txt` was mostly real JMdict nouns left out of dict.db (結界, 異能, 術式, 式神, 天啓,
必中, 凌駕, 総則, 薄刃, 再戦, 大技, 消耗戦): a kanji alone is no word (結=?, 必=?) or UniDic reads the pair as one (術+式 `cut`).
- **`isOpenEntry`** (`scripts/etl/jmdict.js`) also keeps a noun (first sense not archaic, obsolete or rare; する-nouns too)
  in two or more of the app's kanji when Kanjium lists it, and one of exactly two kanji even when it doesn't (術式 isn't
  listed; not one usually in kana: 柚柑 would be ゆこう, read in ゆこう "let's go"). Nouns of three or more kanji outside the list (about 40,000 compound terms) still split into their words.
- **Tried** (words added, dict.db, `breakdown:eval` recall / precision / complete from 92.5 / 84.5 / 58.3%):
  - nouns in the list, not する-nouns: +28,752, 75.7 MB, 92.6 / 84.7 / 58.4;
  - with する-nouns: +32,193, 77.6 MB, 92.6 / 84.7 / 58.4; watched lines unread 286 → 205;
  - kept, plus unlisted two-kanji nouns: +40,622, 82.1 MB, 92.6 / 84.7 / 58.3; unread → 173 (術式 alone is 42 lines).
- **Measured** (the kept rule, the last one less the 300 usually in kana): less common words 39,857 → 80,179, dict.db
  58.4 → 82.0 MB; watched lines with an
  unknown piece 208 → 131 of 435, unread with cut words 286 → 173; all twelve read whole in the hybrid. `card-parse`: 143
  of 7,181 sentences changed; of 40 read, 36 right (原始林, 艇長, 富山, 柑橘, 両肩), 3 label-only, 1 wrong (４ 度目 → ４度 目);
  seen elsewhere: 余儀 + なくされた, 男 + はビン (破瓶 by its reading). Pins updated: 日付変更線 and 薄刃 now one word;
  the drill's fragment case is 日本人 + 学生 (三十路 is a word); the AI line for 私有 no longer says 私有地.
- Kanjium slips past the last mora (言論機関 8 of 7 morae) are dropped (`accentsFor`, `scripts/etl/pitch.js`).
- `qualityBaseline.json` rose only by the new words (furigana and reading types not aligned: furiganaReadingScript
  165 → 215, fallbackWholeWord 45 → 53, kanjiReadingUntyped 575 → 759); no existing word got worse.

### 7.6.3 Spoken and old forms in watched lines (8 December 2026)

What the second `watched-lines.txt` still could not read after 7.6.1 and 7.6.2 (shared code; claims from standard
references, waiting for the learner's check, `docs/work-plan.md`).
- **Forms** (`utils/deinflect.ts`, labels in the style of 7.4, so the card's notes say them):
  - `CHIMAU` `ちまう: completely (rough てしまう)`, a て-helper inflecting as a う-verb: 潰れちまえ, 死んじまった, しちまった.
    ちゃあ / じゃあ are ちゃ drawn out (消えてもらっちゃあ).
  - ば said fast (`BA_SAID_FAST`, `りゃ: if (casual れば)`): れば → りゃ / りゃあ on every class (見りゃ, すりゃ, 高けりゃ,
    殺されてりゃ), a う-verb's えば → や / やあ (言やあ). Behind a word of its own (そりゃ, ありゃ); や only after a kanji.
  - `TARO`: past + ろう / ろ (分かったろ, 殺してたろ, 失敗したろう), the casual ただろう.
  - `ZARU` ざる and `ZARU_WO_ENAI` ざるを得ない after the negative stem (する: せざる): 行かざるをえなかった.
  - Old い-adjective forms, only on adjectives the dictionary has and behind a word of its own: `OLD_ATTRIBUTIVE` き before a
    noun (おぼしき娘, 危うきに; in kana only before a kanji or katakana), `OLD_ADVERB` う / しゅう after a kanji (近う,
    早う, 美しゅう), read with the stem's あ-row kana turned お-row (近う ちこう). The card says "Old form: 近う → う = old
    く (adverb)."
- **In `utils/sentence.ts`**:
  - A one-kana suffix (め "damn …") after a kanji or katakana word and before punctuation or the end (薄刃め…).
  - Emphasis inside a word (`saidWithEmphasis`), tried only where the text as written is no word, and read only as a
    word's own spelling or reading: ー or a small vowel before a vowel, ん or っ dropped (危なーい, はぁい, なーんにも,
    いーっぱい); a っ dropped, not before た / て / と (いっつも; 払えって stays a quote); ー or a small vowel after an お- / え-row
    kana as う / い (どー, どぉも), not at the end of the line (おおーっ stays a cry).
  - **Kana words the tiling dropped** (`kanaAsWritten`): in hiragana the known pieces tile almost anything with a one-kana
    piece (か + がん + で), so a less common word written in kana as usual that the corpus uses stands there: three kana or
    more, matched as itself, not an expression, interjection or particle (により, なんだって), and not where pieces of two
    or more kana tile it (これだけ). かがんでください is かがむ, not か + がん (or 河岸 read かがん) + で; かけがえ, いかだ,
    やつれて, のしかかる, いかがわしい.
  - `んだろ` (casual んだろう) in the grammar table.
- **A spelling with kana mixed in** (`kanaMixedIn`, `services/db/breakdown.ts`): the main spelling with some kanji written
  in their kana keeps the word's standing (見いだす for 見出す), only for kanji read with two kana or more (思いで is
  思い + で).
- **Onigi Reader**: an AI example sentence with a sound or a name in it is no longer refused (`checkExample`).
- **Measured**: watched lines with an unknown piece 131 → 106 of 435, unknown pieces 151 → 124, unread with cut words
  173 → 148. `breakdown:eval` 92.6 / 84.7 / 58.3% → 92.6 / 84.8 / 58.6%. `card-parse`: 44 of 7,279 sentences changed, all
  read: 30 right (見いだした, やつれて, とやかく, いかだ, 行かざるをえなかった, 失敗したろう, 古くさい, 濃厚じゃなーい),
  12 label-only (いつか / どれも / まともに read as adverbs), 2 wrong (よっくん as よっく + ん; あっかんべー's べー as べい).
- **Left**: ん for の (部屋ん中), んじゃなく, こっから (ここから), あんかけ (in kana, no corpus use), names UniDic doesn't
  tag (レジィ, 羂索, 漏瑚), kanji outside the app's set (沐, 祓, 鵺, 髙), and katakana shouting (ヲ殺ス).

### 7.6.4 A second show's lines (8 December 2026)

The third `watched-lines.txt` (313 lines of a drama set partly among Koreans): 304 unread after 7.6.1–7.6.3. Shared code;
claims from standard references, waiting for the learner's check (`docs/work-plan.md`).
- **Must** (`utils/deinflect.ts`): ないといけない / ないといけません / ないとならない / ないとだめ (ダメ), なきゃならない,
  なくちゃならない join the "must" endings after the plain negative; those ending in ない inflect as ない does
  (戻らないといけなくて, 行かなければならなかった). Before, the dictionary's expression ないといけない took the ない and left
  戻 + ら unread. "Must" alone is never ある's (`なければならなかった` needs a verb before it).
- **たり after any past**: an い-adjective's past + り, so every negative's too (見てなかったり, 使わなかったり, 高かったり).
- **A sound needs a sound's shape** (`utils/sounds.ts`): two hiragana alone only with a vowel, わ or a small kana second
  (ぐわ, へえ, ぎゃ; `CRY_OF_TWO`); an interjection UniDic tags only with that shape or up to three morae ending as a cry
  does (あちゃー). ほな (Kansai "well then", JMdict 2113470) is no longer a sound; it, うっす and へえ are JMdict words
  dict.db leaves out (next ETL step, with よいしょ). Laughter is a sound shape: one kana said over and over, perhaps after
  another (ハハハハッ, フフフフッ, うほほ).
- **The wave dash as a long mark** (`withLongMarks`, `utils/sentence.ts`): subtitles write ー as ～ (U+FF5E) or 〜 (U+301C).
  Between kana it is matched as ー, and only there may `saidWithEmphasis` drop it (katakana: before a vowel or ン,
  サプラ～イズ → サプライズ; hiragana: before any kana, で～す, いきま～す, すご～く, ず～っと). After kana before punctuation or
  the end it is joined to the piece before (`joinClosingWaves`: へえ～, かな～, まっせ〜). The text is shown as written. A
  closing ～ matched as ー (or a genuine ー dropped before any kana) was tried and dropped: かな～ became 仮名, ゆーか 床.
- **っす** (grammar table, `utils/grammar.ts`): ッス beside っす (is, casual です), んす / んス (explanation, casual んです),
  and a new kind `greeting`: うっす, ういっす, おっす, おいっす and their katakana (hey / yes, sir; JMdict 2262630, 1180540).
  The card notes a table piece whose meaning says "(casual …)" as a spoken form: "Spoken form: ッス = です (is)."
- **Speech written in katakana** (`spokenInKatakana`, `readsAsSpeech`): an unread katakana run, not loanword-shaped (ー
  inside, ヴ, a small vowel that is not the kana before it drawn out: ティ, ファ, ウィ), not a word said twice (バテバテ),
  three katakana or more, with ヲ, or after a kanji (殺ス), is tried in hiragana (`breakdownTerms` asks for those terms too;
  with the analysis, UniDic reads the hiragana text, `HybridOptions.analyse`). Kept only if the runs then have no unknown
  piece, no piece taking kana outside them, no one-mora word, a one-mora particle only inside a run or ヲ (and one piece in
  three at most), no less common kanji word and no katakana word, some grammar (a particle, an inflection, kana after a
  kanji), and fewer unread pieces in the line. ナニイッテルンダソンナワケナイダロウ, ヲ殺ス, ヲスル read; ヒョンニム,
  タッコムタン, カムサハムニダ, バルカン, タリバン, ワンギリ, バテバテ stay as they were. キッツ stays unknown.
- **Cut words** (`annotatePieces(pieces, morphemes, splitAgrees)`, `utils/parse/roles.ts`; the rule in `utils/sentence.ts`):
  no `cut` from a morpheme the breakdown splits rightly: a proper noun (乙骨, 新崎); a compound UniDic has whose lemma is no
  dictionary word, split into words each spelt as the dictionary does or inflected, the last perhaps running on with its
  ending (仕事 + 帰り, ゴミ + 捨てて, 褒め + 言葉 for 誉め言葉, 結び + 直します; not あん + かけ read あの + かく); a command
  and its よ (頑張れよ, UniDic's 命令形 頑張れよ); the past and its って (分か|ったって). 変 + わん, いら + してる stay cut.
- **Measured** (watched lines as written, with the analysis): unread (unknown or cut) in the third file 304 → 239 of 313,
  in the second 148 → 120 of 435; cut-only lines 38 → 20 and 39 → 17 (7 of the 20 are よいしょ). Sounds in the second file
  194 → 194, none lost; in the third 27 → 21 (ほな, and ウ～ン / チャ～ン now read as ウーン / チャン; laughter gained). With
  7.6.5's speaker tags and show terms as well: 174 of 310 and 66 of 435. `breakdown:eval` 92.6 / 84.8 / 58.6% →
  92.6 / 84.9 / 58.9%. `card-parse`: 18 of 7,279 sentences changed, all read: 15 right (切り上げなければならなかった,
  働かないといけない, 乗らなきゃならない, しゃべらなくてはならなかった, 覆わないとダメだ, 借りたりしなければいけなくなる),
  3 label only (かな～ and まっせ〜 with their dash; 大目にみ + なくてはならない "main predicate").
- Still wrong: へえ～ is へ + え～ (へえ is no dict.db word), よいしょ, デメェ, ハァハァハァ, ひと声, だし巻き.

### 7.6.5 Captions and the show's own words (8 December 2026)

From the third `watched-lines.txt` (313 lines of a drama) and the second (anime): two caption problems that are not the
breakdown's fault.
- **Speaker tags and caption rows** (`utils/subtitleText.ts`, shared code, `spokenText(raw)`):
  - A tag is a bracket holding Japanese right after a dialogue dash (`-（部員）うわぁ-（新崎）ほな`; dashes - ‐ – — ― － ─).
    It leaves the text, the dash stays, and the names are `tags`; `parts` is the speech split at the tagged dashes and
    line breaks. 秋紀 was 秋 + 紀=?, 新崎 was cut.
  - A row of nothing but brackets with Japanese (`（携帯電話のバイブレーター）`, `-（大河）-（リン）`) is a caption: it
    leaves the text and is listed in `captions`. A cue with nothing spoken left is `captionOnly`.
  - Not touched: 〈…〉 (text on a screen or a phone, spoken), brackets without Japanese (`(door slams)`, the cleaning's
    sounds), a bracket inside speech, a row's first bracket with no dash (`（大河）うん`, the reader's label).
  - `from` gives each kept unit's offset in the raw text, so readings follow (`clean.ts`).
  - Used in `reader/src/subtitles/clean.ts` (`cleanLine`, so every site and file): the tags become the card's label
    (`新崎・秋紀`), the caption rows `sounds` (shown dimmed); the breakdown never sees either, and a caption-only cue
    is an empty text, never an unread line. Before, a caption row of 12 characters or fewer became a speaker label.
- **The show's own words** (`utils/showTerms.ts`, shared code, `showTerms(lines)`): over one track (or one source), an
  unread stretch (neighbouring `unknown` pieces with no name or sound, so 羂 + 索 is one) of kanji, or of two or more
  katakana, met in at least 2 different cues is a term.
  - Never: a katakana stretch that starts with ー or a small kana (ッス of ウイッス), one that repeats (ハハハハッ,
    ジャジャ, チャッチャッ), or one touching a kanji or katakana word piece (元 + カノ, バケット + リスト). A single
    kana is no term. Kanji of any length count (堯, 髙, 沐).
  - `isUnread(line, terms)` (`reader/src/overlay/unreadLines.ts`) skips a term; `addTrack` and `recordUnread` take
    `terms`. The reader keeps them in the overlay store (`terms`, made after each batch of `readTrack`, no new field
    on `Piece`).
  - Labelled "show word", like "name" and "sound": the word popup (`Popup`, `Overlay.tsx`) and the line card's phrase
    label (`LineCard.tsx`, in place of "not in the dictionary (a name?)"); `gloss(piece, isTerm)`. Study's pieces do
    not know the track's terms and read as before.
- **`lyrics.parser-eval.js`**: cleans each line with `spokenText` first (caption-only lines are skipped, counted), treats
  each `lyrics*.txt` / `watched*.txt` as one source for terms, lists them apart (`TERMS:`; `=term` with `SHOW_ALL`; `CAPTIONS:` and
  one `UNREAD file: n of m lines, k only a cut word` line per file are new). `LYRICS_EVAL_OUT=name.txt` writes beside
  `.etl-cache/lyrics-eval.txt` instead of over it.
- **Measured** (77 speaker tags and 2 caption-only lines taken out over all files; 32 terms; unread lines of the six files, D2's work in the tree as it was):
  | file | before (8 Dec, start) | the tree then, no 7.6.5 | tags and captions | with terms |
  |---|---|---|---|---|
  | watched-lines (3) | 304 of 313 | 247 of 313 | 236 of 310 | 206 of 310 (43 only a cut word) |
  | watched-lines (2) | 148 of 435 | 140 of 435 | 123 of 435 | 80 of 435 (41 only a cut word) |
  | watched-lines | - | 9 of 52 | - | 9 of 52 |
  Top terms: 沐×9 羂索×8 ヒョンニム×8 レジィ×6 ケータリング×6 髙×5 満×5 ドルゥヴ×5 タッコムタン×5 ファイティン×4 堯×3
  鵺×3 彌×3 ユンギョル×3 ムルケ×3.
- **Doubtful** (real words a dictionary lacks, now hidden as terms): ケータリング ×6, カルパッチョ, プレゼン, アメ, ウチ;
  single kanji that are parts of names (満 of 満象, 契 of 再契象, 条 悟 of 五条 悟, 黄 of 黄鶴洞, 耶 of 香耶). A pure
  function can't tell a loanword the dictionary lacks from a Korean word; a word that is wrongly hidden still reads
  "show word" in the popup, so it is seen, and only a show that says it twice hides it.
- Left: the lines of (3) with an unread Japanese piece are mostly laughs and breaths (ハァハァハァ, え～っと, ウ～ン)
  and cut words, for 7.6.1 and the analysis.

### 7.6.6 Kana-only words (8 December 2026)

Subtitle lines still failed on JMdict entries written only in kana that no gate let in (no keb, so `isOpenEntry` never saw
them; no rank, no corpus use, no inflection): loanwords (バケット ×13 lines, ケータリング ×6, ラムネ ×4, バゲット,
カルパッチョ, ビーツ, プレゼン, バイブレーター) and spoken words (よいしょ, ファイティン, うっす, ほな). The reader showed an
unknown katakana run as a "show word" (7.6.5); these are real words.
- **`isKanaOnlyOpen`** (`scripts/etl/jmdict.js`): a kana-only entry whose first sense is not archaic, obsolete, rare or an
  expression is kept when it has
  - a katakana reading of three or more letters and a first sense that is a noun (also する-noun, adjectival noun) or an
    interjection; or
  - a hiragana interjection of three or more letters, not starting with ん (んじゃ took a piece from そんなんじゃ) and not
    ending like a phrase (a sentence-final particle, past た, です, ます: もういい, やるな, そうなんです stay their
    pieces); or ほな (the one two-letter spoken word, a conjunction).
  Shorter ones stay out (ミ, ド, セ, カブ, これ, それ, つ, ても would swallow pieces of other words; 322 katakana nouns of
  two letters or fewer).
- **Tried** (words added, dict.db, `breakdown:eval` recall / precision / complete from 92.6 / 84.9 / 58.9%; the
  base 103,338 words, 82.0 MB):
  - a, katakana nouns and interjections of any length, no hiragana: +31,482, 93.0 MB, 92.7 / 84.9 / 59.1;
  - b, a plus hiragana interjections and conjunctions of any length: +31,681, 93.1 MB, 92.7 / 84.9 / 59.1;
  - c1, a with katakana only when listed by Kanjium or four letters or more: +30,402, 92.7 MB, same; c2, four letters or
    more: +29,555, 92.4 MB, same (both leave ビーツ and ウッス out);
  - kept: three letters or more, interjections only in hiragana, with the ん and phrase-ending cuts: +31,151, 92.9 MB,
    92.7 / 84.9 / 59.1. Every figure is the same, so the cuts were chosen on what they swallow, not on the eval.
- **Measured**: every listed word is now in `words` (バケット is a spelling of バゲット's entry and of its own;
  よいしょ, うっす via おいっす's entry). `qualityBaseline.json` unchanged. `card-parse`: 79 of 7,279 sentences changed;
  of the 35 whose pieces changed, 34 right (ハヤシライス, スウェットシャツ, ちんこ, アイライナー, バイバイ, シカトする),
  1 wrong (アインシュタイン → アイ + ン + シュタイン: the new word シュタイン cuts a katakana run that was whole before);
  44 label-only, 8 read, all better (カマンベール, イグアナ, スキルを were "not in the dictionary"; ペリー, アラン lose
  their name label and read as a topic). Watched lines unread: (3) 174 → 132 of 310, (2) 66 → 63 of 435; the show terms
  ケータリング, ファイティン, カルパッチョ, プレゼン, グラニテブラスト, スンデクッパ are no longer terms.

#### 7.6.7 A Kansai show (8 December 2026)

The fourth `watched-lines.txt` (430 lines of a Kansai reality show, the reader's own unread download): 423 unread after
7.6.1–7.6.6. Shared code; claims from standard references, waiting for the learner's check (`docs/work-plan.md`). Each
fix is a rule or a grammar-table entry for a form, never for a line.
- **ん for の** (`NN_NO`, `utils/grammar.ts`; placed in `utils/sentence.ts`): after a verb's or adjective's last kana, the
  past or な (怒るん？, 洗濯してるん, 食べないんだったら, そんなん, 好きなん), or after a kanji before 中 / なか / 家 / ち /
  とこ (部屋ん中, 俺んち); not before だから or じゃないか (言うんだから is んだ + から). Scored as a one-character table piece
  just above the table's own (`GRAMMAR_WEIGHT` × 1.01), so a word that holds the kana still wins. The card notes it:
  "Spoken form: ん = の (explanation / one)."
- **る said as ん** (`RU_AS_N`, `utils/deinflect.ts`): before の, な, じゃ, ねん or や (分かんの, 触んな, 頑張んな, 変わんのに,
  渋んなら), on a kanji stem or する (どうすんの), and only where no other reading of the span stands (来ん "won't come",
  すすんで). 見ん is both: the negative and 見るの.
- **Kansai forms, labelled "Kansai: …"**:
  - deinflection: the negative へん / ひん (行かへん, 見いひん, 見ーひん; する and 来る's own: せえへん, こーへん, けえへん,
    来えへん) and its past through ん (行かへんかった); かってん, the past that explains (ぶれへんかってん); ておる as とる
    (しとる), Kobe's とう (しとう, only closing a phrase: きっとうまく is きっと + うまく); はる, the light honorific, after the
    ます-stem and (Kyoto) the negative stem (言わはる), and てはる; "must" as なあかん / んとあかん (言わなあかん); へん alone is
    no negative (変, 辺).
  - grammar table: や for だ (`KANSAI_YA`: closing a phrase or before a sentence-final particle, ほんまや, 誰選ぶんや; not
    after い or な: いいや, 生まれるやいなや; not before しない: できやしない), やん, やんか, やんな, やろ, やねん, やで, ねん, んや,
    んやろ, んやったら, せや / そや and their けど, から, な, ろ.
  - the sentence-final わ (`FINAL_WA`, emphasis; every speaker in Kansai) and the eastern べ (`EASTERN_BE`, after a verb's
    or adjective's last kana or だ: いいべ, 分かんねえべ; not 指べ). わ, べ and や never after one kana opening the line (ぐわ!!).
  - the card (`utils/sentenceCard.ts`): "Kansai: 行かへん → へん = ない (not).", "Kansai: やんか = じゃないか (…, isn't it?)."; a
    Kansai step or table piece makes the line casual; やん / やんか are "pointing out", やろ / んやろ a guess, んや / ねん /
    やねん an explanation; these endings and わ, べ, っしょ form their own phrase.
- **Other spoken forms** (`utils/deinflect.ts`, kept to their places in `utils/sentence.ts`): the volitional with its う
  dropped (行こか, 乾杯しよ, しゃべろか: on the verb itself, in kana only on a word written in kana, three kana or more, and
  never over a command or て-form + よ: 入れよ, 頑張れよ, 笑ってよ) or as っ before か (行ってあげよっか, 入ろっか); the short
  causative す on a kanji stem before て or た (書かして, 笑わしてんの, 預からしてもらう; not 腹立たし of 腹立たしげ); ていく as
  てく on a kanji or five kana (持ってった, 染められてく, 食ってくか; never on a ます-stem: 言ってきやがって is てくる's), not
  before a quote (待ってって言った); てる as てっ before から (待ってっから); an い-adjective's stem with っ closing a phrase or
  before って (暗っ, うまっ, 危なっ; in kana three kana or more, not vowels: よっ, おおっ); やがる after the ます-stem (書きやがって,
  見やがる); おめえ / てめー read as お前 / 手前; a suffix inflecting as an い-adjective with no class in the dictionary
  (らしくて, っぽくて; the card calls 良いらしいです a predicate); すいませんでした; grammar-table っしょ, ばっか, っつって,
  っつった, っつってた, でーす, ありがと.
- **A spoken form never hides the standard one**: `deinflect` keeps a way through a form placed by `utils/sentence.ts`
  (`PLACED_SPOKEN`) apart from the standard way to the same word, and the breakdown considers a word once each way. Without
  it 書かせ (also 書かす's command) lost the causative's ます-stem, and 流し込ませ, 弱りきらせ fell apart.
- **ー after hiragana** is the piece before's long vowel wherever it stands, not only at the end (たまーに, 見ーひん).
- **Nicknames before an honorific**: right before ちゃん, くん, さん, 君, たん or っち, a stretch of at most four kana the
  breakdown can't read (from its first unknown piece), or reads only as two one-kana pieces not both grammar, is a name
  (つーちゃん, あもちゃん, まさくん, ザキさん); the honorific after it is no cut word. A word of two characters stops it
  (お母さん, 赤ちゃん, 皆さん), and so does a kanji (泣くん, read 泣 + くん by UniDic; kanji names are JMnedict's).
- **Laughter** (`utils/sounds.ts`): a laughing kana twice is a sound (ハハ, へへ, ふふっ), and laughter may draw its kana
  out (フーフーフー). A whole stretch of katakana the words cut (ハハハ + ハハ) or a hiragana laugh standing alone (はは + は)
  is one unknown piece, so a sound.
- **っ split off a word**: UniDic's particle たって / だって after a verb is the past and its って to the breakdown
  (言った + って, 入った + って, `morphemeEvidence`); with てく, てっ and っつって above, 持ってった, 待ってっから and 行くっつってんだろう read.
- **7.6.6's side effects**: a whole katakana run the words tile only by leaving one kana unknown beside less common words
  is one unknown piece (アインシュタイン, not アイ + ン + シュタイン; also アイムソーリー); a name from JMnedict beats a
  reading as a less common word only (ペリー, アラン); with the analysis alone, a katakana run of three letters or more
  read as a less common kana-only word that UniDic tags as a person's name is that name (ペリー, アラン, ロビン, シーザー;
  not ナン, クマ, タチ).
- **Katakana read as speech** (`readsAsSpeech`): an ending opening a run is no grammar, so ヤンボー is not やん + 棒 and 元ヤン
  stays unread.
- **Measured** (watched lines as written, with the analysis): unread (unknown or cut) in the fourth file 423 → 156 of 430
  (only a cut word 54 → 31), the third 132 → 91 of 310 (19 → 15), the second 63 → 57 of 435 (25 → 22), the first 7 → 7 of
  52; lyrics 0. Names 10 → 72 (つー ×35, あも ×23), sounds 230 → 245, terms 111 → 117. `breakdown:eval` 92.7 / 84.9 /
  59.1% → 92.7 / 85.0 / 59.1%. `card-parse`: 39 of 7,313 sentences changed, all read: 11 わ now "emphasis (sentence end)"
  with the verb before it the main one; 8 ん = の (ないんよ, 洗濯してるん, 食べないんだったら, 掃除したいんやけど); 12 names
  from UniDic (ブッシュ, シェークスピア, ペリー, ディーン, シーザー, アインシュタイン, アラン ×2, ロビン; doubtful: ハムレット
  ×2, a play, and ハリファ of ブルジュ・ハリファ, a building); 3 suffix adjectives (良いらしいです, 秋らしく, リキッドっぽくて);
  見ーひんから, たまーに, よっくんの, 書きやがって, 追い抜いてく.
- Still unread in the fourth file (156): only a cut word 31 (うち + ら ×3, いけ + よ, お + おっ); mimetic words with ッ or ー
  that dict.db lacks, about 19 (ポロッと, ガーッて, サーッて, コソッと, ビビッと, プシュー, キーキー); the show's nicknames without
  an honorific, about 13 (てかりん ×7, おと, あも, つー); slang dict.db lacks, about 24 (メンズ ×2, マブ, エモ, ツーショ, ヤキ,
  ギリ, ちげえ, ウゼえ, マジヤベえ, きめえ, むずい); emphasis っ inside a word, 5 (ほんっと ×3, こっから ×2); an adjective's bare
  stem (すご, あぶな, おもろ, かわい); ん for ない or る in other places (投げんな, 思ってんな, 引き寄せれんし, 子どもん時).

#### 7.6.8 A fifth show (9 December 2026)

The fifth `watched-lines.txt` (155 lines of a cooking drama, mostly standard Japanese with some Kansai): 141 unread after
7.6.1–7.6.7. Shared code; claims from standard references, waiting for the learner's check (`docs/work-plan.md`). Each
fix is a rule or a grammar-table entry for a form, never for a line.
- **Kanji names split into single kanji** (`joinSplitNames`, `utils/sentence.ts`; `unidicProperNoun`,
  `utils/parse/unidicNames.ts`): a run of one-kanji word pieces or kanji unknown pieces (honorifics left out) joins into a
  name where one UniDic proper noun (人名 or 地名, two kanji or more) covers it (礼史, 真柴, 那須塩原, 崎陽, 山田, 軽井沢), or
  where JMnedict knows it (four characters at most) and it stands before an honorific, right after a name, or over an
  unread piece. A 地名 is labelled "place" (`nameLabel`). The honorific after a name is no cut word with 様, さま and 氏
  too (香耶様). The lyrics eval now attaches `.etl-cache/names.db` as the reader does, so JMnedict names count there.
- **Emphasis っ and ー inside a word** (`saidWithEmphasis` / `stressedInside`): ッ after the first katakana mora (ウッソ,
  ヤッバい), ー before イ in a whole katakana run (ヤバーい), っ between kanji (最っ高), っ moved to the end of a hiragana
  word (すっご → すごっ), a run said twice with ッ between (コリッコリ), and a kanji + え-row kana + っ as the rough
  adjective (危ねっ). Tried also when every reading of the span is a placed spoken form (おおっ lost to 多い's stem + っ).
- **Mimetics with ッ** (`mimeticTerms`): katakana ending ッ before と or て is the dictionary's mimetic adverb in kana
  (ピリッと, チャッチャッと: ちゃっちゃと, only an `on-mim` word), else one sound; the quote て after it (ガーッて) is って.
  っぱ + なし (やりっぱなし) is tried whole.
- **Cries and stretched kana** (`utils/sounds.ts`, `utils/sentence.ts`): a cry the dictionary knows as an interjection
  with ッ / ー / ～ after it (おおっ, あらっ, いや～っ, わあーっ); a vowel said again after a word, drawn out (もう～う～っ,
  気い); two or more pieces between punctuation that UniDic reads as one interjection, of a sound's shape or two kana
  (へえ～, うわぁ stays a word), are one sound; laughter with っ between (ハッハ, アッハハッ, あはは), a stutter with small
  kana or っ (ドゥルルルルル, うっうっ), a katakana laugh opening a line before hiragana (ハハッいってらっしゃい), a lone
  katakana mora with small kana (ギョ？).
- **Words kept whole** (`wholeCompound`, `counterAfterNumber` and UniDic's one morpheme in the less-common filter): a
  less common word the known pieces only cut up stands when it is said twice (そこそこ, ついつい), katakana of four or more
  (ミートボール, ワンタン, ルームメート, マウンテンバイク), a noun or adjective of four characters or more mixing kanji and
  kana written as the dictionary spells it (だし巻き卵, もの悲しい, なし崩し, おまんまの食い上げ), a counter right after a digit
  (２か月), or a kana word of three or more that is UniDic's one morpheme there (あんかけ, さいなら). Not an expression or
  interjection (unless said twice), not an `adj-f` phrase or nouns joined by の (広々とした, 先週の今日 stay in pieces), and
  not a verb's ます-stem where a verb goes on (閉め出して, 貼り出した stay verbs; 働き過ぎで, かき揚げが are the nouns).
- **Spoken and Kansai forms** (`utils/deinflect.ts`, `utils/grammar.ts`): Kansai よる after the ます-stem (`KANSAI_YORU`,
  しよる; as よん before ねん: しよんねん); へんく / んく as ない's く (見えへんくなる, 分からんくて); grammar-table あかん,
  せやったら, そやったら with "Kansai: …" card notes; といで (帰っといで, ておいで); the rough adjective with え after its
  kanji (`ROUGH_KANJI_E`, 痛え) and -うい as -いい (`ROUGH_UI`, わりい, closing a phrase only), both `PLACED_SPOKEN`;
  かろう (高かろう), くって (早くって); っと after the volitional (`VOLITIONAL_TTO`, 行こうっと); っぷり, っつったら; てく
  kept where UniDic reads てく (持ってってくれる).
- **Splits UniDic agrees with**: two identical word pieces (テスト + テスト), and a command + よ even when the command
  starts before UniDic's morpheme.
- **Foreign katakana found elsewhere in the track** (`utils/showTerms.ts`): a name of a term's shape met in one cue is a
  term of the whole track (エルヴィス・プレスリー → エルヴィスサンド), and a known term counts even stuck to a word.
  Unknown katakana is never taken as read by itself.
- **Measured** (watched lines as written, with the analysis; the eval now with names.db): unread in the fifth file 141 →
  59 of 155 (only a cut word 42 → 6); the fourth 156 → 115 of 430 (31 → 22); the third 91 → 73 of 310 (15 → 10); the
  second 57 → 46 of 435 (22 → 17); the first 7 → 2 of 52; lyrics 0. With names.db on both sides: 138 → 59, 156 → 115,
  87 → 73, 54 → 46, 6 → 2. Names 127 → 138, sounds 256 → 279, terms 116 → 126. `breakdown:eval` 92.7 / 85.0 / 59.1% →
  92.8 / 85.4 / 59.7%. `card-parse`: 250 of 7,313 sentences changed, all read: about 111 katakana compounds whole
  (ドライクリーニング, キャッチセールス, カップラーメン), 39 names and 9 places from UniDic (山田, 鈴木, 大西 + 幸治, 美羽,
  軽井沢, 高円寺; doubtful: 生麦 as a place, 由希 + 恵 for 由希恵), 8 words said twice, compounds (芝刈り機, 甲乙つけがたい
  as つけ + がたい, もう一人, 何でもかんでも), ２か月; doubtful roles: 一歩一歩 and よちよち歩きし labelled "(particle left
  out)".
- Still unread in the fifth file (59): foreign katakana dict.db lacks, 35 pieces in 34 lines (アサード, トゥルーチャ,
  コンフィタード, ボカディージョ, ウフィツィ, ビルバオ, アメリケーヌ, モンゴウ, タマキガイ, アカザエビ; slang バツイチ,
  イエーイ, グッナーイ); only a cut word 6 (さきイカ ×2, 張りきって ×2, 選びぬいた, お届けもの); UniDic misparses of
  Kansai lines (ちゃうの, やっていかなあかん, 出さへんかって, よう分からんくて); one-kanji names (澤屋, 駿, 明石鯛's 明);
  the nickname みゆ without an honorific; 若いっしょ, 社外秘, お待ちどおさま, お百度.

### 7.7 The whole sentence across lines (Q10)

A lyric line or a Netflix cue is often half a sentence.
- **`utils/lineJoin.ts`** (pure, shared):
  - `continuesAfter(pieces)` looks at the last piece. It continues after:
    - 、, or a step in `OPEN_STEPS` (て-form, で, ます-stem, たり, たら, ば, なら, ても, たって, ながら, ずに);
    - the copula なら;
    - a particle in `OPEN_PARTICLES`, or そして / それから / しかし / つまり.

    It doesn't continue after けど, から, のに, し, って or the final particles, because a speaker ends on them.
    `particleEnds` reads three cases: the softening が, the request ないで, and "if only" に.
  - `sentenceRange(lines, cues, index)` gives at most `MAX_JOINED_LINES` (3) lines, with at most `MAX_GAP_MS` (2000)
    between cues.
  - `joinLines` puts nothing after 、, else a full-width space. That keeps the pieces in 100% of comma cuts.
- **Gate** (`line-join.parser-eval.js`): held-out Tanaka sentences cut at the first inner comma or connector.
  - Precision 98.5% against a bar of 98%, recall 77.3%.
  - Most misses end in a plain word (昨日、), where no form tells.
  - A bare て-request reads as continuing, so the reader only **offers** the join, never makes it on its own.
- **Reader** (`reader/src/overlay/lineJoin.ts`, `useLineJoin.ts`, `LineCard`):
  - "Part of a longer sentence · Show the whole sentence" shows the joined lines with ／ and the joined line's card.
  - `joinedEnglish` joins the English, or is null if any line lacks it; the AI can then translate the joined line.
  - Songs also get "＋ previous line" / "＋ next line".
  - "Looks wrong" keeps the single line, and saved lines stay single lines.

### 7.8 The sense that fits this line (Q11)

- **`utils/senseMatch.ts`** (pure): `matchSense(senses, english, others?)` gives a sense index or null.
  - Gloss words are lower-cased, with stop words and light verbs taken out, lightly stemmed and cut to 6 letters.
  - A gloss word counts only for the one sense that has it; bracketed words count half.
  - The best sense needs 1 and a lead of 1.
  - Never for particles, auxiliaries, copulas or conjunctions, or glosses that explain ("indicates …").
  - `others`, the line's other words' senses, take their English words out first.
- **Gate** (`sense-match.parser-eval.js`): the corpus marks 232,164 words with a sense number.
  - Held-out: **91.3% right when it answers** (bar 90%), answering 22.9% of the time.
  - Naming the first sense is 98.8% right; putting a later sense first, 67.3%. The gold leans to `[01]`, so that figure
    understates.
- **Reader** (`reader/src/overlay/senseFit.ts`): the word popup puts the matched sense first and marks it "· fits this
  line's English", hiding nothing.
  - Only the cue's own English counts (the video's track or the song's translation), and only while English is shown.
  - Never the AI's translation.

### 7.9 Grammar met in your videos (Q12)

- **`reader/src/overlay/grammarTally.ts`**:
  - Per pattern id: `{ met: { "site:video id": lines }, opened, at }`.
  - Counted from `linePatterns` after `readTrack`, in idle slices (`countTrack`). That is about 0.14 ms a line.
  - Opens of the overlay's refresher are counted in `GrammarCard`, once per pattern a minute (`GRAMMAR_OPEN_GAP_MS`).
  - Caps: 30 sources a pattern, 1,000 patterns.
- **Data**: `onigi-reader:grammarTally`, a `history` key, merged in the PC file (`pcFile.ts` part `grammarTally`: the
  larger count per source, the larger `opened`, the later `at`).
- **Study → Grammar → Patterns**: a switch, "By topic · From your videos". From your videos lists the most met first,
  with "met 12 · opened 2", the N level and the lesson. By topic stays the default.

### 7.10 Trying it with the learner

To try by hand: one Netflix episode, one YouTube video and one Apple Music song.
- Open cards from the families in 7.2.
- Use "Show the whole sentence" on a split cue and on a lyric.
- Look for the marked sense in a popup.
- Download the unread lines after watching.

### 7.11 Common words written in kana

A reading match used to count 0.3 of a spelling, so the scraps the same kana hold could win: あした as あ + した ("to do"), こころ as こ + ころ. A common word (20 uses or more in the corpus) of three or more kana
now counts 0.65 to 0.7 as it stands and 0.4 to 0.5 inflected (`kanaWordWeight`). One of five kana or more counts 0.7 however rare. Two kana stay at 0.3: they can be anything.

- **It gives way to a particle** (`swallowsParticle`): 目に|あう is no 似合う, 時は|やる no 流行る, そう|さ no 操作, when the word behind the particle is said far more often.
- **って is the て-form of 行く alone** (`matchesConjugation`). 医者に**なって** could be read as 泣く "to cry" before, in 3.0 too.
- **あれ** is "that", not the command of ある, except after a kanji at the end of a line (光あれ).

The weights were chosen on half of a set of corpus sentences with one word put in kana, and checked on the other half; the result is in docs/japanese-quality.md 5.

### 7.12 Cuts that could be another

`contestedCuts` (`utils/sentence.ts`) looks at the second best way to cut a line. A word in kana is `contested` when another common word overlaps it and that way of cutting scores nearly as well (`SURE_CUT`), as with 日本 and に + 本. It is shown as before and is not
graded (`boundary_conflict`, docs/japanese-quality.md 5). A particle or form next to it is not blanked in the grammar drill either.

### 7.13 Readings the sentence has no place for

Some readings of kana score well and cannot stand where they are. They keep a fifth of their score (`hasNoPlace`, `utils/sentence.ts`), so another cut wins:

- **いる and ある take no object**: 本を何冊か|いました is 何冊|かいました. Not once a verb, が, は or も has come after the を (仕事をこなす能力が|ある).
- **A particle is not split**: ここ|ま|できた is ここ|まで|きた. やっとできた keeps できた.
- **A command closes its clause**: おれ|は is 俺, not a command.
- **つ after a numeral counts**: 三つ|かいました, not 三|つかいました; the した of ました is no word of its own.

The bare stem of a verb gives its place to a noun written the same before が, を, の, は or たち: とげが is 刺, おれたち is 俺. いい has no forms but itself: いく is 行く.
A meaning that is settled does not clear a `contested` cut. A neighbour that names the word does (かぎ before かける).
Pinned by `gradingAudit.integration.test.js`.

### 7.17 How a line ends, set phrases, and the English under each phrase

Found by reading what beginners are shown for spoken and shop lines.

- **The ending says what the sentence is** (`utils/endings.ts`): な after a dictionary form forbids, ないで at the end asks, もんか and たまるか deny, ば…いいのに wishes, ます-stem + な is a casual "go on".
- **な, て and でも by what is around them**:
  - な after たい, an adjective, a past or だ only muses ("…, huh"), also in the middle of a line (聞きたいな聞けないよ); after a
    dictionary form it forbids there only when the verb is said again (行くな行くな). It closes its clause.
  - 遅刻して, また忘れて, 文句ばかり言って complain: left open, no request. Plain 忘れて asks.
  - て on a potential asks with the verb that has that form of its own: のけて is 退ける, not "can step aside".
  - 持ってって, 連れてって, ついてって closing a line are て + 行く; before 言う they are quotes.
  - ついてくる, ついていく: to follow; "keep up" in the potential; 自信がついてくる is gained, おまけがついてくる comes with it. 嘘 makes つく "tell".
  - 誰でも, 何にでも: "anyone", "anything". 食べられる by itself shows both its meanings.
- **A set phrase is one phrase** (気になる, 気をつける; `services/db/setPhrases.ts`, `SentenceBreakdown.setPhrases`): labelled by its verb's part in the sentence, with the phrase's meaning. A grammar point that matches only its particle or verb is not shown.
- **Words that say one thing are one phrase** (`chunk` in `utils/chipEnglish.ts`): もう一回, 飲み忘れた, 降り始めた, 必要ない, 人気のある, 行くことにした, 寝ればよかった.
- **The part a phrase plays settles its English** (`englishByRole`): a request reads as one ("wait", "could you tell"), a て-form before thanks is "for …ing", a negative asked with ？ is "won't you …?".

Where the analysis does not say which is meant, the dictionary's meaning stays. A kind gets a test with a line where it must not apply.

- The English under a phrase keeps what turns the meaning: "isn't …" for じゃない, "don't have to …" for なくていい, "not" inside ふりをする.
  と after a plain verb reads "when …" only when no verb of saying or thinking follows.
- On the PC a word that is a phrase by itself shows the phrase's English under it and in its popup too (`reader/src/ui/lineGloss.ts`), so the line and the card never say two things.
