# A real parser: plan

Status: planned 8 November 2026, not started. Next step: Phase 0 (the spike and go/no-go, PC only). Decisions so far: the
structure stage is a model learned from a public treebank (no hand-written rules); evaluation uses public gold data
only (the learner is a beginner with few saved lines); size is not a constraint.

## Context

The sentence breakdown (`utils/sentence.ts`) is a Viterbi search over JMdict words. It scores splits by length,
corpus usage and bigram PMI, and has no idea of part of speech or sentence structure. That shows up as:

- **Wrong word for the context:** ない taken as 有る (28 times in the held-out eval), あ as 我, ま as まあ.
- **Particles that can't be told apart:** が as subject vs が "but", から "from" vs "because", と "and" vs conditional
  と, の possessive vs nominaliser.
- **Readings guessed by hand:** 来 こ/き from the next character; 生, 行った, 一日.
- **A hand-made phrase and attachment guess** in `sentenceStructure` (`utils/sentenceCard.ts:190-388`). Here
  `describes` means "the next phrase", and negation scope means "any negative later in the sentence".
- **Grammar points with no marker word** (は…が adjective, noun modification) can't be detected at all.

Today's baseline (`npm run breakdown:eval`, 2,957 held-out Tanaka sentences): recall 91.7%, precision 82.7%,
complete sentences 55%, 2.5 ms per sentence.

**The learner's decisions:**
- **Space is not a constraint.** Expo Go no longer matters, but tests and the PC reader still need plain TypeScript.
- **Learned data, not hand-written rules.** The learner is a beginner and can't check rules, so the structure stage
  is a model learned from a public treebank, not rules written from memory.
- **Public gold data only.** The learner has few saved lines, so it can't be hand-checked; all evaluation uses public
  annotated corpora.

**What we're building:** a parser that runs in TypeScript on the phone (Hermes has no WebAssembly), in the reader's
worker and in Jest. All its knowledge is data built on the PC by the ETL. It is measured against public gold data
before any feature depends on it.

## Approach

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

## Phase 0: spike and go/no-go (PC only, no app changes)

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
5. Write the findings into `docs/parser.md` and decide on the dictionary variant.

## Phase 1: morphology in the dictionary

- **ETL:** a new `scripts/etl/unidic.js` writes `morph_lexicon` (surface, left/right id, cost, POS, lemma, reading,
  conjugation type and form), `morph_matrix`, and the unknown-word classes into dict.db. Tests go in
  `scripts/etl/__tests__/`.
- **Schema:** bump `DICTIONARY_SCHEMA_VERSION` (`scripts/etl/database.js:13`) and `SUPPORTED_DICTIONARY_SCHEMA`
  (`services/db/prepare.ts:11`) together.
- **Lookup:** `services/db/morph.ts` fetches lexicon rows for every substring in one query, the same way
  `services/db/breakdown.ts:99-108` does. The matrix is loaded once (typed array) or fetched by pair, depending on
  Phase 0.
- **Analyser:** `utils/parse/lattice.ts` returns `Morpheme[]` (`surface`, `start`, `pos[]`, `lemma`, `reading`,
  `cType`, `cForm`). It is pure and shared, so it imports no React, React Native or Expo.

## Phase 2: hybrid breakdown

- **Scoring in `breakDownSentence`** (`utils/sentence.ts:198`), through a new optional `morphemes` argument passed by
  `services/db/breakdown.ts`:
  - **Boundaries:** a bonus when a candidate's start and end fall on morpheme boundaries, and a penalty for cutting
    through a morpheme. JMdict compounds that cover whole morphemes, like 読み終わる, are not penalised.
  - **POS agreement:** compare the JMdict `senses[].pos` / `conjugation` with the UniDic POS; a grammar entry with an
    auxiliary or particle morpheme. Weights go next to `CONTEXT_WEIGHT` and are tuned on the eval, never on the
    held-out set.
  - **Readings:** pick among candidates and `alternatives` by the morpheme reading. Furigana comes from it in place
    of the 来 guess (`sentence.ts:181-189`) and the `guessFrom` first-reading fallback.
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

## Phase 3: learned structure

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
  - The phrase starts still drive Narabekae chunks (`utils/daily/narabekae.ts:79`).
  - Update `sentenceCard.integration.test.js` where its phrase indexes change.

## Phase 4: features that use it

- **Grammar patterns:** は…が adjective (L16/L23), noun modification by head (L22), the subordinate-clause subject が
  (L25). These are the points left out today.
- **Reader:** context readings in the overlay popup and lyrics. "Could also be" sorted by the parse. `kindLabel` on
  the breakdown screen shows the part of speech.
- **Local AI prompt** (`reader/src/ai/translate.ts:68-91`): send the real structure; update `EXAMPLE_PROMPT`.

## Where the work goes

- Shared code goes on main (`C:/japanese-app-main`), then is merged into `reader`. KanjiApp never imports from
  `reader/`.
- **New files:** `utils/parse/{lattice,dependency,features}.ts`, `services/db/morph.ts`, `scripts/etl/unidic.js`,
  `scripts/parser/{fetch,train,evaluate}.js`, `docs/parser.md`.
- **Changed files:** `utils/sentence.ts`, `services/db/breakdown.ts`, `utils/grammarPatterns.ts`,
  `utils/sentenceCard.ts`, `components/SentencePieces.tsx`, `services/db/prepare.ts`, `scripts/etl/database.js`,
  `scripts/seed-kanji.js`.
- **CLAUDE.md:**
  - item 2: the new tables;
  - item 4: the data sources, UniDic and UD Japanese-GSD;
  - item 13: "no ML" becomes "dictionary costs and a learned linear dependency model, no neural nets, trained on
    the PC".
- **Licences:** UniDic (BSD option); UD Japanese-GSD (CC BY-SA 4.0, credited in `docs/parser.md` and the about
  screen).

## Risks

- **UniDic's matrix may be too large** to load on the phone. Phase 0 measures it; fallbacks are unidic-lite, a matrix
  fetched by pair, or merging ids that share costs.
- **GSD is Wikipedia text and subtitles are spoken.** UniDic has spoken variants, and the second test set checks
  informal text.
- **Speed in Hermes:** the reader overlay breaks down 200 lines at a time, so the gate is a speed budget per
  sentence, checked on the phone.
- **dict.db growth:** both the phone's first-launch copy and the reader's in-memory load grow. Measure in Phase 0.

## Verification

- **Each phase:** `npm test`, `npm run typecheck`, `npx expo lint --max-warnings 0`. Reader: `npm run reader:test`,
  `reader:typecheck`, `reader:lint`, then `npm run build` and `npm run e2e` in `reader/`.
- **`npm run breakdown:eval`** before and after each phase: no worse, and the gains recorded in `docs/parser.md`.
- **New `npm run parser:eval`:** GSD test segmentation F1, POS and reading accuracy, phrase F1, attachment score, and
  ms per sentence.
- **Pinned tests stay green:** `grammar.integration.test.js` (every pattern in its own example and in the corpus),
  `sentenceCard.integration.test.js`, `deinflect.dictionary.test.js` (untouched), `hints.integration.test.ts`,
  `prompt.integration.test.ts`.
- **On the phone (installed IPA):** time a 30-line subtitle breakdown and the first-launch dictionary copy.
