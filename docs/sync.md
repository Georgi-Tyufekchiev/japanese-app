# Syncing the iPhone and the iPad

KanjiApp can keep two devices in step on the same Wi-Fi: reviews, kanji progress, flashcards, lists, My
words, known words, notes, sentences and settings. No internet, no account, no PC: the devices talk to each
other directly (Apple's Multipeer Connectivity), encrypted. It needs the installed app on both (sideloaded
with SideStore); Expo Go can't sync.

## Setting it up (once)

1. Install a build with sync (1.6.0 or later) on both devices.
2. On the **iPhone**: Settings → **Sync** → turn on **Sync with my other device**. A code appears
   (KANJI-1234). The first time, iOS asks to let KanjiApp find devices on the local network: **Allow**.
3. On the **iPad**: the same, then type the **same code** (or type the iPad's code on the iPhone).
4. With both apps open on the same Wi-Fi, the card says **Connected to iPad** (or iPhone) and they sync.

## When it syncs

- When the two find each other (both apps open, same Wi-Fi).
- Each time the app comes back to the front while the other is around.
- **Sync now** in Settings → Sync.

iOS pauses apps in the background, so both need to be open at the same moment; a few seconds is enough.
While a review session is open, an incoming sync waits until it ends ("Will sync when this review ends").

## What happens to your data

- **Reviews are combined.** Every review from either device counts, once. Each kanji's and card's memory
  (FSRS) is then worked out again from all the reviews together, so both devices schedule the same.
- **Everything else: the newer change wins**: a note edited on both keeps the later edit; a list gets the
  kanji and words added on either device.
- **Deletions stick.** A word removed from My words, a list deleted, a note cleared stay gone, unless the
  other device added them again afterwards.
- **A box changed by hand** (the box selector, "I know this kanji") wins if it is newer than the kanji's last
  review.
- **The voice and the sync settings stay per device** (each device has its own voices installed).

## Good to know

- Restoring a backup on one device replaces its data; the next sync then merges it with the other device
  (nothing is wiped there). To start both from the same backup, restore it on both.
- Both devices should run the same app version.
- If they don't find each other: both apps open, same Wi-Fi, same code, Local Network allowed in
  iOS Settings → KanjiApp. Turning Sync off and on again restarts the search.

## How it works (for development)

- `services/db/syncMerge.ts`: the merge (pure; commutative and idempotent, so the devices converge).
- `services/db/syncApply.ts`: stores the merged data and replays memories from the merged log
  (`replayWritingAfterSync`, `replayFlashcardsAfterSync`).
- `services/db/tombstones.ts`: deletions, recorded wherever user data is deleted.
- `services/sync.ts`: the protocol (snapshot → merged), the review-session guard (`holdSync`) and settings.
- `modules/kanji-sync/`: the native Multipeer module (installed app only).
- `services/db/__tests__/sync.integration.test.js`: two devices as two databases.
