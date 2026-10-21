# Testing checklist

Everything built so far that has only been checked by automated tests, not on a phone. Test in Expo Go
(SDK 57) on the iPhone, in dark mode as you normally use it. Tick items as you go; note anything odd next
to the item.

**Start with [section 10](#10-new-since-your-first-test)**: everything added or fixed since your first
test, including the bugs that blocked most of sections 2, 4, 6 and 7. Then go back through those sections.

**Tip:** some checks need a few days (scheduling). They are collected in
[Checks over several days](#checks-over-several-days) so you can do the rest in one sitting.

## 0. Startup and upgrade

- [ ] The app opens without an error screen. (On first launch after this update it copies the new
      dictionary and upgrades your user data from schema v2 to v4.)
- [ ] Dashboard: the **Your JLPT journey** rings read "of 80 / 166 / 371 / 369 / 1,244" under N5–N1.
- [ ] Dashboard: the **Kanji started** and **Due today** tiles ("… writing · … flashcards").
- [ ] Dashboard: the "Writing progress" card shows **New, Learning, Familiar, Confident, Strong, Mastered**
      plus the one-line rule underneath.

## 0b. Today plan (Dashboard)

- [ ] **Today** card: writing and flashcards due / new, "About N min", and a streak badge (0 days at first).
- [ ] **Study** starts the writing review; its summary button reads **Continue to flashcards** and opens
      the flashcard session. With no writing left, Study goes straight to flashcards.
- [ ] Coming back to the Dashboard, the counts went down and "N reviews done today" shows; the streak
      is 1 day.
- [ ] When everything is done: "All done for today: N reviews."
- [ ] **Kanji of the day**: the same kanji all day (also after closing the app); tapping it opens the kanji
      page, and the Kanji tab then goes back to the kanji list. A different one tomorrow.
- [ ] The small picker on the card (e.g. "All kanji ▾") chooses its source: All, N5–N1 or a list. Changing
      the Review tab's "Study from" does **not** change it.

## 1. Earlier UI fixes

- [ ] Kanji page → a lookalike → **compare sheet**: both kanji fully visible at the top (nothing cut off).
- [ ] Kanji page → tap a word under "Readings in words" → **word sheet**: the big word with furigana is
      fully visible.
- [ ] Kanji page → stroke-numbers button (bottom-right of the glyph): numbers sit beside strokes, not on
      them or on each other. Try dense kanji: 書, 曜, 議, 機, 響.
- [ ] Kanji page top: **readings** beside the kanji, **音 (C)** in blue and **訓 (J)** in green (okurigana
      dimmed), with coloured JLPT and writing-status chips; a **Details** card further down shows meaning,
      strokes, JLPT, school grade and frequency.
- [ ] Order of the cards: **Readings in words**, **Similar & opposite words** (if any), My note, Radical.
- [ ] 分 shows **N5**; 的 shows **N3** (previously no level).

## 2. Lists and Leitner boxes

On a kanji page:
- [ ] "WRITING PROGRESS" label above the New/1–5 selector; the line underneath changes with the box,
      e.g. "Box 2 · Familiar: written in review every 3 days."
- [ ] "LISTS" section: **+ Add to list** opens the sheet; type a name → **Create** → the kanji is in the new
      list; tapping a list toggles membership (checkmark).
- [ ] Tapping a list chip opens that list.

Lists screen (Kanji tab → **Lists**, top right):
- [ ] Create a list; it opens straight away.
- [ ] Creating a list with a name that already exists: "List already exists" with **Open it**.
- [ ] **…** → Rename (also try a name that already exists: you get an error) → Delete (asks to confirm,
      returns to Lists).
- [ ] Long-press a kanji in a list → Remove.
- [ ] **Paste kanji**: paste e.g. `第3課：日曜日に学校へ行きます。` → the preview shows the kanji →
      Add → alert with how many were added and which were already there.
- [ ] **Review this list** starts a writing review limited to that list; when nothing in it is due it goes
      straight into **Practice** of the whole list (header "Practice · 1 / N").

Kanji browser:
- [ ] **Select** (toolbar, right) → tap several kanji (blue border + check) → **Add to list** → choose a list → an
      alert says how many were added; selection mode ends.
- [ ] Long-press a kanji (not in select mode) starts selection with it already selected.
- [ ] **＋ New list…** in the Add-to-list sheet asks for a name and adds the selection to it.
- [ ] **Filter** (toolbar, left) opens one sheet with JLPT level, School grade, Writing progress and List as
      chips (JLPT and progress chips in their colours); the grid updates behind the sheet; **Clear all** and
      **Done** work.
- [ ] With filters on, the button reads "Filter · N" (filled) and a row of chips shows them; × on a chip
      removes that filter; a long list name is cut short, not overflowing.
- [ ] Delete the list you are filtering by, come back to the browser: the List filter is removed.
- [ ] Progress options read "Box 2 · Familiar" etc.

## 3. Study mode (kanji page → Practice Stroke Order)

- [ ] Drawing follows your finger exactly (no offset), with smooth curves.
- [ ] Drawing near the canvas edges doesn't scroll, swipe the screen away or open anything.
- [ ] **Undo** removes the last stroke; **Clear** removes all (light haptic).
- [ ] **Grid** toggles the dashed quadrant lines; the setting carries over to the next kanji.
- [ ] **Outline** shows a faint reference behind your ink.
- [ ] Counter top-right of the canvas: grey while you have fewer strokes, **green** when equal, **amber** when
      more.
- [ ] **Stroke order** play / pause, restart (↺) and speed (0.5× → 1× → 2×): strokes draw one after another
      in the right order, smoothly, without a gap at the end of a stroke.
- [ ] **Check** overlays the correct strokes in green over your writing; **Again** clears the canvas.
- [ ] The canvas is as large as fits; nothing overlaps the controls on your iPhone.
- [ ] **Pencil** shows the explanation line under the canvas. (Palm guard: only meaningful on an iPad.)

## 4. Writing reviews (Review tab)

- [ ] **Study from** picker: All kanji, JLPT N5–N1 and your lists; the due / new counts change with it.
- [ ] **New kanji per day** stepper (−/+) and **Auto-advance** switch save (still set after leaving the tab).
- [ ] **Start**: the prompt shows status, meaning, readings and a word with the kanji as 〇 (e.g. 電〇 with
      でんしゃ) but **not** the kanji itself.
- [ ] **Reveal** (big button at the bottom): the kanji appears in the prompt, the word is unmasked, green reference strokes overlay your
      drawing, the canvas stops accepting ink.
- [ ] Drew the wrong number of strokes → "You drew X of Y strokes." Used Outline or replay before
      revealing → "You used a hint."
- [ ] **Pass / Fail**: with auto-advance off you see e.g. "New → Box 2 · Familiar / Next review in 3 days"
      and **Next**; with auto-advance on it goes straight on.
- [ ] Close in the middle (X): the kanji you graded show their new box badges in the browser.
- [ ] After using up today's new kanji: "N of N new kanji already started today", and later the button
      reads **Done for today · Practice more** when nothing is due.
- [ ] The end summary shows passed / back-to-Box-1 counts and the failed kanji.

## 4b. First-run hint (Review tab)

- [ ] On first visit a **How reviewing works** card explains writing review, flashcards and word practice.
- [ ] **Got it** hides it for good (also after restarting); **How reviewing works** at the bottom of the
      tab brings it back.

## 5. Word practice (Review tab)

- [ ] Before any kanji is started, both rows are greyed out with a note.
- [ ] **Compound words**: reading and meaning shown, a row of boxes for the word's kanji (kana shown as-is),
      the current box highlighted with "?". Write → Reveal → **Missed** / **Got it** → next kanji, then
      **Next word** shows the whole word with furigana.
- [ ] After **Missed**, that kanji's page shows **Box 1**; **Got it** leaves the box unchanged.
- [ ] **Fill the gap**: a sentence with 〇 (or a word when there is no short sentence), the English, and 4
      kanji choices. A right answer turns green; a wrong one red, with the right one green; the sentence then
      shows the full kanji.
- [ ] **Write it** switches to the canvas → Reveal → Missed / Got it.
- [ ] Both drills end with a summary (missed kanji listed).

## 6. Flashcards (Review tab → Flashcards)

- [ ] The card shows due / new counts; **New cards per day** steps by 5 (0–50); turning **Word cards** off
      lowers the new count.
- [ ] **Study**: the front shows only the kanji (large) or word, with "Kanji · New" / "Word"; **Show answer**
      reveals the back below.
- [ ] Kanji back: meanings, 音 / 訓 readings with audio, up to 3 words (with audio), and your own sentences
      if the kanji has any.
- [ ] Word back: furigana with audio, numbered meanings, the word's kanji, an example sentence with audio.
- [ ] A long back scrolls while the rating buttons stay visible at the bottom.
- [ ] Rating buttons show intervals (a new card: Again 1d, Hard 1d, Good 1d, Easy 4d; a card seen once:
      Good 6d); each tap goes to the next card.
- [ ] Summary: cards reviewed, % remembered, and a "Due in the next 7 days" chart.

## 7. Settings

- [ ] **Speech**: Speed and Pitch (0.5×–1.5×); **Test** plays the sample at the new settings; audio buttons
      elsewhere use them too; they survive closing and reopening the app.
- [ ] Audio still plays with the ringer switch on silent.
- [ ] **Your data** and **Dictionary data** show counts (words about 18,000; example sentences about 30,900).
- [ ] **Export progress** opens the Share Sheet → Save to Files works.
- [ ] **Restore from backup** → pick that file → the alert lists Leitner levels, flashcards, reviews,
      sentences and lists; your lists, boxes, flashcard schedule and settings (e.g. new cards per day) are
      back as they were.

## 7b. Notes and problem kanji

- [ ] Kanji page → **My note** (above Radical): tap → type a mnemonic → **Save**; it shows on the page.
      Clearing the text and saving removes it.
- [ ] The note appears in a writing review **after Reveal** (blue, italic), and on that kanji's
      flashcard back.
- [ ] Fail one kanji 4 times (writing fails and/or flashcard Again) while it is in Box 1–2: its page shows
      an amber **Problem kanji · missed N times** banner with compare buttons for its lookalikes.
- [ ] Review tab → **Problem kanji** card lists it; tapping opens the list; once the kanji reaches Box 3 it
      drops off.
- [ ] Backup → restore keeps notes (the restore alert counts them).

## 8. Stroke feedback

Shown only after **Reveal** (review session) or **Check** (study mode); never changes Pass / Fail.

- [ ] Write a kanji correctly but casually (a bit small, off-centre, uneven lines): green "Stroke order and
      directions look right."
- [ ] Draw a horizontal stroke right-to-left (e.g. 一 or the first stroke of 十): amber "Stroke 1 looks
      backwards: it starts at the dot.", with that stroke outlined in amber and a dot at its start.
- [ ] Write 十 vertical-first: "Your stroke 1 looks like stroke 2."
- [ ] Write a kanji with most strokes in a scrambled order: a single general hint instead of many markers.
- [ ] Draw too few or too many strokes: no order messages (only directions are judged).
- [ ] Writing settings → **Stroke feedback** off: no message after Reveal; the setting survives an app
      restart.
- [ ] Overall: does it ever complain when your writing was fine? (Note the kanji.)

## 9. Similar & opposite words (experimental)

Open a verb or adjective (e.g. from a kanji page → Readings in words), and judge whether the section is
worth keeping.

- [ ] A **Similar & opposite** card appears for common verbs and adjectives, not for nouns (学校).
- [ ] Each meaning has an English definition (a few only have a Japanese one), then **≈** similar and **↔**
      opposite words with their readings.
- [ ] Spot-check: 安い (first meaning about price; ≈ 安価, ↔ 高価), 早い (↔ 遅い), 勝つ (↔ 負ける),
      静か (↔ 煩い, 騒がしい), 簡単 (↔ 難しい), 便利 (↔ 不便), 寒い (↔ 暑い).
- [ ] Kanji page (try 早 or 安): a **Similar & opposite words** card lists its words with ↔ / ≈ chips, and
      those words carry a blue **≈↔** mark under "Readings in words".
- [ ] Word sheet: the word type under the reading (e.g. "i-adjective", "na-adjective", "ru-verb (ichidan) ·
      transitive"), and a "≈ ↔ N similar & opposite words" link that scrolls down to the card.
- [ ] Tapping a related word opens its sheet; back returns to the previous word.
- [ ] Overall: are the related words useful, or too noisy? (Note examples of bad ones.)

## 10. New since your first test

**Bugs from round 1**
- [ ] **Pass / Fail** in a writing review saves (no "no such table: kanji" error); the same for flashcard
      ratings, **Add to list** from the browser's Select mode, and **Paste kanji**.
- [ ] Study mode: play **Stroke order**, then **Clear** removes the animation (and works before you draw).
- [ ] Flashcards: with more "New cards per day" than you have cards, the note says "Only N new cards are
      available".
- [ ] Audio: the first word you play after opening the app is not choppy.
- [ ] Settings → Speech → **Voice** shows e.g. "Auto: Kyoko · Standard". If only Standard voices are listed, a
      note explains where to download Enhanced/Premium ones; after downloading Kyoko or Otoya (Enhanced or
      Premium) and restarting the app, Auto picks it and **Test** sounds natural.
- [ ] Choosing a voice in the picker sticks after restarting; audio buttons everywhere use it.

**Keep going after the day's set**
- [ ] Writing review summary → **Keep going**: **Practice more** (20 kanji not due, weakest first, header
      "Practice · …") and **Learn 5 more new kanji** (past the daily limit, graded normally).
- [ ] In practice, **Pass** leaves the box unchanged ("Practice · stays in Box N"); **Fail** sends it to Box 1.
      A New kanji stays New.
- [ ] Flashcards summary → **Practice more** (two buttons: **Missed** / **Knew it**) and **Learn 10 more new
      cards**. Missed makes the card due today; Knew it changes nothing.
- [ ] Practice is not counted in "reviews done today" or the streak.

**Word practice (Review tab)**
- [ ] **Difficulty** Easy / Normal / Hard under Word practice; the line below explains each; it is kept after
      leaving the tab.
- [ ] Compound words on Easy: short N5 words, and a clue under the boxes ("? = がく · study, learning").
      Normal: a **Hint** button shows the clue (the summary counts hints). Hard: no clue.
- [ ] Fill the gap on Easy: the wrong choices look clearly different and sentences only use kanji you have
      started. Hard: lookalikes.
- [ ] **Readings**: a word in kanji, choose its reading among four; after answering it is spoken with
      furigana. Hard hides the meaning and the wrong readings are close (学生: がくしょう).
- [ ] **Listening**: the word is spoken as each question appears; the big button replays it, **Slower**
      plays it slowly. Easy shows meanings under the options; after answering each option shows its reading.
      No two options look or sound the same.

**The new look (dark mode)**
- [ ] Dashboard greeting by time of day (おはよう / こんにちは / こんばんは) with "N reviews waiting for you".
- [ ] Cards ease in; bars and rings grow; the kanji of the day writes itself each time you come back.
- [ ] Today card: a green progress bar of today's reviews; the streak flame pulses while today's study is
      still needed.
- [ ] **Your JLPT journey** rings: tapping N4 opens the Kanji tab filtered to N4 (the filter turns N4's colour).
- [ ] **Writing progress** (Dashboard and Review tab): a staircase from Learning to Mastered, each step in its
      colour, filled by how many kanji it holds, with "N not started"; tapping a step opens the Kanji tab
      filtered to that box.
- [ ] Kanji of the day: the source picker is a blue pill with a filter icon (e.g. "All kanji ▾").
- [ ] Dashboard has no "Your study" card any more.
- [ ] Kanji tab: Filter / Select / Lists are pill buttons in a row under the search (nothing in the header).
- [ ] Writing review and Compound words: **Reveal** is a full-width button at the bottom, not top right.
- [ ] Kanji page: the New / 1–5 selector shows coloured pills with names; the line under it takes the colour.
- [ ] Kanji grid: a coloured strip per JLPT level, coloured progress badges (Mastered filled), cards squish
      when tapped.
- [ ] Kanji page: the big kanji writes itself when opened; stroke numbers show the still version.
- [ ] Reviews and drills: a phrase pops up after each answer (いいね！ / ドンマイ), "🔥 N in a row" after
      three right, buttons squish; each summary ends with a red stamp (よくできました at 80%+, else
      がんばりました) with a haptic thump.
- [ ] Everything is readable in dark mode (note anything too dim or too bright).
- [ ] iOS Settings → Accessibility → Motion → **Reduce Motion** on: no animations, everything still shows.

**Backups (Dashboard)**
- [ ] With progress and no backup yet: an amber **Keep your progress safe · Never backed up** card with
      **Back up**; after exporting it disappears and Settings shows "Last backup today".
- [ ] Restoring a backup sets "Last backup" to that backup's date.

## Checks over several days

- [ ] **Streak:** study on two days in a row → 2 days. On the next day before studying it still shows 2
      with "study today to keep your streak"; skipping a whole day resets it to 0.

- [ ] **Day 2:** a kanji graded **Fail** yesterday (Box 1) is due in writing review; one graded **Pass** from
      New (Box 2) is not (it is due on day 4).
- [ ] **Day 2:** flashcards rated **Good** or **Again** yesterday for the first time are due again.
- [ ] **Day 2:** the daily new-kanji and new-card allowances start fresh.
- [ ] **Writing failure → flashcard:** take a kanji whose flashcard is due in the future (rated Good twice),
      fail it in a writing review: the flashcards due count goes up by one and it shows up today.
- [ ] A review late in the evening counts for that day; the kanji is due the next morning, not 24 hours
      later.

## Later: build pipeline

Not needed for Expo Go testing; follow [ios-sideload.md](ios-sideload.md) when you are ready.

- [ ] The GitHub Actions run finishes and produces the `.ipa` artifact.
- [ ] SideStore installs it; the app opens without a PC connection.
- [ ] Restoring an Expo Go backup brings all data across.
- [ ] Refresh All in SideStore after a few days keeps the data.
