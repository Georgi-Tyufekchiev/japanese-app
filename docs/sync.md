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
- While nothing is found, the app searches again every 30 seconds.
- **Sync now** in Settings → Sync.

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
  inside itself, plus one copy a day. Settings → Backup → **Restore a safety copy** brings back any of them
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
- **Merge a backup file** (Settings → Backup) does a sync with a file instead of a device: the file's data is
  combined with yours by the same rules, and nothing is replaced. It also works across app
  versions (an older file merges; a file from a newer version is refused). A safety copy is saved first.
- Both devices should run the same app version.
- If they don't find each other: both apps open, same Wi-Fi, Sync on on both, Local Network allowed in
  iOS Settings → KanjiApp. Turning Sync off and on again restarts the search.

## How it works (for development)

- `services/db/syncMerge.ts`: the merge (pure; commutative and idempotent, so the devices converge).
- `services/db/syncApply.ts`: stores the merged data and replays memories from the merged log
  (`replayWritingAfterSync`, `replayFlashcardsAfterSync`). It writes nothing (and skips the caller's safety copy,
  `beforeApply`) when the merge equals this device's data merged with itself. A one-year history (38k reviews,
  4,000 cards; node:sqlite on the PC) merges in 0.1 s, a sync that changes nothing takes about 0.5 s, and one that
  changes something about 3 s, mostly the full rewrite and replay (a diff apply is the next step if that matters).
- `services/db/tombstones.ts`: deletions, recorded wherever user data is deleted (lesson notes are never deleted in
  the app: a `lessonNote` tombstone comes only in a merged file). Composite keys (a list and its item, a lesson note)
  are joined by the unit separator U+001F since user.db migration 23: the SQLite drivers cut a string at a NUL, the
  separator before, so those tombstones never matched; a file's NULs are read as the separator.
- Lists: each copy's `namedAt` (user.db `custom_lists.named_at`, set by a rename; `createdAt` when absent) is compared
  with the name's tombstone, not its `createdAt`; the name given last wins.
- `services/sync.ts`: the protocol (snapshot → merged), the review-session guard (`holdSync`) and settings.
- `modules/kanji-sync/`: the native Multipeer module (installed app only).
- `services/db/__tests__/sync.integration.test.js`: two devices as two databases.
