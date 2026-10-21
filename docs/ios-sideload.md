# Building and sideloading the iOS app (free Apple ID)

How to run KanjiApp as a real app instead of inside Expo Go, without a paid Apple Developer account.
GitHub Actions builds an **unsigned** `.ipa` on a Mac in the cloud; a sideloading tool on Windows signs it
with your free Apple ID and installs it. A free Apple ID signature lasts **7 days**, so the app must be
re-signed (refreshed) weekly.

> Not yet tried end to end. Expect the first run to need small fixes; the build log says where.

## 1. Build the .ipa (GitHub Actions)

1. Push the repository to GitHub (with `assets/dict.db` committed; the workflow checks for it).
2. On GitHub open **Actions** → **iOS unsigned IPA** → **Run workflow** (branch `main`).
3. Wait for the run to finish (roughly 15–30 minutes).
4. Open the finished run, download the **KanjiApp-unsigned-ipa** artifact (a `.zip`) and unzip it to get
   `KanjiApp-unsigned.ipa`. Artifacts are kept for 14 days.

Cost: free and unlimited for **public** repositories. For **private** repositories GitHub's free plan
includes 2,000 minutes a month, but macOS minutes count 10×, so that is about 200 macOS minutes: on the
order of 7–10 builds a month.

## 2. One-time setup

On the Windows PC:

1. Install **iTunes** and **iCloud** from Apple's website (the Microsoft Store versions don't work with
   sideloading tools).
2. Install **Sideloadly** (sideloadly.io).

On the iPhone (iOS 16 or later):

1. Connect it to the PC with a cable and tap **Trust This Computer**.
2. Enable **Settings → Privacy & Security → Developer Mode** (the phone restarts). Apps signed with a free
   Apple ID only open with Developer Mode on.

Consider using a separate Apple ID for signing rather than your main one.

## 3. Install

1. Open Sideloadly, drag in `KanjiApp-unsigned.ipa`, select the iPhone, enter the Apple ID and click
   **Start**. Enter the two-factor code when asked.
2. On the iPhone: **Settings → General → VPN & Device Management** → your Apple ID → **Trust**.
3. Open KanjiApp. The dictionary is installed on first launch (a few seconds).

## 4. Every 7 days: refresh

After 7 days the app stops opening until it is re-signed. Your data stays on the phone; re-signing does
not delete it as long as you don't delete the app.

- **Sideloadly:** install the same (or a newer) `.ipa` again with the same Apple ID. It can also refresh
  automatically over Wi-Fi while the PC is on (enable auto-refresh in Sideloadly).
- **Alternatives:** AltStore (needs AltServer running on the PC) or SideStore (refreshes on the phone
  itself after a one-time setup).

## 5. Updating the app

Run the workflow again and install the new `.ipa` over the old one with the same Apple ID. The bundle
identifier (`com.personal.kanjiapp` in `app.json`) must stay the same, or iOS treats it as a different
app with its own, empty data.

## Free Apple ID limits

- At most **3** sideloaded apps installed at once.
- At most **10** new app IDs per 7 days. A future home-screen widget is a separate app extension and uses
  its own app ID.
- No push notifications, iCloud or other paid capabilities (KanjiApp doesn't need them).

## Before switching from Expo Go

Expo Go keeps its data in its own storage, so progress does not carry over to the sideloaded app. In
Expo Go, use **Settings → Export progress**, then **Restore from backup** in the new app.

## Troubleshooting

- **Build fails with an Xcode or iOS SDK version error:** the Expo SDK needs a newer Xcode than the runner
  default; the workflow picks the latest stable Xcode, so check the log for the version it used.
- **"Unable to install" or the app won't open:** check Developer Mode is on and the profile is trusted.
- **The app opens to a red error screen about a development server:** a Debug build was installed; the
  workflow builds Release, which contains the JavaScript bundle and needs no PC.
