# Syncing the iPhone and the iPad

KanjiApp can keep two devices in step on the same Wi-Fi: reviews, kanji progress, flashcards, lists, My
words, known words, notes, sentences, lesson notes and settings. No internet, no account, no PC: the devices talk to each
other directly (Apple's Multipeer Connectivity), encrypted. It needs the installed app on both (sideloaded
with SideStore).

## Setting it up (once)

1. Install the **same** build with sync (1.7.0 or later) on both devices.
2. On both devices: Settings → **Sync** → turn on **Sync with my other device**. The first time, iOS asks to
   let KanjiApp find devices on the local network: **Allow**. There is no code: devices with Sync on find each
   other (since 2.10.1).
3. With both apps open on the same Wi-Fi, the card says **Connected to iPad** (or iPhone) and they sync.

## When it syncs

- When the two find each other (both apps open, same Wi-Fi).
- Each time the app comes back to the front while the other is around: iOS drops the connection in the
  background, so the app searches again and syncs as soon as the other device answers.
- When a review session ends: the reviews just made go out.
- While nothing is found, the app searches again every 30 seconds.
- **Sync now** in Settings → Sync & backups.

iOS pauses apps in the background, so both need to be open at the same moment; a few seconds is enough.
Nothing needs tapping after Sync is on.
While a review session is open, an incoming sync waits until it ends ("Will sync when this review ends").

## What happens to your data

- **Reviews are combined.** Every review from either device counts, once. Each kanji's and card's memory
  (FSRS) is then worked out again from all the reviews together, so both devices schedule the same.
- **Everything else: the newer change wins**: a note edited on both keeps the later edit; a list gets the
  kanji and words added on either device.
- **Deletions stick.** A word removed from My words, a list deleted, a note cleared stay gone, unless the
  other device added them again afterwards. A list made again under a deleted name, or one renamed to it (or renamed
  away and back), is a list of its own: it keeps its items, and the old list's copy on the other device brings only
  what was added to it after the deletion. A rename that only changes case is not a deletion.
  A rename takes the other device's items and removals with it, made before or after.
  Until a full round of syncs settles it, the order the devices sync in can change a list's made date, and whether items
  a third device still holds under an old name (renamed by one, deleted or made again by another) end in the renamed list.
- **Deletions are remembered for a year.** After a year a device forgets a deletion (at launch and after a sync), so
  the list of deletions doesn't grow forever. Three are never forgotten: a kanji sent back to New (its memory starts again
  there), a Known mark taken back with Undo (the word follows its flashcard again) and a word taken out of My words while it is still in a list (the list would put it back). A device or a backup
  file last up to date before a forgotten deletion could bring the deleted thing back, and nothing tells it from
  something new, so merging it is refused: "Not merged: it has things from before … that may have been deleted here".
  Bring that device up to date by restoring a recent backup from this one on it. Restoring any backup still works.
- **Lists in a backup join My words**: after a restore, a merged file or a sync, a word in a list joins My words (as a
  word put in a list does), unless the learner took it out of My words.
- **The breakdown history** keeps the newest 100 sentences of both devices.
- **A box changed by hand** (the box selector, "I know this kanji", a Compounds miss) is where the kanji's
  memory starts again: the reviews made after it, on either device, are replayed from it, and the reviews
  before it no longer count. A kanji sent back to New starts again from nothing in the same way.
- **Lesson notes** (the learner's notes of a course lesson, merged in from a file, `lesson-and-speaking.md` 2.3):
  the newer of each note wins; a note is taken away only by a later file's deletion.
- **The voice and the sync settings stay per device** (each device has its own voices installed), also when a backup
  is restored. So does the date of the last backup (user.db `device_state`, never backed up or synced): it once lived
  in the synced `ui` settings, where exporting a backup made that area newer and undid the other device's changes.

## Safety nets

- **Safety copies.** Before applying a sync (and before any restore) the app saves a copy of all your data
  inside itself, plus one copy a day. Settings → Sync & backups → **Restore a safety copy** brings back any of them
  (the 10 latest sync / restore copies and 7 daily ones are kept). Restoring one saves a copy first, so it
  can be undone as well. If a copy can't be saved (storage full), the sync doesn't happen. A sync that brings
  nothing new (most replies, and coming back to the app with nothing changed) changes nothing and saves no copy.
- **Same version only.** Devices with different app versions don't sync (one might not know words the other
  has); both show "Install the same version on both devices".
- **Two cards per word since 2.8.0.** A word's English -> Japanese card (`wordprod`) and its reading card merge
  separately, each from its own reviews (`produce` and `flashcard` in the log); they never replay into each other.
  Settings added after a device's version (the review limits of 2.6.0, the English -> Japanese ones of 2.8.0) are
  dropped if that device saves the settings area, so update all devices together.
- **Nothing is lost by merging.** Reviews are only ever added; a card or kanji whose review history is
  incomplete (from an old backup) keeps its memory instead of being recalculated; a list deleted on one
  device stays if the other added to it afterwards; a change made during a sync is folded in.
- Safety copies live inside the app: deleting the app deletes them. Keep exporting a backup to Files or
  iCloud Drive now and then (Today reminds you after 7 days).

## Onigi Reader on the PC

Settings → **Onigi Reader** → turn on **Link with Onigi Reader**. The card shows this device's address; type it
once into Onigi Reader, Data → **Link with KanjiApp** (Chrome asks to allow the home network: **Allow**). From then
on the two sync by themselves whenever KanjiApp is open at home: the reader looks for it every 15 seconds (once a
minute when Study isn't open). The same rules as above apply (combined reviews, a safety copy first, held during a
review). Different app versions are fine; only a different backup format or data schema is refused, naming the app
to update. There is no pairing secret (the learner's choice): it is plain, on the home network only.

## Good to know

- Restoring a backup on one device replaces its data; the next sync then merges it with the other device
  (nothing is wiped there). To start both from the same backup, restore it on both.
- **Merge a backup file** (Settings → Sync & backups) does a sync with a file instead of a device: the file's data is
  combined with yours by the same rules, and nothing is replaced. It also works across app
  versions (an older file merges; a file from a newer version is refused). A safety copy is saved first.
- Both devices should run the same app version.
- If they don't find each other: both apps open, same Wi-Fi, Sync on on both, Local Network allowed in
  iOS Settings → KanjiApp. Turning Sync off and on again restarts the search.

## How it works (for development)

- `services/db/syncMerge.ts`: the merge (pure; commutative and idempotent, so the devices converge).
- `services/db/syncApply.ts`: stores the merged data and replays memories from the merged log. It writes nothing (and
  skips the caller's safety copy, `beforeApply`) when the merge equals this device's data merged with itself, tombstones
  that would be pruned at once aside.
- `services/db/syncDiff.ts` (since 24 November 2026): the merge is stored as a difference, not a rewrite. Each table is
  compared, row by row, by the identity the merge gives its rows (a review by mode, kanji or word and time; a card by
  kind and kanji or word; a list by its name in any case; a saved line by its key; a setting by its area; a tombstone by
  entity and key...): new rows are inserted, changed ones updated, gone ones deleted, one bulk statement per table, and
  every row that stays keeps its id. The target rows come from `snapshotRows` (`userTables.ts`), which a restore inserts
  too, and the dictionary is asked only about the ids the two snapshots name. Then only the kanji and cards whose row,
  logged reviews (a kanji card also reads the writing failures), Back to New or manual memory changed are replayed, plus
  those whose row the other side holds differently; every one when a scheduling setting (`flashcards`, `writing`,
  `fsrs`) changed in the merge, or when this device marked its memories as possibly not their log's replay (a retention
  changed, parameters loaded, a restore, a rebuild that kept a due date: `memoryReplay.ts`, user.db `device_state`).
  All in one transaction, the local data read again inside it as before. The end state is exactly the full rewrite's
  (`store: 'replace'`, the old way and the fallback if the diff fails): `syncDiff.integration.test.js` and
  `sync.integration.test.js` run every sync both ways on copies of one database and compare the snapshot and every user
  table, memories included. Because ids are kept, a snapshot lists rows in the merge's order, not by id
  (`inMergeOrder`); lists keep their id order (both ways give the same ids), and two devices may order list items added
  at the same moment differently in the app.
  Measured on the D0 learner (`npm run db:bench`, 56,893 reviews, node:sqlite on the PC), a peer adding five reviews and
  a note: before, 103 statements and 132,926 rows written in 3.8 s; now 78 statements and 16 rows in 2.2 s (54 of the
  statements are the three snapshot reads: before, inside the transaction, and the reply). Budget in
  `dbBudget.integration.test.js`.
- `services/db/tombstonePruning.ts`: deletions older than `TOMBSTONE_HORIZON_DAYS` (365) are removed at launch
  (`startup.ts`, Onigi Reader's `boot.ts`) and at the end of a sync that applies, never in the merge, which stays pure and
  timeless. A year because the devices sync whenever both are open at home, and Onigi Reader every few seconds while it
  is: a gap of weeks (a trip, an iPad in a drawer for a season) must still merge, and a year bounds the table to about a
  year of deletions. Kept for good: `writing` (Back to New: where a replay starts and Tricky kanji's misses begin) and a
  `myWord` whose word is in a list (`addListWordsToMyWordsIn` would put it back). The newest removed one's time is kept
  as a tombstone of its own, entity `pruned`, which travels and merges as any tombstone (a backup carries it; older
  versions keep it without knowing it, no format change). Resurrection: an item can only come back if its tombstone was
  pruned, so its time (the one the merge compares with deletions) is before that marker. A merge that would add such an
  item this device lacks is refused before anything is written (`resurrectionRisk`, `StaleDataError`): a device or file
  that old can't be told from one with new things. The up-to-date side refuses whichever side merges first (its reply is
  checked on the way back too); breakdown history, which is trimmed without tombstones, and data never deleted
  (reviews, practice, known words, daily results, settings) are not checked.
- `services/db/tombstones.ts`: deletions, recorded wherever user data is deleted (lesson notes are never deleted in
  the app: a `lessonNote` tombstone comes only in a merged file). Composite keys (a list and its item, a lesson note)
  are joined by the unit separator U+001F since user.db migration 23: the SQLite drivers cut a string at a NUL, the
  separator before, so those tombstones never matched; a file's NULs are read as the separator.
- Lists: each copy's `namedAt` (user.db `custom_lists.named_at`, set by a rename; `createdAt` when absent) is compared
  with the name's tombstone, not its `createdAt`; the name given last wins.
- Renames: a `listRename` record (from, to, the list's `createdAt`, when) moves a copy under an old name into the renamed
  list, item removals too; a `listGone` marks a deletion, after which the name is another list's
  (`services/db/listRenames.ts`). A backup from before has neither and merges by name.
- `services/sync.ts`: the protocol (snapshot → merged), the review-session guard (`holdSync`) and settings. A reply or
  a send that fails is not a failed merge: the merged data stays and shows at once, and the card goes back to Connected
  (with the reason) or Looking (`services/__tests__/sync.test.ts`).
- `modules/kanji-sync/`: the native Multipeer module (installed app only).
- `services/db/__tests__/sync.integration.test.js`: two devices as two databases.

## Translation decisions (backup 19, user schema 26)

Update both the phone and Onigi Reader before syncing. The compatibility check refuses earlier schema or backup versions. Reader carries the learner's decisions even when the song isn't available on the PC. Importing an older backup without a decisions collection preserves existing choices. A complete new backup includes the collection, even when empty.

Manual English, accepted wording, dismissal fingerprints and resets travel with the learner data. This includes text you choose to save. No original translation snapshots, cached verdicts, unaccepted suggestions, provider credentials or undo history are added to sync. The PC song-English file format is unchanged.

A later revision supersedes its ancestor. Concurrent choices are merged deterministically and a conflict is marked so the learner can review alternate wording. Restoring a backup replaces the local undo history for choices in the new format. A reset is a new revision, preventing an older copy of the edited line from restoring the old wording on the next merge.
