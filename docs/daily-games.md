# Daily games: the plan

Status: planned 27 October 2026; D2–D8s built 4 November 2026 (the shared data in KanjiApp 2.12.0, five games with
their screens, the crossword, Tama's teahouse); D9, Narabekae's pool and play, built 9 November 2026, and its
screen (D9s) on 13 November 2026 (4.1). Onigi Reader only (the
PC) for now: a **Daily** section in Study (`docs/pc-reader.md` 4.9). KanjiApp gets no screens yet, only the
shared data (7); the phone may get games later, the crossword first (12).

## 1. What it is

Six small puzzles a day, in the spirit of the daily word games, made for Japanese and made from the dictionary the
apps already have. Each takes 2–5 minutes, and each ends on the words it used, so a puzzle leads into the learner's
flashcards. Solving a daily also sends Tama to a teahouse on the road (6).

| Game | In one line |
|---|---|
| **仲間 Nakama** | 16 words, 4 hidden groups of 4 |
| **和同開珎 Wadō** | The kanji in the middle that makes a compound with all four around it |
| **巣 Hive** | 7 kanji: find the compounds that use the centre one |
| **珍答 Chintō** | 7 quick prompts; the rarer your correct answer, the more it scores |
| **クロスワード Crossword** | A kana crossword with kanji, meaning or sentence clues |
| **並べ替え Narabekae** | JLPT 文法 question 2: order the four chunks and find the ★ |

Dropped by the learner: an estimation game (Fermi-style) and a Wordle-style kanji guess.

## 2. Rules

- **The same puzzle for everyone at a level.** Each puzzle is generated from the date, the game and the level
  (seeded like the kanji of the day, `dayIndex` in `utils/today.ts`), so it is fair and the result can be shared.
  The personal part comes after the game (5). Nothing about the puzzle itself is stored.
- **Levels N5–N1, plus Auto.** Auto is the lowest level where the learner knows (or is learning) under 70% of that
  level's core words (`knowledgeSql`). It is fixed for the day at the first open (kept in `chrome.storage.local`,
  key `daily`: `{ day, auto }`; if it is lost, the same data gives the same Auto), and
  each game's level can be changed. Results always store the numeric level.
- **Practice only.** No game writes an FSRS review or a `review_log` row, and none changes a box, so scheduling and
  the streak stay about reviews. A word only enters the queue when the learner saves it (5).
- **Kind.** No broken-streak messages and no timers that can't be turned off. Days played show on a calendar.
- **Puzzles wait** (the learner's choice, 4 November 2026: "I won't be able to do it every day, so why waste it").
  Each game at each level steps through the days one puzzle at a time (`utils/daily/schedule.ts`, `puzzleDay`): a
  tile shows the latest puzzle played while it is unfinished or was finished today, and the day after it once it was
  finished on an earlier day (never past today); a level never played starts on today's. So a skipped day costs
  nothing: the next puzzle is there the next time. Done means finished (won or lost), or a Hive at 一人前 never ended.
  A tile behind today says "The puzzle of Mon 5 Nov · 3 more waiting", and a finished puzzle offers **Next puzzle →**
  to catch up, never past today. The open game keeps its puzzle until the learner leaves it, so finishing never
  swaps the screen. Everything that counts days (the calendar, "3 of 6", the teahouse) counts the day
  played (`playedOn`), so catching up never fills in past days.
- **Free, offline, deterministic.** The generators are code over `dict.db`: no server, no model. Results are shared
  as text (an emoji grid copied to the clipboard).
- **Real data only.** Every word, reading and sentence comes from the dictionary and the Tanaka corpus. No
  hand-written puzzles; a small blocklist (`utils/daily/blocklist.ts`) drops words or groups that read badly.

### 2.1 Pools per level

- **Words**: common words (`words.common = 1`) whose estimated JLPT (`words.jlpt`, the hardest kanji's level) is the
  level or easier, ordered by `usage`, with **corpus usage of at least 3** (JMdict's "common" includes 公子, 中京,
  一女, 外電; the floor keeps 1,730 of 3,033 words at N4). At least one word per group is at the level itself, so
  N3 isn't all N5 words. Kana-only words have no estimate; they join from N5 by `core_rank` / `usage` (the 500 most
  used core words at N5, 1,000 at N4, the whole core from N3). Words usually written in kana (`uk`) can join the
  same way, since the learner never sees their kanji (きれい is 綺麗, and 綺 is on no JLPT list).
- **In kanji-based games** (Nakama, Wadō, Hive): no words usually written in kana (JMdict `uk`, shown in kana by the
  apps, so 先ず can't be in "with 先") and no expressions (`exp`: 事にする).
- **Kanji**: `kanji.jlpt` at the level or easier.
- **Sentences** (並べ替え, crossword clues): Tanaka sentences whose kanji are all within the level.

## 3. The games

Each game is a generator (date + level → puzzle), a checker (rejects puzzles with no answer or more than one), and
a screen. When the checker rejects a puzzle, the generator tries the next seed, so every day still has one.

### 3.1 仲間 Nakama (groups)

- 16 word tiles; select four and Submit. Four mistakes allowed. The groups are revealed in four colours from
  easiest to trickiest (sage, indigo, amber and a fourth from the theme; never vermilion, which marks a miss).
- **Group kinds**, each a query that returns candidate groups with a label:

  | Kind | Example | From | From level |
  |---|---|---|---|
  | Shared kanji | 会社 会議 会話 出会い ("with 会") | `word_kanji` | N5 |
  | A kanji's reading | 一生 誕生 生涯 生じる ("生 read しょう") | `word_kanji.kanji_reading` | N4 |
  | Same part | 海 池 洗う 泳ぐ ("氵 water") | KanjiVG's component tree (`kanji.components`) | N4 |
  | Same sound | 関心 感心 歓心 寒心 ("かんしん") | `words.reading` | N3 |
  | Similar meaning | 早い 速い 素早い 迅速な | `word_relations` (synonyms) | N4 |
  | Looks like a る-verb, isn't | 帰る 切る 知る 入る | `words.conjugation` (v5r ending in -iru / -eru) | N4 |
  | な-adjectives ending in い | きれいな 嫌いな 丁寧な 失礼な | `words.conjugation` + reading | N5 |
  | Transitive (take を) | 開ける 閉める 始める 止める | `verb_pairs`; the checker uses JMdict's `vt` | N4 |

- **Red herrings on purpose**: a word with a reading group's kanji, read another way, in another group (分ける on
  a board with "分 read ぶん"; 経つ beside "経 read けい"). The spike found one in most puzzles by trying a few
  hundred seeds, which takes milliseconds.
- **Checker**: every word fits exactly one of the four labels; a word that also fits another label in the puzzle
  rejects the puzzle.
- **The checker tests what the learner sees**, not how the group was found:
  - Transitive means any verb JMdict marks `vt`. With only `verb_pairs`, 投げる, 学ぶ and 集める sat in other
    groups while "transitive" was an answer. Verbs marked both `vt` and `vi` (開く) stay out of the group.
  - "Same part" uses the part as drawn (KanjiVG's elements: 刂, 氵, 忄), not the Kangxi radical. The radical
    files 前 under 刀 and 帰 under 巾, which nobody sees.
  - A group's four words have different spellings (中 なか and 中 ちゅう both came up once), and in "with 研"
    no two words share a second kanji (研究, 研究者, 研究室 is one idea, not four).
- **Nothing repeats for weeks.** Each kind's groups, and a single-group kind's words, are stepped through in a
  fixed shuffled order by day, so a group only returns when its list is used up. A kind with few groups (homophones
  at N3: たつ and ひ only) is used at most once a week. In the spike without this, N5 got the same 南 千 半 十
  every day.
- After solving, each group shows its label with a short note (the る-verb trap links to the grammar note).
- **Built (4 November 2026, `utils/daily/nakama.ts`), for the learner to judge at the gate:**
  - Tiles are words as the apps show them: kana for `uk` words, な after a な-adjective. So `uk` words can be tiles
    (shown in kana, they can't fit a kanji label); expressions can't. Two tiles never look the same.
  - Every day has a "with X" group (the easy way in) and three other kinds taken in turn from a fixed order, so each
    kind comes as often as the others; of up to 600 boards for those kinds, the checker's first with the most red
    herrings wins. About 70% of boards above N5 have one.
  - **N5 is "with X" only** (kept, 4 November 2026; the learner left it to Claude: pulling N4 words in would break
    the level, and "with X" is the right game for N5): the な-adjectives ending in い have two words at N5 (高名, and 大 only as a prefix), so the
    kind starts at N4. Kinds measured at N4: 196 "with X", 124 readings, 13 parts, 3 meanings, 10 な-い words, 9
    る-trap words, 126 transitive verbs; N3 adds the homophones (ひ, たつ).
  - Single-group kinds with under 28 words (な-い, the る-trap at N4) come every third day, so their few words don't
    return daily; kinds with under 7 groups once a week.
  - "Same part" groups use four different kanji (not 足, 足す, 足る, 足りる). The な-い group takes words that are first
    a な-adjective (大 is first a prefix, 大抵 an adverb).
  - "Similar meaning" needs four words that are all synonyms of each other in WordNet, of one part of speech, and
    leaves out ある, いる, おる, する, なる, できる, やる (WordNet's "be" links 入る, 生きる, ある and おる). Synsets
    sharing three words count once. That leaves few groups (3 at N4); WordNet is experimental (CLAUDE.md item 4).
- Later, if the structural groups feel too hard at N5: topic groups (animals, food, weather) from WordNet's
  lexicographer files (`noun.animal`, `noun.food`). That needs nouns in the WordNet ETL and a dictionary schema bump
  (`SUPPORTED_DICTIONARY_SCHEMA`).

### 3.2 和同開珎 Wadō (the kanji in the middle)

The classic newspaper puzzle: four kanji around an empty square, arrows saying whether the missing kanji comes
before or after each (□→学 means "□学"; 大→□ means "大□"). One kanji makes all four compounds.

- Three puzzles a day, easy to hard. Hints: one compound's reading, then the kanji's meaning (they lower the score).
- **Answer**: type the kanji with the IME, or type a reading in romaji or kana and pick from the kanji with that
  reading (`kanji.onyomi` / `kunyomi`), so no IME is needed.
- **Generator**: a kanji at the level and four partners whose two-kanji common words are at the level or easier.
- **Checker**: no other kanji makes all four compounds in the same directions.
- Centres come in a fixed shuffled order by day (as in Nakama), three a day, so a centre only comes back once every
  other centre of the level has had its turn (in the spike 名, 長 and 使 came twice in a week). The plan asked for 60
  days; the dictionary gives fewer centres at most levels (measured 4 November 2026: N5 37 centres, so 12 days; N4 94,
  31 days; N3 205, 68 days; N2 81, 27 days; N1 93, 31 days). A returning centre gets other partners when it has them.
  Kept (4 November 2026, the learner left it to Claude): more centres would need weaker puzzles (an alternative
  answer, or partners outside the level), and three a day already varies the board more than one centre returning.
  A centre is any kanji at the level with a set of four compounds that only it solves; uniqueness is checked against
  every common two-kanji word, of any level or usage, so a real alternative is never marked wrong.
- Built: `utils/daily/wado.ts` (easy: the centre's 6 most used compounds, middle: 10, hard: any; arrows in both
  directions where the centre has them).
- After: the four words with reading, meaning, known state and Save.

### 3.3 巣 Hive (compounds from seven kanji)

- Seven kanji in a honeycomb. Find common words that use the centre kanji and no kanji outside the seven (repeats
  allowed; **hiragana allowed**, so 生まれる counts with 生, katakana loanword compounds don't). The found words fill
  in, in あいうえお order; ranks 見習い → 一人前 (30%) → 達人 (60%) → 名人 (all) by the share found. A word using
  **three** or more of the seven is marked ◆.
- **Changed from the plan (4 November 2026; kept, the learner left the call to Claude).** The plan said kanji only,
  12–40 words, and a bonus for a word with five of the seven. Measured on dict.db that can't be had: nearly every
  compound is two kanji, so each of the six others adds about two words with the centre (a median of 4–5 words, 12 at
  best; 1 centre of 166 at N4 reached 12), and no common word uses five of seven. Dropping the centre rule gives more
  words, but then the centre is in only 1–2 of them. So the centre stays, okurigana come in, a hive needs 6–40 of the
  level's words (2 or more at the level itself) and the wide-word mark is at three. Centres can be any kanji at the
  level or easier: N5 34 centres (34 days before one returns), N4 123, N3 330, N2 117, N1 167.
- **Answer**: type the reading (romaji or kana); every matching word made of the hive's kanji is accepted. The
  puzzle stays open all day.
- **Generator** (`utils/daily/hive.ts`): a centre from a fixed order by day, then six others chosen greedily for the
  most words (ties: corpus usage, then code point), the same for a centre every time it comes.
- Words outside the level's pool (rarer, or less common words) count as bonus words ✦ but not toward 名人.

### 3.4 珍答 Chintō (rare answers)

Seven prompts, one answer each, 25 seconds per prompt (a Relaxed switch turns the timer off). A correct answer
scores from 10 (the most common valid answer) to 100 (the rarest), by its corpus usage within the prompt's valid
answers.

- **Prompts** are templates over the dictionary, each with at least 20 valid answers at the level: a word with 生;
  a word where 生 reads せい; a godan verb ending in -く; an い-adjective about feelings (WordNet); a word starting
  with か, three kana long; a word with the 氵 radical; a な-adjective; a word with ぎゃ in it.
- **Answer**: spelling or reading, matched through `word_forms`. A reading matching several valid words
  (かんしん) scores the most common one, with "Did you mean…" afterwards to pick the intended word.
- After the round, each prompt shows the learner's answer and its rarity, plus the most common and the rarest
  answers at the level, each with known state and Save. This is the game that sends the most new words to My words.
- **Built (4 November 2026, `utils/daily/chinto.ts`):** prompts by kind (a word with 生; 生 read せい; a godan verb
  ending in -く, -す, -む, … or an ichidan verb; an い-adjective; a three-kana word starting with か; a word with the
  氵 part; a な-adjective; a word with ぎゃ in it), each prompt with 20+ answers at the level. **"An い-adjective about
  feelings" is "an い-adjective"**: dict.db has no WordNet lexicographer files. Scores go by how many valid answers
  are more common (ties alike). Typed answers are matched through `word_forms` (spelling, kana, katakana or romaji).
  Kinds come in turn; a kind with one prompt (the adjectives) every third day. Kept as "an い-adjective"; topic
  prompts wait for the WordNet lexicographer files (3.1, Later). It leaves out 無い (ない) and したい, which JMdict
  lists as adjectives and which were the most common, free answer at every level (`NOT_ADJECTIVE_ANSWERS`).
- **N5 needs 12 answers, not 20** (`chintoMinAnswers`; decided 4 November 2026, the learner left it to Claude): with 20,
  N5 had 15 prompts and each came back every two days; with 12 it has 49 (25 kanji, 8 readings, 8 parts, 3 verb
  endings, 3 kana), and twelve answers still spread the scores from 10 to 100. N4 and up keep 20 (N4 has 82).

### 3.5 クロスワード Crossword

- A katakana grid, as Japanese crosswords are written: one kana per cell, small kana written full size (ャ → ヤ,
  ッ → ツ), ー a cell of its own. 7×7 at N5 up to 11×11 at N1.
- **Clues** by level: the kanji spelling plus its meaning (N5–N4, a reading test), the meaning only (N3), a Tanaka
  sentence with the word masked (N2–N1, from `sentence_words.surface`).
- **Typing**: romaji becomes katakana as it is typed (`utils/kana.ts`); arrow keys, Tab to the next clue,
  Backspace steps back. Check a word or the grid, and reveal a cell (both are shown in the result).
- **Generator**: hand-made symmetric block templates (more blocks at N5), filled by backtracking over the pool's
  readings, seeded by the date. **Checker**: every run of two or more cells is a pool word, no word twice.
- **The spike says: precompute.** Random templates that keep the Japanese rules (blocks never side by side, none in
  the corners, white cells connected) filled 3 of 5 N4 grids at 7×7 (7 ms to 6 s), but 9×9 and 11×11 mostly failed
  or ran past 10 s, and N5's pool was too small for any 7×7. The fills also took weak entries (一 as ヒト, 休場).
  So: a year of grids made at build time with hand-made templates, a fill that prefers common words, then a read
  through the preview; 5×5 at N5.
- **Where the grids live**: `scripts/daily-crosswords.js` writes 400 days per level (template, cells, word ids,
  clues) to `reader/public/daily/crosswords.json`, in the format of `utils/daily/crosswordFile.ts`; the script takes
  an output path so the phone can get its own copy later (12). No dictionary schema bump. After 400 days it cycles
  with a seeded offset; `daily:preview` warns 60 days before the end, and rerunning the script extends it. It is
  rerun when `dict-version.json` changes; old results still show from `result`.
- **Built (D8, 4 November 2026), for the learner to judge at the gate:**
  - **Sizes**: 5 × 5 at N5, 7 × 7 at N4, 9 × 9 at N3 and N2, 11 × 11 at N1. Measured: all fill once the grid has
    enough blocks (about 30 at 11 × 11, no word over 6 kana).
  - **Templates** (`utils/daily/crosswordTemplates.ts`): fixed, not drawn by hand but chosen once: every valid 5 × 5,
    and random candidates at the larger sizes, kept when they filled 6 of 6 tries from their level's pool with at most
    a third of the words two kana long (5 × 5: at most 4 of 8–9). 6 at 5 × 5, 10 at each other size.
  - **Fill** (`utils/daily/crossword.ts`): backtracking, the slot with fewest candidates first, common words first
    with seeded noise, words at the level ahead (or N1 is all N5 words), each use in the last 30 days pushing a word
    back, the last 10 days' answers left out altogether (`REST_DAYS`) unless no template fills without them, a word that would leave a crossing with under 12 candidates tried last (a verb's final ル otherwise starts a
    down word only 類似 or 留守 can fill, every few days), no answer twice. It stops on a step count, not a time, so a
    rebuild writes the same files.
  - **Answers**: the level's pool without particles, auxiliaries, the copula and conjunctions. **Clues**: N5–N4 the
    written word, a spelling only where one reading is used at least 3 times as often as any other, less common
    entries included (一 is いち; 五分 is out, ごぶ and ごふん both used); a kana word there (テレビ, きれい) gets its
    meaning, since written it would be the answer. N3 the meaning. N2–N1 the shortest corpus sentence using the word
    as written, with its kanji within the level, the word nowhere else in it and at least 8 other characters
    ("（　）です。" says nothing), else the meaning. Every clue keeps the meaning, for a hint.
  - **Files**: one per level, `reader/public/daily/crosswords/N<level>.json` (the plan had one file), 4.6 MB in all
    for 400 days (N1 1.9 MB), each entry a short tuple (`utils/daily/crosswordFile.ts`: `packGrid`, `unpackGrid`).
    `npm run daily:crosswords -- [--days 400] [--start] [--out <dir>] [--levels]` (`scripts/daily-crosswords.js`
    runs `services/db/__eval__/daily.crosswords.js`). A rerun keeps every day already in a file and adds days up to
    400 after today; after a dictionary rebuild it keeps the grids up to today (one may be in play) and makes the rest
    again. `crosswords.integration.test.js` checks every grid against dict.db, and fails if the files were made
    from another `dict-version.json`.
  - **N5 repeats** (decided 4 November 2026; the learner left it to Claude): N5's vocabulary is small for a fresh grid
    daily (about 230 words over 400 days). N4 words stay out (the level matters more); instead an answer rests 10 days
    before it may come back, which spreads the words evenly: the most used N5 answer went from 95 days of 400 (車)
    to 36, and at every level a word back within a week went from 420–615 times in 400 days to 10–34.
    `crosswords.integration.test.js` holds under 2% of uses inside the rest.

### 3.6 並べ替え Narabekae (★ sentence order)

As in the JLPT: a sentence with four blanks in a row, one marked ★, and four chunks to put in order. The learner
orders all four (drag, or the keys 1–4); the score counts full orders, and the ★ chunk alone as in the exam.

- Five sentences a day. At N5–N3 each contains a grammar pattern of the level (`utils/grammarPatterns.ts`, found by
  the breakdown as the pattern pages do); at N2–N1, by sentence length and kanji only.
- **Chunks** from the parser's phrases (bunsetsu, `SentenceBreakdown.phrases`; the card's finer phrases where the parse's give
  no window), four in a row around the pattern.
- **Checker**: no two chunks the same, and no two ending in the same particle (they could swap). Then every order of
  the four is scored with `word_bigrams` PMI at the chunk joins; the original order must beat every other order by
  a margin, or the sentence is skipped.
- After: the sentence with furigana, its English (`sentences.english`), the pattern linked, and the sentence card.
- **D9 built (stage 1 on 4 November 2026, the pool on 9 November 2026; `utils/daily/narabekae.ts`)**:
  - `chunkWindows`: four phrases in a row from `sentenceStructure`, with punctuation trimmed. Each chunk is 2–9
    characters, with no sentence ending (か, よ) as a chunk. At least 3 characters of sentence sit around them. The
    pattern is inside, and windows nearest its middle come first.
  - **No word is cut at a blank's edge** (`splitsAWord`): no cut after a prefix (お / 電話) or before a suffix or
    counter (何 / 匹). No cut between a bare noun and the next word (気 / 長に, 人 / ごと) unless the noun is a time
    word or an adverb (毎朝 / 公園で). No cut between a ます-stem and the next word (掛け / 合う).
  - `windowProblem`: no two chunks the same or ending in the same particle. Every other order of the four must score
    at least 1 below the original, summed PMI at the joins, the joins to the sentence around included.
- **A pool file per level, made ahead** (as the crossword's grids are). Finding five sentences that pass takes
  thousands of breakdowns, which the reader can't afford.
  - `npm run daily:narabekae` (`services/db/__eval__/daily.narabekae.js`, `getNarabekaeEntries` in
    `services/db/dailyPools.ts`) writes `reader/public/daily/narabekae/N<level>.json`: each sentence that passes,
    with its chunks in order and the sentence before and after.
  - **N5–N3**: up to 1,500 sentences of 16–44 characters per pattern, shortest first, and up to 60 kept per pattern.
    A sentence with two patterns goes to the one with fewer sentences.
  - **N2–N1**: sentences of 16–40 characters from a fixed sample of 20,000, up to 1,500 kept.
  - **Rerun it** with `-- --analysis 2.1.2` when `dict-version.json` changes, the breakdown is tuned, or the parser's
    weights change (`npm run parser:train`). It needs the parser's local data (`parser:load -- 2.1.2`, `parser:train`), and
    each file records `analysis`. The daily integration test re-derives a sample of each file the same way and fails when the
    files no longer match; on a PC without the parser's data it skips that check and says so.
  - **Chunks from the parse (13 November 2026).** The sentences are broken down as Onigi Reader does (UniDic, roles, the
    phrase parser), and a window of the parser's phrases comes before one of the card's. Against the card's phrases alone:
    N5 223 → 241 sentences (40 → 43 patterns), N4 306 → 357 (51 → 53), N3 894 → 1,015 (85 → 95 with a pattern; `tte` lost
    its one sentence, 君って / 本当に / どう / しようも, which cut a word), N2 1,402 → 1,500, N1 1,377 → 1,500; chunks are a
    little longer (3.2 → 3.3 characters). Read, of the 558 sentences in both whose chunks differ: the parse keeps whole phrases
    (切ったらよいか for 切ったらよ / いか, つけたんですか, 降るという, 仕上げるなんて); a few are worse (途中電車の). Using
    only the parse's phrases lost 6–21% of each pool and 7 N4 patterns, which is why the card's are the fallback.
- **The word rule**: every word is within the level, the level above, or the 1,500 most used core words. The
  pattern's own pieces (はず, みたい), kana function words (お, たち, について) and katakana words (トム, パソコン)
  always pass. Nothing the breakdown can't read passes.
- **The day** (`narabekaeForDay`, pure, from the file):
  - **N5–N3**: five patterns a day from a fixed cycle. A pattern gets a turn for each sentence it has, at most 4 per
    cycle, so one with a single sentence comes up a quarter as often. A day never has a pattern twice. Each turn
    brings the pattern's next sentence.
  - **N2–N1**: five sentences a day in a fixed shuffled order of the pool.
  - The ★ and the shuffle are seeded by the day (`narabekaeItem`; never shown in order).
- **N3 has few patterns** (12 in `grammarPatterns.ts`, 9 with sentences that pass). Their sentences can't fill a
  month, so a level under 150 such sentences also gets sentences without a pattern, every other slot. In 120 days a
  sentence came back after 28 days at the soonest at N5, 32 at N4, 13 at N3, and never at N2–N1 (the pools of 9 November;
  the larger pools of 13 November can only lengthen that). Pool sizes on 13 November 2026: N5 241 (43 of 53 patterns),
  N4 357 (53 of 61), N3 95 + 920 without a pattern, N2 1,500, N1 1,500.
- **Play** (`utils/daily/narabekaePlay.ts`):
  - A move is a chunk index: place in the next blank (a placed chunk moves), set the whole order (a drag), take the
    last one back. Each sentence is submitted once, as in the exam.
  - **Score** is the ★ chunks right (0–5), as the exam counts them; full orders are counted apart.
  - **Solved** means finished with at least 3 ★ right.
  - **Share**: one square per sentence (🟩 in order, 🟨 the ★ only, ⬛ the ★ wrong), "★ 4/5 · in order 3"
    (`narabekaeShare`).
- **It waits like the others** (2): the screen takes its day from `puzzleDay` (`utils/daily/schedule.ts`) and plays
  `narabekaeForDay(file, that day)`; done means all five submitted (`narabekaeFinished`), so the next puzzle opens
  only then, and Next puzzle → catches up, never past today.
- The screen (D9s, 13 November 2026) is in 4.1.

## 4. The Daily view (PC)

```
┌──────┬────────────────────────────────────────────────────────────────────────┐
│ Today│ Daily · Tuesday 27 October                              Level: Auto (N4)│
│ Daily│                                                                        │
│Review│  仲間 Nakama      ✓ 2 mistakes        和同開珎 Wadō    ✓ ✓ ·            │
│ Words│  巣 Hive          一人前 · 14 / 31     珍答 Chintō      410 ·  play      │
│ Kanji│  クロスワード      play                並べ替え         4 / 5            │
│ Lists│                                                                        │
│ ⚙    │  茶屋: Tama stopped at 丸子 for とろろ汁  ·  October ▢▣▣▣▢▣▣…            │
└──────┴────────────────────────────────────────────────────────────────────────┘
```

- **In the rail**: the twelfth section, `{ id: 'daily', label: 'Daily', glyph: '遊' }` in
  `reader/src/study/sections.ts`, with no Alt key (Alt+1 … Alt+0 are taken, and inserting it earlier would renumber
  them); reached from the rail, Ctrl+K and a tile on Today. (The sketch above shows it second; that was before
  the other sections.)
- One tile per game with the state of its puzzle (today's, or one that waited, 2), the level chip, and the month's
  calendar of days played (‹ › for earlier months). A day played is a button: it lists what was played that day
  (`playedOnDay`; a puzzle that waited says whose day it was), and Open shows each as it was left, at the level it
  was played, with its words to save (built 4 November 2026).
- A game opens in the main pane. The word list after a game (5) opens in the detail pane beside it, as the Words
  table does (pc-reader.md 7.4).
- Keyboard first: Enter submits, Esc goes back, Ctrl+Enter shares.
- Daily is in Study's rail (the toolbar popup that showed "Daily · 3 of 6" is gone).

### 4.1 Decided while building (D5, D6, D8s)

- **Solved** (the `solved` flag): Wadō when all three puzzles are solved (giving one up is a finished game, not a
  solved one); Hive from 一人前 (30% of the level's words), recorded as soon as it is reached while the puzzle stays open, finished by
  Done or by finding every word; Nakama when all four groups are found (four mistakes end it, unsolved); Chintō when the seven prompts
  are over with at least four answered (a pass or a timeout scores nothing).
- **Wadō score**: 100 per puzzle, −25 per hint, −10 per wrong kanji, never under 20 once solved, 0 for a reveal. Only the centre kanji
  is accepted (the checker guarantees no other kanji in the pool fits).
- **Saved results** hold the puzzle (Wadō's three, Hive's words, Nakama's board). Chintō's holds each prompt's answer and its most
  common and rarest answers only; a game still going regenerates the prompts (same day, same prompts), and if they differ after a
  dictionary rebuild what is left counts as passed.
- **Preferences** (`chrome.storage.local` key `daily`): `{ day, auto, levels, relaxed }`; `levels` (per game) and `relaxed` (no timer in
  Chintō) are kept from day to day, `auto` is fixed per day.
- **The toolbar** now opens a small popup ("Open Study", "Daily · n of 6") instead of Study at once; the background opens Study at the
  chosen section (`reader/entrypoints/popup/`, `src/daily/popup.ts`).
- **Not in yet**: the kanji's writing box beside each word of the after-game list (5): it shows the known state, meaning, Save and the
  detail pane.
- **The crossword screen** (D8s, `reader/src/daily/CrosswordScreen.tsx`, rules in `utils/daily/crosswordPlay.ts`). One text field takes
  romaji (becomes katakana as typed, `-` is ー), IME kana or katakana; Tab / Shift+Tab move between clues, Space turns across/down, arrows and
  Backspace move. Check word, Check grid, Reveal cell (−4 points) and Give up. Solved = every cell right (reveals allowed); score = cells right
  less 4 per reveal; giving up ends the game unsolved. The saved result holds the grid, so it shows as played after the file changes.

- **The Narabekae screen** (D9s, 13 November 2026, `reader/src/daily/NarabekaeScreen.tsx`, rules in `utils/daily/narabekaePlay.ts`). Loads
  `daily/narabekae/N<level>.json` as the crossword loads its grids, then `narabekaeForDay`; five numbered pills (🟩 in order, amber the ★
  only, vermilion the ★ wrong) and one sentence at a time. Click a chunk or press 1–4 to fill the blanks in order, drag a chunk or a placed
  one onto a blank (pointer events: mouse and pen), Backspace or a click on a placed chunk takes it back, Enter submits (once, as in the
  exam). Chunk and blank buttons never take focus, so Enter always means the screen's own action. **Readings while playing only over kanji
  above the puzzle's level** (the learner's choice: `utils/daily/narabekaeRuby.ts`, kanji levels from `getKanjiLevels`), on the sentence and
  the chunks; a cut segment loses its reading. After a submit: the verdict, the right order, then `SentenceStudy` (shared with the saved
  lines, `reader/src/study/SentenceStudy.tsx`): every piece with furigana, the Tanaka English (no ✦), how it is built and the grammar, with the
  item's pattern found **by id** and shown first, since the reader's breakdown may not find what the pool's plain one did. When all five
  are in: the result, the share text, a pill reopens any reveal, and the words (`narabekaeWords`: word pieces, no particles, auxiliaries,
  copula or conjunctions, `FUNCTION_POS` in `utils/daily/levels.ts`, each marked with its sentence numbers).
- The pool files were rebuilt on 13 November 2026 (two sentences no longer passed after the breakdown was retuned). The learner went on
  without reading the preview first; it stays on the checklist.

## 5. After every game: the words

Every game ends on its words: each with furigana, meaning, known state (`KnownToggle`), the kanji's writing box,
and **Save to…** (My words or a list, as in pc-reader.md 4.7). Shift-click selects several. Clicking a word opens
it in the detail pane. This is how the games feed the learner's flashcards without becoming reviews themselves.

## 6. Tama's teahouse (茶屋)

Hiroshige's Tōkaidō is full of teahouses (丸子's print is a teahouse serving its famous とろろ汁), and every
station had a 名物, a local treat travellers stopped for. So:

- **On a day with at least one daily solved, Tama stops at the teahouse** of the station where it is that day
  (`placeAt(legsWalked)`), and the station's 名物 goes into the stamp book. (The tray beside Tama's basket went with the garden on 13 November 2026.)
- The treats are collected **in the stamp book** (御朱印, `journey/BookView.tsx`; the learner's choice, 3 November
  2026, instead of a separate 名物帳): a station's cell shows its treat once Tama has had tea there, earned the first
  time. Playing again at a station Tama hasn't left (no reviews yesterday) is "おかわり", a second helping: nice,
  but no new treat. So the treats follow the journey, and the journey still comes from reviews.
- On the Journey map (pc-garden.md 4.2, `art/Stamps.tsx`), stations where Tama had tea get a small teahouse mark.
- **Derived, never stored**: the book and the map marks come from `daily_results` (synced, 7) and the journey, as the
  rules in pc-reader.md 4.11 ask. The phone shows nothing new (the learner wants KanjiApp for quick learning), but
  because the data syncs, it could show the treats later without any new data.
- **Data**: `MEIBUTSU` in `utils/meibutsu.ts`, hand-made like `utils/tokaido.ts`: station, treat, reading, a line
  of story, a source and a sprite id. Check each speciality before adding it, as for the gifts. **Built (D7a, 4
  November 2026)** with 18 checked treats: 川崎 奈良茶飯, 保土ヶ谷 牡丹餅 (the 境木 rest stop), 小田原 ういろう,
  箱根 甘酒, 府中 安倍川餅, 鞠子 とろろ汁, 岡部 十団子 (宇津ノ谷), 藤枝 染飯 (瀬戸), 日坂 子育飴, 袋井 卵ふわふわ,
  二川 柏餅, 吉田 菜飯田楽, 桑名 焼き蛤, 四日市 なが餅, 関 関の戸, 石部 目川田楽, 草津 姥が餅, 大津 走井餅. 日坂's
  わらび餅 couldn't be confirmed, its 子育飴 could. The other 37 stations serve tea and 団子 (`DEFAULT_TREAT`).
  The planned gift 姥が餅 (journey.md 3; not in the code as a gift) moves here, since a treat is eaten and a gift
  is kept.
- **Art** (the learner's choice, 3 November 2026): **a few painted treats**, about 10–15 sprites shared across
  stations (団子, 餅, 甘酒, 蛤, …) plus one tray plate, painted by the learner with Gemini and composited like the
  garden (never watercolour faked in SVG). The 14 sprites, the tray plate and the Gemini prompts are in
  6.1; the code ships with ink text in their place until the sprites arrive. Preview with `sharp` in light and dark, as for the garden.

### 6.1 The painted treats

Formerly `teahouse-art.md`. 14 treat sprites shared across the stations, plus one tray plate.
They are painted with Gemini in the same watercolour as the garden's asset sheet, then composited, never faked in
SVG. Until they arrive, the reader shows each treat's name in ink on the tray (D7b).

The data lives in `utils/meibutsu.ts` (`TREAT_SPRITES`; each `MEIBUTSU` entry names its sprite). The tray, the
first tea per station and おかわり are in `utils/teahouse.ts`.

**The sprites**

| Sprite | What is painted | Stations |
|---|---|---|
| `dango` | Three round dango on a bamboo skewer, glazed amber (mitarashi) | every station with no famous treat |
| `jugo-dango` | A loop of string strung with ten tiny white dumplings, hung like a charm | 岡部 十団子 |
| `anko-mochi` | Two soft white mochi, half under smooth dark bean paste | 保土ヶ谷 牡丹餅, 四日市 なが餅, 関 関の戸, 草津 姥が餅, 大津 走井餅 |
| `kinako-mochi` | Two mochi rolled in golden kinako, a little sugar on top | 府中 安倍川餅 |
| `kashiwa-mochi` | A white mochi folded in a glossy green oak leaf | 二川 柏餅 |
| `uiro` | Two slices of pale and dark steamed uirō, set like small bricks | 小田原 ういろう |
| `amazake` | A small earthen cup of cloudy white amazake | 箱根 甘酒 |
| `chameshi` | A lidded lacquer bowl of light-brown tea rice, a small cup of tofu soup beside it | 川崎 奈良茶飯 |
| `tororo` | A bowl of barley rice under a pour of white grated yam, a pinch of green aonori | 鞠子 とろろ汁 |
| `somei` | Two triangles of sticky rice dyed bright gardenia yellow | 藤枝 染飯 |
| `tamago` | A small pot of golden egg foam, risen above the rim | 袋井 卵ふわふわ |
| `dengaku` | Three skewers of tofu with dark sweet miso, a little bowl of green-flecked rice | 吉田 菜飯田楽, 石部 目川田楽 |
| `hamaguri` | Two grilled clams, shells open, a little steam | 桑名 焼き蛤 |
| `ame` | A small packet of amber candy pieces, one unwrapped | 日坂 子育飴 |
| `tray` (the plate) | An empty round lacquered tray with a cup of green tea on it, seen from three-quarters above | every tray |

The cup of tea is on the tray plate itself, so every treat sits beside it.

**Prompts for Gemini**

One sheet, so the 14 sprites share a hand, a palette and a light. If Gemini crowds them, ask for two sheets of 7
with the same style lines.

```
A watercolour asset sheet of Japanese teahouse sweets and dishes from the Edo-period Tōkaidō road, in the same
hand-painted style as a Japanese garden asset sheet: soft wet-on-wet washes, visible paper texture, delicate ink
outlines, warm muted colours, gentle light from the upper left. Each item is painted separately, small and centred
in its own cell of a 4 × 4 grid, seen from three-quarters above, with no table, no shadow beyond a faint soft one,
on a flat pure magenta background (#FF00FF) so it can be cut out. No text, no labels, no people.
Items, in order:
1. three round dango on a bamboo skewer, glazed amber
2. a loop of string strung with ten tiny white dumplings, hung like a charm
3. two soft white mochi, half covered in smooth dark red-bean paste
4. two mochi rolled in golden roasted soybean flour
5. a white mochi folded in a glossy green oak leaf
6. two slices of pale and dark steamed rice cake, like small bricks
7. a small earthen cup of cloudy white sweet rice drink
8. a lidded red lacquer bowl of light-brown rice cooked in tea, with a small cup of tofu soup
9. a bowl of barley rice under a pour of white grated yam, with a pinch of green seaweed flakes
10. two triangles of sticky rice dyed bright gardenia yellow
11. a small pot of golden egg foam risen above the rim
12. three skewers of grilled tofu with dark sweet miso, and a little bowl of rice flecked with chopped greens
13. two grilled clams with open shells and a little steam
14. a small paper packet of amber candy pieces, one unwrapped
```

The tray plate, on its own:

```
A watercolour painting of an empty round red-and-black lacquered serving tray seen from three-quarters above, with a
small cup of green tea standing on its left side and space on the right for a dish. Same style as a Japanese garden
asset sheet: soft wet-on-wet washes, visible paper texture, delicate ink outlines, warm muted colours, light from the
upper left. Centred, on a flat pure magenta background (#FF00FF), no table, no text.
```

**Bringing them in (D7b)**

- Cut each cell out on the magenta key into a PNG with transparency, named after its sprite (`dango.png` …
  `ame.png`, `tray.png`), about 256 px on the long side. Suggested folder: `reader/public/garden/treats/` (the
  reader's garden is SVG so far; this is its first painted raster, so D7b settles the folder).
- Preview the composite with `sharp` before wiring it in: the tray plate with each treat, in light and dark, at the
  size it will show in the stamp book.
- A sprite that reads badly is repainted, not patched in SVG.

**Adding a treat**

Check the speciality first (a print, a city or prefecture page) and put the link in `source`. Use an existing sprite
when the treat looks like one (mochi under bean paste is `anko-mochi`), else add a sprite to `TREAT_SPRITES`, a row
above and a line in the prompt. `utils/__tests__/teahouse.test.ts` checks the order, the sources and that every
sprite is used.

## 7. Data

The one new kind of user data. It goes through the usual checklist (pc-reader.md 15: migration, backup, merge, tests). The migration, backup and
merge are shared code on main, so KanjiApp stores and syncs the results without any screens: a restore or a sync
through the phone never loses them.

```sql
CREATE TABLE daily_results (
  game        TEXT    NOT NULL,           -- nakama | wado | hive | chinto | crossword | narabekae
  day         TEXT    NOT NULL,           -- the puzzle's day, local YYYY-MM-DD (not when it was played, 2)
  level       INTEGER NOT NULL,           -- 5 (N5) .. 1 (N1)
  solved      INTEGER NOT NULL,           -- 1 once the game is finished successfully
  score       INTEGER,                    -- the game's own score (mistakes, points, words found)
  result      TEXT    NOT NULL,           -- JSON: the puzzle's answers and the learner's moves, to show it again
  finished_at TEXT,
  updated_at  TEXT    NOT NULL,
  PRIMARY KEY (game, day, level)
);
```

- `result` keeps the puzzle's answers, so an old result still shows after a dictionary rebuild changes what the
  generator would make for that day.
- **Backup**: format **v14** adds `dailyResults` (v13 is current); v1–v13 still import, and
  `backupFormat.test.ts`'s "v14 is unsupported" case moves to v15. Ships in **KanjiApp 2.12.0**.
- **Finished** means `finished_at` is set (won or lost), not `solved`: the first try counts, so `saveDailyResult`
  (`services/db/daily.ts`) never replaces a finished row, and unfinished saves replace each other.
- **Merge** (`syncMerge.ts`, which must stay commutative and idempotent), per key: a finished result wins over an
  unfinished one; between two finished ones the earlier `finished_at` (the first try counts); between two
  unfinished ones the newer `updated_at`; any tie goes to the lexicographically smaller `result`. Never deleted, so
  no `recordDeletion` and no tombstones.
- **Link**: `checkCompat` (`syncCompat.ts`) compares backup and schema versions, so once this is merged into
  `reader`, a 2.11 phone won't link until 2.12.0 is installed. Install it soon after.
- **No coins**: the shop and its coins were removed on 13 November 2026; a solved daily is its own reward and feeds the
  teahouse (6).
- `backupRoundTrip.integration.test.js` and `sync.integration.test.js` get rows of it.

## 8. Code layout

Shared folders (pure, under the lint rule, tested with node:sqlite against the built `dict.db`); KanjiApp never
imports them, so Metro never bundles them:

- `utils/daily/`: `seed.ts` (date + game + level → a seeded generator, like `dayIndex`), `levels.ts` (pools,
  Auto), `rotation.ts` (a fixed shuffled order by day, so nothing repeats for weeks), one file per game (`nakama.ts`,
  `wado.ts`, `hive.ts`, `chinto.ts`, `crossword.ts`, `narabekae.ts`) with its rules, checker and scoring, and one
  **play reducer** per game (`<game>Play.ts`: moves, check, reveal, score, finished, the `result` JSON; it takes
  kana or kanji, never key events), `crosswordFile.ts` (the grid file's format), `share.ts` (the emoji text),
  `blocklist.ts`. Narabekae's pool file format and its day are in `narabekae.ts` (`NarabekaeLevelFile`,
  `narabekaeForDay`).
- `utils/meibutsu.ts`, `utils/teahouse.ts` (the tray and the book from results + journey).
- `services/db/daily.ts`: `daily_results` reads and writes (main); `services/db/dailyPools.ts`: the pool queries.
- `reader/src/daily/`: the Daily view and each game's screen, which only draw the play reducer's state.

## 9. Quality

Generated puzzles can be flat or ambiguous, and Nakama most of all. So:

- **Preview before shipping**: `npm run daily:preview -- <game> <level> <days> [start]` prints puzzles from today on
  as text, to read a month of them at once (like `breakdown:eval`, not part of `npm test`; `scripts/daily-preview.js`
  runs `services/db/__eval__/daily.preview.js`), and writes them to `.etl-cache/daily-preview/<game>-N<level>.txt`.
- Each checker is unit-tested with hand-made bad puzzles (two answers, a word in two groups, swappable chunks).
- An integration test (`services/db/__tests__/daily.integration.test.js`) generates 60 days × 5 levels of every game and checks: always a puzzle, always one answer,
  the same puzzle for the same date, under the time budget.
- Words or groups that read badly go into `blocklist.ts` with a reason.

## 10. Build steps

D1–D9s are all built (the spike of 27 October 2026: 0–8 ms a puzzle at N5–N3; then the shared data, the generators,
the Daily view and its screens, the treats and the teahouse, the crossword, Narabekae and its screen on 13 November 2026).
How each was decided is in sections 2–7 and 4.1. Nothing is left in this plan.

Checks: the usual ones (work-plan.md 1), plus `npm run daily:preview -- narabekae <level> <days>` and the daily
integration test (60 days × 5 levels: always a puzzle, always one answer, the same for the same date). The
teahouse, the crossword and Narabekae ship in Onigi Reader 0.9 (work-plan.md 5).

## 11. Decisions (confirmed by the learner, 27 October 2026)

- **The same puzzle for everyone at a level**, with the personal part after the game.
- **PC only**: no game screens in KanjiApp, which stays for quick learning. The phone only stores and syncs the
  results.
- **Solving a daily does something for Tama**: the teahouse (6).
- **Dropped**: the estimation game and the Wordle-style kanji guess.
- **The spike's samples are good enough** to build on; planned now, built later (with Study, Phase 8).
- **3 November 2026**:
  - The steps above are saved, not started.
  - The games come to the PC first so the learner can judge them; the phone may get some later (12).
  - The treats are a few painted sprites shared across stations.
  - The treats are collected in the stamp book.

## 12. The phone later (the learner decides after playing on the PC)

The crossword is the likely first phone game; others may follow. Nothing is built for the phone yet, but the PC
build keeps the door open:

- **The rules stay out of the screens.** Generators, checkers, scoring and each game's play reducer live in
  `utils/daily/` (pure, under the lint rule). The reader's screens only draw them, so a phone screen would only
  need a new view.
- **Input is separate from the rules.** Reducers take kana or kanji, never key events. The phone could then use the
  iOS keyboard, or a kana pad for the crossword.
- **Crossword grids in a shared format** (`crosswordFile.ts`). The script would write a second copy under
  `assets/`, loaded only by its screen, never read from `reader/public/`.
- **Results already sync** (`daily_results`, KanjiApp 2.12.0), so a puzzle solved on either device counts once.
  The teahouse stays on the PC.
- **When the learner chooses a phone game**, the "no games on the phone" rule changes in CLAUDE.md (items 6 and 12)
  and in 11 above. The step goes on `main`, with Expo screens and the phone's building blocks (`Radius`,
  `FilledButton`). It would be **step P-D1, the crossword on the phone**, a KanjiApp minor release, Sonnet 5.5 · high.
