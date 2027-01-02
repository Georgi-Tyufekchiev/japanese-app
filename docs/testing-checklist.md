# Testing checklist

For automated checks run `bash scripts/check.sh` from the repository root. CI also runs `npm --prefix reader run build`.
For a focused check run `npm test -- --runInBand songReviewFlow explanations.integration translationDecisions`.
Use the sections below that match the change. The full list includes device, browser and multi-day checks.

For a new [iOS build](ios-sideload.md), start in dark mode with startup, data and the guided session. Use a disposable profile for restore checks. For Reader, check real sites, browser prompts and local files manually. Record the build and device with each failure. See [outstanding checks](work-plan.md) for areas still awaiting verification.

## KanjiApp

**Startup and data**
- [ ] The app opens without an error screen; on the first launch of a new dictionary it copies it (a few
      seconds).
- [ ] Settings (☰ → More → Settings) → **Restore from backup** brings back boxes, flashcards, lists (with their words), notes and
      settings; the Today counts match what you had.
- [ ] Settings → **Export progress** opens the Share Sheet and saves to Files.
- [ ] Settings → Sync & backups → **Restore a safety copy** lists a "daily" copy (made at startup); restoring one
      works and adds a "before a restore" copy.
- [ ] Settings → Sync & backups → **Merge a backup file** with an older backup of this device: nothing is lost,
      reviews made since stay, the alert counts the new reviews (0 when the file adds nothing), and a
      "before a sync" safety copy appears.
- [ ] **Restore refuses a notes-only file:** Settings → Restore from backup with `kanjiapp-lesson-notes.json` says it
      holds only lesson notes (or is empty), so restoring would erase your data, and changes nothing (the Today counts are the same afterwards)
      and takes no safety copy; cancelling the file picker takes none either (the safety copy is made only once a file is accepted, just before it is applied).

**Lessons, songs and settings**
- [ ] A lesson's Words part with words not in My words shows **Add to My words**; it opens the Lists sheet with that
      lesson first and ticked (lessons 1–N), and the row is gone after adding.
- [ ] Gap game: miss a word, then open Reels: a question on it comes early.
- [ ] Settings → Speech → Auto-play off: a list's review and Practice's Readings stay quiet; Listening still speaks.
- [ ] Restore or merge a file with other Review settings: furigana, polite verbs and stroke feedback follow at once.

**Guided session**
- [ ] Today: one card with the pattern, 5 / 15 / 30 and Start. Start, then close in the middle of each step: Today says
      "Continue · step n of 4" and nothing answered comes again. Skip works on every step.
- [ ] Writing in the session: the canvas still fits under "Step 1 of 4 · Remember" on the small screen and at large text.
- [ ] Break it down from Say it and For real, and Open in Reels, open over the session and Back returns to it.
- [ ] Play the line in For real plays the right moment of a song; the end screen's minutes look right.
- [ ] Tama's journey → Study today starts the same session.
- [ ] Say it: the pattern (with furigana) stands above every prompt, and the English cues are ones you can say.

**Kanji colours and layout**
- [ ] JLPT colours: N5 blue, N4 indigo, N3 violet, N2 plum, N1 pink, in the rings, the card strips, the filter chips and
      the kanji page's chip; none looks like a box colour (orange, amber, gold, teal, green) or red. Light and dark.
- [ ] Kanji → **Progress**: one "N kanji started" line (no "on the stairs" row, no "Started per level"); the boxes are bars,
      the fullest box the tallest, no digits inside; an empty box is a thin line and still opens its kanji.
- [ ] Under **Your kanji** (Progress, Tricky kanji), an **All kanji** heading with its count starts the grid ("Matching
      kanji" with a filter); tapping a ring or a bar closes the sheet and scrolls to it.
- [ ] Cards: readings read おおきい, ひとつ, でる (no dot); no bookmark; with a JLPT filter on, no strip on top.
- [ ] Kanji page: the readings beside the glyph are the same as the sections below; one with words jumps to them, one
      without is grey. 音 (C) / 訓 (J) unchanged.
- [ ] Example words: the kanji is blue under 音, green under 訓; the toggle is an empty circle, a green check once known
      (also on the breakdown's cards).
- [ ] The header is empty at the top of a kanji page and shows the kanji once the glyph scrolls away; a word opened
      from the page still has ‹ 国 as its back button.

**Answering cards aloud**
- [ ] The navigation panel has no Speak row; Settings → Speech has **Answer cards aloud** and no Speaking test.
- [ ] A word page, a kanji page's example words, a saved line and the breakdown show only the speaker, no mic.
- [ ] Cards answered aloud still work (the item under 2.17.0): the ring follows your voice, a tap stops, "Heard: …".

**Review queues and native input**
- [ ] **Three queues** (Review tab): Writing, Kanji, My words, each with its own count and action; the header total is their
      sum and matches Today. The Kanji queue holds kanji cards only; the Words queue only words that are in My words.
- [ ] **The app adds no words**: a fresh kanji never brings a word card; a word appears in Words only after ★ Add to My
      words, an import or a photo, or after you put it in a list. Put a word in a list: it shows in My words and the
      Words queue (new, within the daily limit). English → Japanese cards exist only for My words.
- [ ] **Review settings** are grouped Writing, Kanji, My words, then **Advanced** (retention, backlog, English → Japanese
      tuning, FSRS parameters); the limits and new-card counts still change the queues, and nothing from 2.16.4 is lost.
- [ ] **Words tab**, idle: the search field, **Breakdown** in the header and **Library** (My words, Lists, Saved lines when any),
      then up to four words of your lesson; no browse list, no chips. Search: results appear; **Kind** (Any, Verbs, Adjectives, Nouns, Adverbs) and
      **Word level** narrow them; Clear restores all.
- [ ] **Today** is the print, the greeting, the plan, your lesson, the kanji, sentence and lyric of the day, then Tricky
      kanji and Backup when due. After a practice session the plan says "· N practised".
- [ ] **Practice sheet** (Review → **Choose a drill**, detail "Started kanji · 20"): each source (Started kanji, My words,
      Lists with its list chips; Lists hidden with no lists); counts 5 to 50; six format chips with a check when on; the
      last one can't be turned off; a format with nothing for the source is dimmed ("none for this source") and returns
      when the source changes; **Start · N** shows the real count; with nothing ready it is disabled with one line. The
      choices are remembered after a restart.
- [ ] **A session**: all six formats appear shuffled, the weakest first, no word twice in a row; each answer is saved as
      given; a flashcard answer is a real review (the card is then due later, and tomorrow it is not in Practice);
      ✕ ends it but keeps the answers so far; the summary shows right and missed; **Again** repeats the misses;
      a tap on a missed word opens its page. A missed compound sets its kanji to Starting.
- [ ] **Old links**: from an old bookmark or widget, `/drills/reading`, `listening`, `cloze`, `compounds` open the session
      with that one format. The list word review (`/drills/words`) still opens from a list.
- [ ] **Practice counts**: a day with only a practice session lights the streak, the journey advances a leg and Tama's
      postcard appears the next day; Today's reviews due and the new allowance are unchanged by practice.
- [ ] **Backup v16**: Settings → Export progress, then Restore from backup (same device): the Practice answers survive
      (misses first in the next session), the Today counts match; an older (v15) backup file still restores.
- [ ] **Sync** iPhone ↔ iPad (both on 2.17.0): practice answers made on one appear on the other (the streak agrees);
      a device on another version is refused as before.
- [ ] **Onigi Reader** (0.11.0 or later) linked to the 2.17.0 phone says it needs updating if it is older than the
      phone's backup v16; after rebuilding it (`npm run reader:build`, ↻ in `chrome://extensions`) the link works.
- [ ] **Cards answered aloud** (docs/speaking.md): an English → Japanese card and a reading card written with kanji show a mic under
      the question; speaking turns the card and the back says "Heard: … · same word"; you still grade. 食べます counts
      for 食べる. Settings → Speech → **Answer cards aloud** off hides the mic; kanji cards never show it.

**Lists, navigation and readings**
- [ ] **Lists ↔ Words:** fresh launch on Today, tap Lists in the sidebar, then Words: Words opens on its first page.
      Go back and forth a few times (Lists, Words, a word, Lists again): Words always responds, Lists never needs
      several Backs.
- [ ] **☰ everywhere (iPad):** on a list, a word page and a kanji page, ☰ sits beside the back button and hides / shows
      the sidebar; swipe-back still works. iPhone looks as before.
- [ ] **Readings on the word page:** 新しい, 大きい, 静か and a kana-shown adjective (凄い, 美味しい) show each kanji's
      reading in this word on the "Written with" tiles (on indigo, kun sage); tiles line up.
- [ ] **Kanji card front:** 大 reads ダイ · おお.きい, 静 セイ · しず.か (no おお- / しず- prefixes). The writing session
      shows On and Kun on their own lines, nothing cut off.
- [ ] **大 is not a な-adjective:** 大 だい shows no な anywhere (Words tab, Readings drill); 静か, 大切 and 暇 still do.
- [ ] **Antonyms both ways:** 古い's "Similar & opposite" lists 新しい and 新しい's lists 古い; no 初 among 新しい's
      synonyms.
- [ ] **Readings drill:** no 午 うま, 行 ぎょう or other rare readings; mostly kanji from your lower boxes; choices have
      no な unless every choice is a な-adjective; 大 never offers だい and おお together.

**New kanji and cards**
- [ ] A writing session with new kanji: each new kanji first shows as "New kanji · meet it, then trace it" (kanji,
      readings and example visible, outline on, stroke order plays). **Practice sheet** opens the sheet; Back returns
      to the same kanji. **Got it** moves on, and the kanji comes back about 3 kanji later as "now from memory".
- [ ] **Forgot** (or Fail after Reveal): straight to "Relearn · trace it" with the parts under the prompt, then without
      the outline, from memory a few kanji later and once more at the end; the header says "Again". A double tap on
      Forgot does nothing extra. **Forgot** and **Reveal** both read on a narrow phone at the largest text size.
- [ ] A pile past **Relearn a day**: after that many are forgotten no other kanji come, and the summary says how many
      wait.
- [ ] Flashcards with new cards: a "New ·" card shows both sides with **Got it** (and **Practice sheet** on kanji
      cards); the same card returns a few cards later to rate. The summary counts only rated cards.

**Today**
- [ ] No gear on Today: Settings is under ☰ → More (the page has a back arrow; there is no Settings tab).
- [ ] The print at the top opens its postcard. The greeting with Tama, then the one card (lesson, today’s grammar, the length, Start) and "Study all · N"; the
      streak is in the header and opens Tama's journey. No screen says "Box 1" (Compounds' result, Tricky kanji).
- [ ] The lesson's name on the card opens the Lessons tab. Kanji of the day sits still; tapping it opens the kanji page and **Back**
      returns to the kanji list. Its source (at the title's end) opens the picker.
- [ ] **Sentence** and **Lyric of the day**: a tap on a word shows its meaning, the meaning row opens the word page; the
      speaker reads the sentence, the play button opens Reels at the line.
- [ ] **Study all · N** runs the writing review, then **Continue to flashcards**, with a plain **Done** under it that ends there.
- [ ] A kanji rated as a flashcard today is not in Writing until tomorrow. A word marked known leaves the Words queue;
      marked not known it is back. Stats, Next 14 days: "N waiting" when something is due now.
- [ ] Tricky kanji and Backup rows only when they have something.
- [ ] Filled buttons (Start, the box bars) read clearly.

**Tama's journey** (`docs/journey.md`)
- [ ] Tama's basket beside the greeting opens Tama's journey (or, the day after studying, the postcard), with Tama's line
      under it. Once earned, the daruma, fan and wind chime show at the end of that line.
- [ ] Journey: Tama's basket, with Yuki beside it from station 3 (Yuki dozes when Tama does); where the road has got to,
      the next souvenir, **Study today** while reviews are left, the newest postcards and souvenirs each with **All**; no
      plants, shelf or kanji tree anywhere.
- [ ] **Postcards & souvenirs** (All): two tabs; the reached stations' prints and the rest as outlines; a postcard shows
      the print, its hanko, the kanji from the trip with "Writing: …" (or "New") and the souvenir if any; "See Tama's
      journey" when opened from Today. Light and dark mode both look right.
- [ ] An old widget (or a link to `/garden`) still opens Tama's journey.

**Lessons tab** (second tab, an open book)
- [ ] It opens on your lesson: "Lesson N ⌄", the heading, then Grammar · Words · Kanji · Lines. With no lesson chosen:
      Lesson 1 with "Set as my lesson".
- [ ] "Lesson N ⌄" opens the chooser at that lesson: ‹ › and any row show a lesson without changing yours.
- [ ] **Reference** (top right): search finds a pattern and keeps the words typed after Back; empty, it shows your
      lesson, Topics and By level (N5 / N4 / N3, Not in the book, with counts).
- [ ] From a pattern, a word or the breakdown opened inside Lessons, Back stays in the Lessons tab; tapping the tab again
      returns to your lesson.
- [ ] Words → Lists → a lesson row, a widget tap and an old link still land on the right page (`/words/grammar` opens
      Lessons, `/kanji/lists` opens Lists).

**Kanji tab**
- [ ] Search by kanji, kana, romaji and English; the **Filter** button's choices update the grid and show above it, each
      removable. There is no Lists button (Lists are under Words); **Tricky kanji** is a plain row under **Progress** when
      there are any.
- [ ] **Select** → several kanji → **Add to list** → **＋ New list…**: the keyboard comes up and the list is
      created.
- [ ] Kanji page: readings, words, note, lists; **Practise strokes** draws smoothly.
- [ ] **Sheet** (on the iPad, with Pencil Mode on): 3 x 3 squares, the first row faded to trace; the palm
      resting on the page leaves no marks; **Undo** and **New page** work.

**Example words of a kanji** (19 November 2026)
- [ ] Kanji page, 行 / 会 / 見 / 書 / 分: the kun'yomi rows show 行く, 会う, 見る, 書く, 分かる first; no "No common words" rows, one quiet "Also read" line under the rows (on'yomi indigo, kun'yomi sage); 生 shows う.まれる once.
- [ ] A kanji's flashcard back and the writing prompt (朝, 犬, 魚): an everyday word (朝食, not 北朝鮮); a word you marked known or put in a list comes first on the card back and in the cue, but not on the kanji page.
- [ ] Onigi Reader, Study → Kanji: the same rows and an "Also read" line; the card back in Review.

**Example sentences** (19 November 2026)
- [ ] A common word's page on the installed app (e.g. 食べる, 友達): 5 sentences with furigana, the word highlighted, "More examples (7)" expands to the rest and collapses again; no visible wait.
- [ ] A proverb sentence on some word's page shows a quiet amber "✦ proverb" tag; no other sentence has one.
- [ ] Cloze drill on Easy: the sentences read naturally and the blank is the word; a saved line of the word comes first when it has one.
- [ ] A lesson page (Lessons → lesson): the Lines under a pattern are readable sentences, not fragments or insults.
- [ ] Onigi Reader, Study → Words → a common word: the same 5 sentences with furigana and "More examples".
- [ ] Narabekae at N5, N4 and N3 (the preview above, then the screen): the sentences are full sentences, not clues or commands; N3 shows only pattern sentences (the pool has no free ones).

**Review tab**
- [ ] "N to review" and the Writing, Kanji and My words rows show what is left; when done a row shows a check, Done and
      "Practise more", and a tap asks **How many?**.
- [ ] Writing review: the readings are spoken as each kanji comes up; the speaker button repeats them;
      Reveal, Pass / Fail, the stamp at the end.
- [ ] Flashcards: turning a card says its readings (kanji) or the word; ratings and the 7-day chart work.
- [ ] The header's sliders button opens **Review settings**; the same sheet opens from Settings → Reviews.
- [ ] The source under Writing opens a sheet titled **Kanji come from**.

**Flashcards and their settings**
- [ ] A word with a saved line sometimes shows the line on the card front, the word marked; the back is as before.
- [ ] Review → **N cards keep slipping** goes through cards forgotten 6 or more times; on the back of such a card the note can be
      edited (check the keyboard does not cover the field) and the lookalikes or same-reading words show.
- [ ] A word card's back shows its pitch accent.
- [ ] After a word's reading card holds a week, an **English to Japanese** card appears (meaning on the front, the
      Japanese on the back); never on the day the reading card is reviewed or due; the daily share caps them.
- [ ] A practice sheet opened from a new card's introduction shows its squares every time (reported once as empty).
- [ ] Review settings: **Most reviews a day** (No limit by default) and **Fewer new cards under a backlog**; the Today
      card and the Review tab say how many reviews wait for later; the widget shows the same counts.
- [ ] Review settings show the remembered share next to the target once 100 reviews count, for writing, kanji
      cards, word cards and English to Japanese.
- [ ] Review settings → English to Japanese: the switch, the target and the daily share (No limit at 0) change what
      comes; **Known needs English to Japanese** lowers the known-word count until the cards are held.

**Words tab**
- [ ] A verb page: conjugation table, pitch accent, pair, notes; a list's **Meanings** / **Forms** review (a noun page shows its copula forms too).
- [ ] Sentence breakdown: paste a sentence → pieces with furigana, dictionary forms and grammar links;
      "N of M words known" under the sentence.
- [ ] Sentence card (breakdown screen, under the sentence): 先生に言われたことを、まだ全然やっていません。 shows
      "A statement · polite", 先生に言われた as a clause describing こと (amber line), "was said", "isn't doing",
      and notes on 全然 + negative and the passive. 何してんの？早く行こうよ。 gets two cards. Tapping a phrase
      scrolls to its word.
- [ ] Spoken forms (2.13.1, breakdown.md 7.4): そんなこと言ったって、しょうがないじゃん。 shows 言ったって as one piece,
      "even if …", with the note たって = ても; うるせえな、わかってるって。 is "rough" with the note せえ = rough さい;
      さっぱりわかんない shows さっぱり + negative ✓; すごいっ！ has no "not in the dictionary" piece.
- [ ] Card rules (2.13.1, breakdown.md 7.5): こんなとこで何してんの (no ？) is "A question"; 別に is "adverb (how)";
      わけじゃないんだから is "because …"; わかってるって says "insisting, or passing on what was said"; 明日休みだって
      "I heard"; 見たことないやつだな shows the 〜たことがある point.
- [ ] Words search, Kind → **Adverbs**: 全然 shows "+ negative", a note and a spoken example.
- [ ] な-adjectives show their な (静かな) in lists, on the word page, flashcards and drills.
- [ ] The back of a word card for よく, たくさん or 分かる shows **Grammar** with the よく / たくさん line; ある shows ある vs いる; 猫 shows none. A tap opens the refresher with no Full page link, and closing it returns to the card.
- [ ] **Counters & numbers**: chips show one counter, one length of time (時間 日 週間 か月 年) or Numbers, Time, Dates at a
      time; cells are one even size (5 across on iPad, 2 on iPhone for counters); amber readings are bold; Numbers starts with
      0 to 10 (れい, し, しち, く as second readings) and 10,000 and up (いっせんまん, いちおく); Prices shows よえん; each counter
      ends with 20, 100 and 何 (はたち for 歳, はつか for 日); つ and days 1-10 have no amber; every time and date table ends
      with its 何 cell; tap readings to hear them; the ? explains amber; Listen opens Number listening (below). Under a counter's name, what it counts
      (鉛筆 pencil, 傘 umbrella) with furigana: a tap opens the word page. **In a sentence** lists where the number
      goes, how long, how often, ぐらい・ごろ and だけ: a row opens its note, example and real sentences, and its grammar
      sheet names Counters & numbers. Onigi Reader's page has the same tables (counters and "How long" with 20 and 100
      columns) and the same In a sentence list beside its pane.
- [ ] **Number listening** (Listen on Counters & numbers): opens on the kind of the chip you were on (a counter →
      Counters, In a sentence → Mix); Numbers shows three sizes. Each item speaks once, Play again and Slower replay it;
      the keypad fills the focused field and moves on when it is full; Check shows the written form and reading, wrong
      parts in vermilion, no praise. Listen for: ついたち / はつか / じゅうよっか, よじ / しちじ / くじ, よえん, さんびゃく /
      はっせん, いっかい never offered as both 回 and 階. The summary says the misses; Again gives other numbers. Nothing
      shows in Stats, the streak or Today.
- [ ] Lessons → Reference → **Making questions**: question words, ways to ask (each opens its pattern's sheet), statements
      turned into questions; an item shows corpus sentences and your saved lines. **Connectors** the same, with sentence
      starters by job and the clause endings.
- [ ] Check the lessons proposed for the new patterns against your book: 〜か after a question word (何か, lesson 13),
      〜も (何も, lesson 6), the rising の？ (lesson 20).

**Grammar and saved lines**
- [ ] "Set as my lesson" changes your lesson, kept after a restart (and synced to the iPad).
- [ ] Reference → N5 / N4 / N3 and "Not in the book" open their lists, grouped by topic, each row with its lesson.
- [ ] Reference → Topics opens each topic page; the line of section names at its top jumps to each.
- [ ] A tap on a pattern opens the sheet (heading, example with sound, How it works); **All notes and examples** opens the
      pattern page after the sheet has gone: the example first, then How it works, Notes, Saved, Real sentences, and
      Previous / Next in course order (which replace the page, Back goes to the list). **Practise this pattern**, where
      shown, starts its exercises.
- [ ] Check the MNN lesson numbers against your book (step through the lessons) and note any that are wrong.
- [ ] Words → Saved lines: lines mined on their own (no word chip) are listed too; a tap opens the line's page
      (furigana, English with ✦ when the AI wrote it, the link to the video, the words, Grammar).
- [ ] On the line page a grammar chip opens the short card; a word opens its page.
- [ ] One lyric saved for two words is one row with both words; its page says Saved for each; deleting it names both
      words and removes it for both.
- [ ] A line saved from a song in the library: **Open in Reels** starts on that line, and Back returns to the line page;
      after the song is deleted the link is gone.
- [ ] Breakdown: a pattern link opens the short card first.
- [ ] Reels with EN on, over songs with and without English: the button is lit only where English shows, dims in place on the
      others, and the English is back by itself on the next line that has it.
- [ ] VoiceOver says "No English for this line" on the dimmed button.
- [ ] After the rebuilt dictionary: 勉強 and 散歩 show N5, 鍵 shows N5, and 成る has example sentences with "become".
- [ ] Reels after the update: a song added before it still opens at the timing you set, and its words still tap.
- [ ] A new song: a word the line leaves open (いる, きり, "-th") shows its meaning but is never asked.
- [ ] Such a word with two possible words: the panel says "Which word?", Save waits until one is chosen, and that one is saved.
      A double tap opens the panel. Save all leaves it out. Undo takes back only what was added.
      Close and reopen Reels: Words still lists the word chosen, and its play button goes to that line.
- [ ] Reels on an eligible phrase with one familiar ending and a matching meaning. Tapping the hint opens Breakdown and retires that cue. An ambiguous lookalike does not trigger it.
- [ ] Reels: a question's clip is as loud before you answer as after, and as loud as the other cards.
- [ ] Reels › Breakdown: every phrase looks the same (phrase, its English, small labels under it); a label opens its grammar. Nothing says "Met" anywhere.
- [ ] Reels with Japanese and English downloaded for Apple's Translate: Ma Cherry (SANA) gets an English line with ✦ by itself after a moment.
- [ ] Gap game with a video, Wait for me on: answer at the pause, right and then missed. The line is sung again from its
      start and runs into the next one without a stop or a chop. Answer before the pause: it is heard to its end, then again.
- [ ] Gap game: the last asked line is heard again before the end screen; Replay on a solved line plays on from its start.
- [ ] Gap game: the top bar says "n right", the end "n of m right" and the start screen "Best n%" after a round.
- [ ] Reels: I know this, then Undo: the word is as before, and after answering its flashcard well it can become known by itself.
- [ ] Preview another lesson, go back to Today and tap your lesson: yours opens. Tapping the Lessons tab instead keeps the preview.
- [ ] Lessons → Lines after saving a line or adding a song: the new line is there without restarting the app.
- [ ] The six tab names on an SE-width or zoomed iPhone, at normal and at the largest text size: none is cut.
- [ ] Songs → Reels: the song up front says Play this song and plays only it; Mix all songs plays them all. At 320 wide and a large text size nothing is cut, and the button does not jump while the words are read.
- [ ] Today and Review with something new: "to study" and "12 due · 5 new" read well at 320 wide and a large text size.
- [ ] Review with a queue empty: "Nothing due" (or Done after reviews) is clear, a row with nothing to practise is off, and Practise offers no more than there is.
- [ ] A fresh install: the kanji of the day and its widget come from JLPT N5; a source you had picked stays.
- [ ] Songs → Reels: Easier first lists the songs you know most words of first. Do the top ones feel easier? Close and reopen the app: the choice is kept.
      The control and its `?` in light and dark, and at the largest text size.
- [ ] Reels → Settings → Questions off, on a question: it turns into its line and the clip goes on. Scroll about 40 cards: no question. On again: they come back.
- [ ] **English from the PC** (songs.md 16): on the PC, Prepare song → Save for phone. On the phone, Songs → Library → the song's menu → Translation →
      Open a PC file: it says how many lines, and nothing changes before Add. In Reels the lines have ✦ English; a question, answered or not, never shows it. A song with a human translation keeps it.
- [ ] The same in flight mode after closing the app: the English is still there. Remove PC English: the song is as before. The file of another
      song says "This file is for other lyrics".
- [ ] **Translate on the PC** (songs.md 18), with Chrome and Ollama open: a song without a translation → Translation → Translate on the PC. It
      counts the lines, then the English is there by itself, and Ollama gives its memory back within seconds (Task Manager).
- [ ] The same, but lock the phone half-way: the PC goes on (Study → Data shows the count), and the English comes when KanjiApp is opened again.
- [ ] With the link off in Settings, Translate on the PC first asks to turn on sync; Cancel leaves it off.
- [ ] Cancel on the phone and Stop in Study → Data both end it and free the memory. With Ollama closed the phone says so, and goes on by itself
      about a minute after it is opened.
- [ ] **Add a song by link** (songs.md 17): paste a YouTube link in Add a song and Search. The right version is first, marked Best match; a tap adds
      it with its video. Try an official video, a "Topic" one and a link shared from the YouTube app.
- [ ] A long phrase in a Breakdown breaks between words, never inside one (喜び), and を stays with its word.
- [ ] **No freeze after an update**: right after installing a build, open Reels and the gap game: the app answers at once while the songs are made again.
- [ ] **Reels, no freeze**: stay on one reel with a fan clip until the clip has gone round a few times, then swipe on: still smooth.
- [ ] **Problem log** (Settings, last row): open it. After a freeze or a crash it has an entry with the screen and the time; Share gives a text file without lyrics or keys.
      Closing the app yourself adds nothing.
- [ ] **AI help** (ai-explanations.md; the first build with the keychain): Settings → AI help → Claude or ChatGPT → paste the key → Save key. It says Key saved
      and never shows it again, also after closing the app. iOS doesn't offer to save it as a password. A wrong key is refused.
- [ ] Reels → a line's Breakdown → Explain: a short lesson, ✦ and the model's name; Breakdown in the switch brings the phrases back. AI help → This month went up a little. The same line in
      flight mode, after closing the app: still there. A line without one in flight mode: "Can’t reach …", and This month did not change.
- [ ] The answers themselves: do they say why the line is said that way, and not only what each particle is? Is a line whose sentence runs over
      from the line before understood? ⋯ → Ask again names the model it goes to: is Claude better on difficult lines?
- [ ] **The limit**: set $1.00, choose Claude Opus for Prepare songs, pick many songs, Prepare: it stops at the limit by itself and says so, and Explain refuses too.
- [ ] **Prepare songs**: pick 2, Prepare: the question says how many lines and the most it can cost. Stop, Continue: it asks again with a new amount; close and open the app: it waits for Continue.
- [ ] ⋯ → Open ChatGPT, Open Claude: the question is there. Does the app or the site open?
- [ ] **Asking further**: More simply, Another example, Ask… → Why に? and My own question (the box opens over the sheet). Each answer appears where the buttons were;
      close and open the line: the answers are there, folded, also in flight mode, and This month doesn't grow.
- [ ] **Explanations in a backup**: after explaining a line and asking one follow-up, save a backup. Restore an older one: the explanation and the answer are still there.
- [ ] **Breakdown**: the sheet is about one screen long. The five buttons at the side fit (no Words), also over a line with a cover.
- [ ] **Like** in Reels and the gap game: the heart fills and the line is in Songs → Reels → **Liked**, not in Saved lines; the heart again takes it back. Liked → Play
      goes through those lines only, and round again; a tap on a line starts there.
- [ ] **Your own videos in Reels**: Settings → hold **Problem log** → a song → **Add video** → choose one from Photos. The small screen plays it; **Play in Reels**: it moves in silence while the
      song sings, and the sound never stops or gets quieter. Try a vertical, a square and a wide one, and Fill screen. Pause, swipe on and back, leave the app and come back.
- [ ] **Its space**: Free up space, then Choose it again. iPhone Storage goes down and up again. After an update of the app the videos are still there. Flight mode: the picture still plays.
- [ ] **A YouTube link** on a song, one app's clip turned off: Reels follows both.
- [ ] Explaining a line puts it in **Saved lines**, under Explained, and leaves its heart empty. Its page: Open in Reels plays that moment; light and dark both look right.
- [ ] **Reading an explanation**: the readings over its kanji are right and the text looks calm, also at large text. When it speaks of the line before or after, that line is
      shown above it, and never one it doesn't speak of. In the Breakdown sheet the line stays at the top, whole, while the rest scrolls.
- [ ] **AI help → How it explains**: change the text, Save, Ask again on a line: the answer follows it. The keyboard doesn't cover the text or Save. Use the default brings it back.
- [ ] **Gap game**: no line is hidden any more; every gap shows its four choices from the line's start. Build the line and Line meaning are still there.
- [ ] **Gap game, line before and after**: ⏮ from an answered line plays the one before and goes on without a question; a line not answered asks as ever. Tap ⏮ or ⏭
      several times quickly: the video and the line on screen stay together.
- [ ] **Gap game → Pause**: the video stands still, ⏮ and ⏭ change the line without playing, Play goes on from the one on screen. Breakdown is there on an answered line only.
      Pause also after an answer while the word card shows, in the middle of a Replay, and with the phone locked meanwhile.
- [ ] A song with a translation → Find, another version, a pasted text: each asks before it replaces the one there.
- [ ] **Saved lines**: sections fold, the newest is open; search (also by English, in sections never opened) and Explained find the right lines; a big library scrolls well; at 320 wide and large text nothing is cut.
- [ ] Empty library shows Add a song. When starter albums exist, Add albums opens the picker and cancel returns to the empty state.
- [ ] On a fresh profile each cue stops on completion or after three displays and leaves the line tappable. Also run the [returning profile and cue checks](reels-phone-plan.md).
- [ ] VoiceOver reads the rows of "Which word?" as a choice, with the meaning.
- [ ] A saved line from a song (Apple Music) opens the song on music.apple.com.

**Stats**
- [ ] **In your songs**: the page can be scrolled while it says Reading your songs…; how long is that the first time, and the second? Kanji, Words and Grammar change the number, the bar and the five rows; a row opens its page.
- [ ] **See all → Most met**: the order makes sense, known ones have a check, Hide known leaves the rest. Light, dark and large text.
- [ ] **In practice**: the bars match how it feels; a pattern under Grammar missed most opens its page.

**My words, known words, lists, import**
- [ ] A word page: **★ Add to My words** and **I know this** toggle; the Review tab's Words queue counts the word's card.
- [ ] Words → Lists → **Import words** → a Shirabe Jisho TSV: words found, list created, My words filled.
- [ ] After the flashcards of the day, the summary offers **My words · N waiting**.
- [ ] A list's review has **English to Japanese**; the three buttons fit in a row on a small phone.

**Installed app only**
- [ ] Widgets (`docs/widgets.md`): Settings → Widgets says how to add them; Today and Kanji of the day
      show on the Home Screen and the Lock Screen. Their taps land where they did: the Today widget on Today, Review
      on the Review tab, the kanji of the day on its page, Tama on the journey or the postcard.
- [ ] **iPad sidebar:** the six tabs (Today, Lessons, Kanji, Words, Songs, Review), Lists and Stats are a column on the
      left with labels, the journey and Settings under More; the column is narrow (about 220 pt) with larger labels; writing reviews and the practice sheet are full screen with no column beside the
      canvas; the Pencil draws there as before; the phone keeps its bottom bar. Note if the column looks wrong.
- [ ] **Merge the lesson notes** (`kanjiapp-lesson-notes.json`, from `.private/lesson-notes/`): Settings → Sync & backups →
      Merge a backup file; the alert counts only notes, nothing else changes (Today counts, lists, My words, saved lines
      the same), a "before a sync" safety copy appears. Lessons 1-12 then show their notes words (with the table's
      example under each) and "From your notes" lines; merging the same file again changes nothing.
- [ ] Pencil Mode with Apple Pencil: once the Pencil has drawn, the resting hand leaves no marks.
- [ ] Breakdown / Paste kanji → **Text from a photo** reads a screenshot.
- [ ] Sync (`docs/sync.md`): Sync on for both iPhone and iPad, both open on the same Wi-Fi → Connected; a
      review on one shows up on the other after Sync now; a word removed from My words stays removed.

**Sound**
- [ ] Audio plays with the ringer switch on silent; Settings → Speech **Test** uses the chosen voice.
- [ ] Settings → Speech → **Auto-play in reviews** off: reviews stay quiet, speaker buttons still work.

**Over several days**
- [ ] **Streak:** study on two days in a row → 2 days. The next day it still shows 2 with "study today to
      keep your streak"; skipping a whole day resets it to 0.
- [ ] **Day 2:** a kanji graded **Fail** yesterday (Starting) is due; one graded **Pass** from New (Familiar) is
      not (due on day 4). Flashcards rated **Good** or **Again** for the first time are due again.
- [ ] **Day 2:** the daily new-kanji and new-card allowances start fresh.
- [ ] **Writing failure → flashcard:** fail a kanji whose flashcard is due later: it shows up in today's
      flashcards.
- [ ] A review late in the evening counts for that day; the kanji is due the next morning.
- [ ] **Tama's journey:** before studying Tama naps in the basket; after a review it peeks out ("N more
      reviews…"), and with the day's set done the basket holds a note. The next day Tama is back with the next
      station's postcard (and a gift at stations 2, 5, 9…); a day without study only means a nap.
- [ ] **Sideloading:** after 7 days SideStore's **Refresh All** keeps the app working and the data intact.

**Lists and words from a photo**
- [ ] Words → Lists: My words is the first row (its count); the search finds a word by 食べる, taberu and eat, with a
      chip per list (and ★ My words); a list's page and My words filter in place ("No match in this list").
- [ ] Words from a photo (Lists, a list's page, My words): a screenshot of a lesson's word table finds its words
      (readings in brackets, a reading in the next column), "Already there" unticked, the example sentences' other
      words listed unticked; Add to My words, a list and a new list; the word page shows the example "From a photo".

**Design pass**: once in light mode and once in dark, on the iPad and on the phone.
- [ ] Today: the tab says "Today"; no boxes; the streak is amber in the header; the kanji of the day is a large still
      glyph, it opens its kanji, and its source opens the picker (reachable with VoiceOver too).
- [ ] Today with nothing due: "Nothing due yet" with **Open Review**. With the dictionary or stats failing (hard
      to force), **Retry** reloads.
- [ ] Today's backup reminder is one row, low on the page, its title amber, with a **Back up** button.
- [ ] Kanji tab: **Progress** (JLPT rings, the box ladder) opens in a sheet. A tap sets the filter and scrolls the grid to
      its heading; the rows hide while searching; Set box updates it.
- [ ] Review: queues (Writing, Kanji, My words) are rows with their count or Done; a tap starts them; the Writing source
      sits under its row and opens the picker; "more due outside" shows when it applies.
- [ ] Section titles are sentence case everywhere (Today, Review, kanji and word pages, Words tab, My words, Saved
      lines, breakdown, journey, postcard, Settings); tags and status labels stay uppercase.
- [ ] No tinted icon squares on the Words tab rows; the Listening play button stays tinted.
- [ ] The Breakdown's Sentence card, Recent sentences and the sentence preview are sections, not boxes.
- [ ] Tab bar: labels are readable and not cut off. Drill prompts (Compounds, Fill the gap, Listening, list word
      review) are a good size; default furigana text is a little smaller than before.
- [ ] No combo badge in the session, flashcards or any drill, however many right in a row; the "n / N" counter stays
      centred.
- [ ] VoiceOver: the two-finger Z closes every sheet; Today's progress bar reads as a progress value; the split rows
      (saved lines, the word rows on a kanji page, the breakdown header, こそあど rows) read as a row plus separate
      buttons; Review's rows read their count; canvases and badges read their labels.
- [ ] Largest Dynamic Type on Today and Review: nothing is cut off, rows wrap, chips and button labels stay inside.
- [ ] A kanji page opens with the kanji, its meaning and readings; the ⋯ in the header jumps to **Your progress**
      (box, I know this kanji). The word page's sections have no boxes.
- [ ] Buttons: Pass / Fail / Reveal and the four flashcard ratings read easily; **Hard** has dark text on amber.
      Small coloured text (errors, readings, chips, links) reads easily in light mode.
- [ ] The box bars and chips: Starting is orange, Familiar amber, Confident olive gold; no box looks red. The
      same colours in Onigi Reader's chips.
- [ ] Writing tools: Outline, Grid and Pencil show "on" with a filled disc, not only a colour. On a narrow phone Grid and Pencil
      are under **…**; on an iPad they are in the row.
- [ ] Settings → Larger Text at the largest size: a writing review still shows Reveal, then Pass / Fail, below the
      canvas and on screen (the canvas gets smaller, the prompt may scroll); try an iPhone-SE-size screen if you
      have one.
- [ ] Settings: the backup actions are rows; the two restores say "Replaces your data".
- [ ] Breakdown: grammar pieces are underlined in grey (no longer red); verbs, い and な keep their colours.

**Lesson page**
- [ ] Lessons, and a lesson row on the Lists page, open the page.
- [ ] The page opens on Grammar (every pattern, numbered). The Grammar · Words · Kanji · Lines tabs stick to the top once
      the lesson's head scrolls away (opaque, nothing shows through, also on iPad); a part chosen while scrolled starts at
      its top; changing lesson keeps the part.
- [ ] Words: **Review words** is the one filled button; the words are in open groups by kind (no "From your notes"
      group); Add words from a photo and "Also from your list" come last.
- [ ] A lesson with notes (1-12): the notes words sit in their kind with the table's example under each (a tap opens its
      breakdown), and Review words includes them; the notes are not in My words, lists or flashcards.
- [ ] Only the started kanji of the lesson's words are listed; with none started a quiet line says so.
- [ ] Lesson 12 (has presets): Grammar, Words, Kanji and Lines all filled. Lesson 49 (none): the patterns, and the add
      button in Words; each empty part says so in one sentence.
- [ ] Words: な-adjectives amber, い-adjectives sage; known words marked.
- [ ] Tapping a pattern opens its sheet.
- [ ] Add the lesson's word table from a photo: the destination is "MNN N · words"; afterwards the page shows the new
      words and their kanji.
- [ ] Practise writing: only the started kanji of the lesson's words (no new kanji are introduced).
- [ ] Review words, English to Japanese and Forms: each opens the lesson's words in that mode.
- [ ] The lesson's drawing sits beside its heading and goes at large text sizes; VoiceOver passes it by.

**iPhone and iPad only** (nothing here can be tried in tests)
- [ ] Headers: Today, Lessons, Kanji, Words, Songs, Review and Stats have ☰, a large title and at most one action. Every
      deeper page has the native header: Back works, swipe back works, and no page is left without a way out.
- [ ] **Back returns where you came from**, by the arrow and by the swipe: a list → a kanji; Lists search → a kanji;
      a word → its kanji; a lesson → a kanji; Today → kanji of the day, a word of the sentence, Tricky kanji; Review →
      Study history; Settings → My words; a postcard → its kanji; a kanji → one of its lists; Lists → the lesson page.
- [ ] A missed kanji or word on a practice's results, and a pattern from the grammar drill, open their page, and Back
      returns to where the practice was started. A pattern opened from the reels returns to the same line.
- [ ] Pages opened that way have no tab bar: their bottom button and the Select bar keep clear of the home indicator.
- [ ] Sheets: each slides up, closes on the dimmed page and on a drag down of its handle, and a prompt or page it starts
      appears after it has gone.
- [ ] Keyboard: in New list, Import words, Paste kanji, Words from a photo, the note and sentence fields and the searches
      the field and the button stay reachable; dragging the list puts the keyboard away.
- [ ] VoiceOver on each tab and on a kanji, word, lesson and pattern page: the order follows the screen, headings are
      read as headings, each row reads once with its value, and its separate buttons are reached after it.
- [ ] Largest text size on each tab, the kanji page, the lesson page and a sheet: nothing is cut off or overlaps, and
      no Japanese is truncated.
- [ ] **After 3.0**: swipe back from a detail page; a sentence with typing in it asks "Discard this sentence?" on Cancel and on a
      swipe down; the keyboard never covers My note; a word removed from My words in Reels asks when its flashcard goes too.
- [ ] **After 3.0**: every kanji screen of a session keeps its place (Reveal, rating, Next don't move the prompt); the four
      ratings and Pass / Slip / Fail feel different (haptics); Reels and the gap game read well over a bright video.
- [ ] Tab bar: all six labels show whole, also on a small phone; the active one is bolder; VoiceOver says "Review, tab,
      6 of 6". Stats is not in the bar.
- [ ] iPad: ☰ hides and shows the column and it stays so after a restart; deeper pages keep Back beside ☰; a word opened
      from the Kanji tab is a full page; grids and lists fill the width sensibly.

**What may be graded (24 December 2026)**
- [ ] Open a song imported before this build: it opens as before (made again once), with its timing, saved words and saved lines.
- [ ] Reels: meaning choices are whole ("no, thank you"), fit their buttons, and no card shows an empty choice.
- [ ] Remember and the gap game's review still ask words; a word that is not asked is just shown.
- [ ] A flashcard whose saved line does not hold the word shows the dictionary's example; the saved line is still in its list.

### Song translations and explanations

Use invented lyrics with a repeated chorus. Before a restore test, export a backup and use a disposable profile.

- [ ] In Library → Translation, try a supported page link, pasted text and a missing translation. Check the first verse, chorus and a split line for drift. Check the source link.
- [ ] In Reels, check a listening question starts at the right word. At the end of a clip, check playback continues. Check grammar on a known word and the destination of Save and Save all.
- [ ] In Breakdown, compare a disagreement. Keep one original, accept another suggestion and edit only the second chorus. Check Undo and restore the current source.
- [ ] Reopen offline. Check the chosen English in Reels, a lesson and a linked saved line. Independent saved English should remain intact. Check a quiz and the gap game for answer leaks.
- [ ] With mocked responses, pause a multi-request review. Resume with a fresh estimate. Completed lines should cost nothing. Confirm a retry warning for an interrupted charge and check private wording stays local without consent.
- [ ] Sync with an updated Reader and a second phone. Resolve two offline edits, sync again and verify the losing edit stays resolved. Check an older backup preserves the decision.

## Onigi Reader

After `npm run reader:build`, press ↻ on Onigi Reader at `chrome://extensions` and open a new tab (the extension only
reaches pages opened after it was loaded). Study itself is checked by `npm run e2e`; these need a real Chrome.

**Study**
- [ ] The toolbar button opens Study; Today shows your data (merge a phone backup in Data first, once).
- [ ] ? (or Keys at the foot of the rail) lists every key on one small card, three groups; Esc closes it.
- [ ] The theme switch at the foot of the rail changes light / dark at once and stays after a reload.
- [ ] Close Chrome completely and reopen it: Study still has your data.
- [ ] Data → PC file → Download the PC file, then remove the unpacked extension at `chrome://extensions`, load it again and
      Load a PC file…: the shop, Stats history, looked-up words and your overlay settings are back (merge a KanjiApp backup
      for the rest). Loading the same file again says "Nothing new in this file."
- [ ] Data → Backup folder → Choose a backup folder…: the folder gets today's `kanjiapp-backup-…` and `onigi-pc-…` files
      (pc-reader.md 6.2). Close Chrome and reopen it, open Study: Today shows "Allow the backup folder" (unless you chose
      "Allow on every visit"); one click writes the day's copy. This needs a real Chrome: the e2e can't answer its prompt.

**Learning flow and desktop redesign** (`pc-next/README.md` As built; never seen in Chrome)
- [ ] `npm run e2e` passes (new and changed checks were only syntax-checked).
- [ ] On your monitor, at 1280 px wide and at 125% zoom: every page reads well, nothing scrolls sideways, Settings can be
      reached in the rail. Light too.
- [ ] Mined lines, far down a list: → on a grammar row, a word there, then Back twice: same line, word, scroll and focus. The
      same through Open in Breakdown, and with Alt+← / → pressed quickly. Reload, then Back: no error.
- [ ] A pattern shows Your line first. Try another example: no English before Reveal; Space, 1, 3 and Esc work; leave by a
      word and come back to the same answer. The same from a row in Mined lines.
- [ ] A mined line saved with readings in brackets (a song): open one of its patterns. Your line is first, with its English and ▶.
- [ ] Breakdown: Save line on a new sentence, then open it again: "✓ In Mined lines", with the same English.
- [ ] A line with a clip: ▶ plays the line, the speaker the computer voice. Compare under a line with two Englishes.
- [ ] Words: drag rows over More lists; it opens, and a drop adds them. Kanji: Meanings / Compact keeps your place.
- [ ] A round: the card and the rating buttons stay put; a long answer scrolls; the pen writes where it touches.
- [ ] Settings: type a number, go to another section and back. Data: a folder that needs a click says so in the list.
- [ ] Japanese typed with the IME in Words, Breakdown and Ctrl+K: Enter and Esc that end a conversion do nothing else.
- [ ] Over YouTube, Netflix, Apple Music and any page the colours and sizes are as before.

**Prepare song** (needs Ollama with the chosen model, and the AI on in Study → Settings)
- [ ] A song with LRCLIB lyrics and no English: ✦ Prepare song (under the Timing row) says how many lines; nothing loads before
      Start. With "Found before song numbers were kept", press Look it up again.
- [ ] Start counts up. Stop, then Resume: it goes on from where it was. At Ready, Show English: each line has its own
      English with an amber ✦, a repeated chorus too, and nothing shows under the line beside it.
- [ ] Close Ollama, reload the page: the English is still there. Turn the AI off in Settings: it goes. Turn it on, then
      Remove prepared English: the panel is as before.
- [ ] Save for phone downloads `onigi-english-<title>.json`, on YouTube and on Apple Music, once per click.
- [ ] A long song: note whether it says Stopped by itself (Chrome stopping the background script).

**Daily**
- [ ] Narabekae, the preview: read a month at each level
      (`npm run daily:preview -- narabekae <5…1> 30`, then `.etl-cache/daily-preview/narabekae-N<level>.txt`). Is the
      original order the only one that reads well? Are the chunks fair (no word cut in two)? Is N3's mix of pattern and
      plain sentences right? Note any sentence to block.
- [ ] Narabekae screen with a pen: drag a chunk to a blank and a placed one out; readings only over kanji above the level; each reveal's pattern and card

**Review**
- [ ] Review → Practice shows Readings (R), Listening (L), Fill the gap (G) and Compounds (K), with no Numbers; each runs
      to its end. Compounds' misses say "Starting".
- [ ] E starts an English → Japanese practice round (only existing production cards, the weakest first).
- [ ] Grammar → Counters & numbers has tables and Listen: Number listening as on the phone; Enter checks then moves on,
      R plays again, S slower (not while typing); Esc or ✕ goes back to the tables.
- [ ] Study → Words → **Next to learn**, the same settings rows, mixed review with added lists, and **H**
      on a video repeats the line three times.

**YouTube** (a video with Japanese subtitles made by people, and one with only auto-generated ones)
- [ ] The badge says "日本語 · N lines · X% of M words known"; the Japanese line follows the speech; YouTube's own
      captions don't show under it.
- [ ] Furigana over the words not known yet; the 鬼 menu's Furigana switch says new words / all / off.
- [ ] A click on a word pauses the video and opens its card; "I know this word" removes its underline and
      raises the %; Esc or a click elsewhere plays on.
- [ ] A / S / D go to the previous, same and next line; in the 鬼 menu, Pause at the end of each line, Hide the line until pointed at and Repeat
      this line 3 times each act.
- [ ] Full screen keeps the line, larger; an ad shows no line; the next video (click a suggestion) loads its
      own track.
- [ ] Typing in YouTube's search box doesn't trigger A / S / D / E / B / X, and every other key (F, M, K, J, L…) is YouTube's own.
- [ ] The 鬼 button sits in YouTube's control bar beside CC; its menu's options all act (furigana, transcript, hide,
      auto-pause, all keys, off / on), and it closes on Esc or a click elsewhere.
- [ ] In a word's card, Save to… (first time) shows the picker with My words and "<channel> · words"; Save puts the
      word there (check Study → Words, ★ My words and the list); X on the next word saves straight there; the
      button's ▾ asks again. Esc in the picker closes only the picker.
- [ ] In the transcript's New words, Select several…: pick words, ✓ Known takes them off the list (Undo brings them
      back); Save to… saves the selection; Invert selects the rest.
- [ ] Save to… with "Keep this line with it": Study → Words → ▶ Saved lines shows the line with the video's
      English and a ▶ link that opens the video at that second; the word's pane shows it under "From your videos";
      × deletes it.
- [ ] After Data → Download a backup and a merge on the phone: the word page shows "From your
      videos", the word's flashcard back shows the line, Words → Saved lines lists it (the link opens YouTube at
      that second; long-press deletes).
- [ ] B opens the spoken line's sentence card in the transcript (opening the transcript if closed); B again or its ×
      closes it; a line's ⓘ does the same for any line.
- [ ] On a video with Japanese and English subtitles (made by people), E shows the English under the line and in the
      transcript; it matches what is said; the CC button is left as it was (off stays off). On a video without English,
      E says so and the menu row is greyed.
- [ ] Transcript beside the video (the 鬼 menu) opens the transcript in the right column, as tall as the video: the spoken line is highlighted and
      stays in view; a click on a line jumps there; ● marks lines with one new word; New words in this video jumps to
      a word and ✓ marks it known. It stays open on the next video, and its × closes it.
- [ ] Turn Onigi Reader off (the 鬼 menu) turns the overlay off: the line goes, YouTube's captions are as they were before
      (off if they were off), other videos stay untouched, and it is still off after a reload; the faint 鬼 turns
      it back on.

**One interface on every site** (January 2027; real sites, which the test pages only imitate)
- [ ] YouTube, Netflix and Apple Music show the same 鬼 menu, word card and line card; the 鬼 button sits right in each
      player's controls, on Apple Music at the foot of the lyrics.
- [ ] Apple Music: A / S / D / E / B / X act on the lyrics and no other key of Apple's stops working; its lyrics column is dark.
- [ ] With the network off, a song says "Couldn't reach LRCLIB" with Try again, and Try again works once it is back.
- [ ] A live stream and a track that failed to load each say so, not "Looking…" for ever.
- [ ] With Ollama open, translate a few lines of an episode: each fits the lines around it; a stopped Ollama or a missing
      model says what to do.

**Mining lines and the line's grammar** (YouTube, Netflix and Apple Music)
- [ ] Hovering the line over the video shows a small ＋ at its end (nothing otherwise); a click saves the line,
      "✓ Line saved · Undo" shows for a moment, and Undo takes it back. ＋ is ✓ for a line already saved.
- [ ] X saves the line on screen (with a word's card open, the word); in the transcript and the lyrics ＋ sits beside ⓘ.
- [ ] A mined line arrives on the phone (merge or link) in Saved lines without a word chip, and opens its page.
- [ ] A word's popup ends with one small "Grammar:" row (only when the line uses a pattern); a name opens the
      refresher in the popup, ← goes back to the word. The ⓘ card's grammar names open it under the card.
- [ ] Study → Grammar shows the MNN lesson and "Keep in mind"; Study → Mined lines: Grammar on a line
      lists its patterns.

**Netflix** (an anime episode, and a film; headless Chrome can't reach Netflix, so this is by hand)
- [ ] On `/watch/…` the badge says "日本語 · N lines · X% known"; the line follows the speech, with the file's furigana
      over names and rare kanji; Netflix's own captions are hidden; speaker labels （名前） and sounds （…音） are not
      in the line.
- [ ] The 字 button sits before Netflix's audio-and-subtitles button whenever the controls show; its menu acts.
- [ ] A / S / D seek through Netflix's player (no M7375 error); clicking a word pauses, closing the popup plays.
- [ ] Your Netflix subtitle choice is the same after the episode loads as before (a track chosen for a moment is put back).
- [ ] E shows the English line from plain English subtitles, never the signs-only (forced) track.
- [ ] Transcript beside the video (the 鬼 menu) opens the transcript drawer on the right, between the back button and the control bar: it scrolls, a line's ⓘ
      card opens without moving the page, and on an episode (150+ lines) it shows the lines around now with
      "↑ earlier / ↓ later" and Whole script.
- [ ] Save to… saves a line whose link (Study → Mined lines) opens the episode at that second; Stats counts the minutes.
- [ ] The next episode (autoplay or the Next button) loads its own track.
- [ ] A title whose Japanese subtitles are images says so instead of showing nothing (none seen yet).

**Subtitle files** (V2; on YouTube and Netflix, by hand)
- [ ] Dropping a `.srt`, `.vtt` or `.ass` on the video replaces the line with the file's Japanese (hand-made files are
      fine; Shift_JIS or UTF-16 ones read too); the site's own captions are hidden; the badge counts the file's lines.
- [ ] Dropping something else on the video (a picture) says "not a subtitle file" and the page doesn't navigate away.
- [ ] The 鬼 menu has **Subtitle file…** (a chooser), the file's name, Timing ±0.1 / ±1 s buttons, and "Use the site's
      subtitles again", which brings the site's track back.
- [ ] The Timing buttons move the file 0.1 s or 1 s with a note; the line on screen, A / S / D and the transcript's times
      all follow.
- [ ] In the transcript each line has ⏱: play to where a line is said, click it, and that line now starts at the video's time.
- [ ] Reload the video: the same file is on it with the same timing. On Netflix, dropping a file on the next episode of
      the show starts with the timing of the last one (the file itself is not carried over).
- [ ] Several clicks on Timing, then reload: the last value is the one remembered.
- [ ] A Netflix title whose Japanese subtitles are images can be read from a file.
- [ ] Lines mined or saved from a file's lines link to the right second.

**Looked up 3+** (V8; Study → Words)
- [ ] Open the popup of the same new word on three separate occasions (a video, a page, a text: a minute or more apart): Words →
      Looked up 3+ lists it with "×3". Passing the pointer back over the same word within a minute doesn't count again.
- [ ] Save it (V) or mark it known (3): it leaves the list. "Add the top 10 to My words" works as in Next to learn.

**Text reader** (V7, V10; Study's rail → Read and watch → Text reader, or Ctrl+K "Open Text reader")
- [ ] Paste a paragraph of Japanese (a news article, a graded reader page) and press Read: the share appears ("72% known · 84% with learning"),
      new words are underlined solid, words being learned dotted. Clicking a word opens its card; X saves it as on a video.
- [ ] Open a .txt file (choose it, and drop it on the page). One saved in Shift_JIS (from an old site) reads right, not as garbage.
- [ ] ← Texts: the text is under Recent with its share; opening it again reads it with today's knowledge (the share has moved after
      you marked words). × removes it. A word saved from it is in KanjiApp's Saved lines as "Text" after the next link/merge.
- [ ] An EPUB of a Japanese novel (choose it, and drop it): its title and chapters are listed (the cover and a table of contents in
      English are left out); a chapter reads with its share known; Next chapter → goes on, ← Chapters comes back. A book with
      DRM (bought from a store) says it is protected.
- [ ] A very long text (a whole chapter): it reads, and says only the start was read; text with no Japanese is refused.

**Any page** (V6; Study → Settings → Any web page, on a Japanese news page or blog)
- [ ] Study → Settings → Any web page → "Shift + hover on every page": Chrome asks to let Onigi Reader read all sites. Accept;
      the switch stays on. Reload the news page.
- [ ] Hold Shift over a word of a sentence: its card opens beside the word (the word marked on the page), with the right meaning
      for the sentence (pick one with a particle or a conjugated verb), furigana, the known mark and the line's grammar.
      Move to another word without letting go of Shift: the card changes. A word with furigana in the page (`<ruby>`) still reads right.
- [ ] Esc, a click elsewhere or scrolling closes the card. 3 marks the word known, 1 not known, V saves it (the first time Shift+V
      or V asks where), Enter saves from the picker. Typing capitals in a search box with Shift does nothing.
- [ ] A word saved this way is in KanjiApp's Saved lines after the next link/merge as "Web page" with the page's title (the phone
      shows "0:00" and no link: known, in work-plan.md Next).
- [ ] Alt+Shift+U ("Underline this page"): new words are underlined solid, words
      being learned dotted, known words not at all; the page's layout, links and text selection are unchanged. Marking a word known
      in its card removes its underline. Alt+Shift+U again ("Remove underlines") clears them. On a page with no Japanese: "No Japanese words".
- [ ] The switch off: Shift + hover does nothing on pages opened after. YouTube and Netflix keep their own overlay with
      the permission on (no second card). A page Chrome won't let extensions read (the Web Store) says so instead of failing.

**MKV subtitles** (V9; needs real files)
- [ ] An .mkv of an episode with a Japanese text track (a Japanese release, or one with 日本語 / jpn subtitles): open it in Local video and
      the lines are on it without a subtitle file, within a few seconds even for a whole episode. Note how long it took if it was slow.
- [ ] One with only English subtitles: the note says there are no Japanese subtitles inside it (and what it has). One with picture
      subtitles (PGS, from a Blu-ray rip): the note says they are pictures. A file beside the video (same name, .ass) is used first.
- [ ] On YouTube or Netflix, the 鬼 menu → Subtitle file… and choosing the .mkv puts its track on the video; ] [ move it as for a .srt.
- [ ] A release with several Japanese tracks (full, and signs / songs): the full one is chosen.

**Local video** (V3; Study's rail → Read and watch → Local video, or Ctrl+K "Open Local video")
- [ ] Open a video… plays an H.264 MP4 or MKV; the title in the top bar is the show and episode taken from the file name.
- [ ] Open a folder…: the first episode plays; the episode list and ‹ › (and N / P) move through the episodes in order
      (2 before 10); when an episode ends, "Next episode" is offered. A `.ass` or `.srt` with the video's name in the
      folder is on the video without being dropped.
- [ ] Closing the page and opening it again lists the folder under "Folders you opened"; clicking it asks Chrome's
      permission once and plays the episode left off.
- [ ] A subtitle file dropped on the picture, its Timing buttons, ⏱ in the transcript, F (full screen keeps the line and the
      transcript), M, Space, ← → work as on the sites; a video dropped on the page plays.
- [ ] A file Chrome can't decode (HEVC, or AC3 / DTS sound) says so in a notice over the picture instead of staying black.
- [ ] The next day, Stats → Watching counts the minutes under the file's show; a line mined from it is in KanjiApp's Saved lines
      as "Video file".

**Stats, focus and chips**
- [ ] Play a song with lyrics in Apple Music for a minute, then open Stats: under "By video or song" the song shows its
      title and artist once (not an id, not the artist twice). Songs not played since still read "A song in Apple Music".
- [ ] On a video, open a word's popup and press Tab: the focused button has an indigo ring.
- [ ] Light theme: the N5 and N4 chips and the Strong and Mastered chips have dark text that reads easily.
