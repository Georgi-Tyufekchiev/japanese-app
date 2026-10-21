# Testing checklist (Stages 2.5–5)

Everything built so far that has only been checked by automated tests, not on a phone. Test in Expo Go
(SDK 57) on the iPhone. Tick items as you go; note anything odd next to the item.

**Tip:** some checks need a few days (scheduling). They are collected in
[Checks over several days](#checks-over-several-days) so you can do the rest in one sitting.

## 0. Startup and upgrade

- [ ] The app opens without an error screen. (On first launch after this update it copies the new
      dictionary and upgrades your user data from schema v2 to v4.)
- [ ] Dashboard: JLPT counts read about **N5 80, N4 166, N3 371, N2 369, N1 1,244**.
- [ ] Dashboard: the "Practised" tile shows "… writing · … flashcards due".
- [ ] Dashboard: the "Writing progress" card shows **New, Learning, Familiar, Confident, Strong, Mastered**
      plus the one-line rule underneath.

## 0b. Today plan (Dashboard)

- [ ] **Today** card: writing and flashcards due / new, "About N min", and a streak badge (0 days at first).
- [ ] **Study** starts the writing review; its summary button reads **Continue to flashcards** and opens
      the flashcard session. With no writing left, Study goes straight to flashcards.
- [ ] Coming back to the Dashboard, the counts went down and "N reviews done today" shows; the streak
      is 1 day.
- [ ] When everything is done: "All done for today: N reviews."
- [ ] **Kanji of the day**: the same kanji all day (also after closing the app), taken from the Review
      tab's "Study from" choice; tapping it opens the kanji page. A different one tomorrow.

## 1. Earlier UI fixes

- [ ] Kanji page → a lookalike → **compare sheet**: both kanji fully visible at the top (nothing cut off).
- [ ] Kanji page → tap a word under "Readings in words" → **word sheet**: the big word with furigana is
      fully visible.
- [ ] Kanji page → stroke-numbers button (bottom-right of the glyph): numbers sit beside strokes, not on
      them or on each other. Try dense kanji: 書, 曜, 議, 機, 響.
- [ ] Kanji page top: **readings** beside the kanji (音 in blue, 訓 with okurigana in grey); a **Details**
      card further down shows meaning, strokes, JLPT, school grade and frequency.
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
- [ ] **…** → Rename (also try a name that already exists: you get an error) → Delete (asks to confirm,
      returns to Lists).
- [ ] Long-press a kanji in a list → Remove.
- [ ] **Paste kanji**: paste e.g. `第3課：日曜日に学校へ行きます。` → the preview shows the kanji →
      Add → alert with how many were added and which were already there.
- [ ] **Review this list** starts a writing review limited to that list.

Kanji browser:
- [ ] **Select** (top left) → tap several kanji (blue border + check) → **Add to list** → choose a list → an
      alert says how many were added; selection mode ends.
- [ ] Long-press a kanji (not in select mode) starts selection with it already selected.
- [ ] **＋ New list…** in the Add-to-list sheet asks for a name and adds the selection to it.
- [ ] Fourth filter pill **List** filters the grid; a long list name is cut short, not overflowing.
- [ ] Delete the list you are filtering by, come back to the browser: the filter resets to "List".
- [ ] Progress filter options read "Box 2 · Familiar" etc.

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
- [ ] **Reveal**: the kanji appears in the prompt, the word is unmasked, green reference strokes overlay your
      drawing, the canvas stops accepting ink.
- [ ] Drew the wrong number of strokes → "You drew X of Y strokes." Used Outline or replay before
      revealing → "You used a hint."
- [ ] **Pass / Fail**: with auto-advance off you see e.g. "New → Box 2 · Familiar / Next review in 3 days"
      and **Next**; with auto-advance on it goes straight on.
- [ ] Close in the middle (X): the kanji you graded show their new box badges in the browser.
- [ ] After using up today's new kanji: "N of N new kanji already started today", and later
      **All done for today** when nothing is due.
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
- [ ] Spot-check: 安い (first meaning about price; ≈ 安価, ↔ 高価), 勝つ (↔ 負ける), 増える (↔ 減少),
      閉める (↔ 開ける), 簡単 (↔ 難しい), 寒い (↔ 暑い).
- [ ] Tapping a related word opens its sheet; back returns to the previous word.
- [ ] Overall: are the related words useful, or too noisy? (Note examples of bad ones.)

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
