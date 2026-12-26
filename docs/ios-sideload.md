# Building and sideloading the iOS app with SideStore (free Apple ID)

How KanjiApp is built and installed on the iPhone and iPad (the way it is used), without a paid Apple Developer
account.

- **GitHub Actions** builds an **unsigned** `KanjiApp-<version>-unsigned.ipa` on a Mac in the cloud.
- **SideStore** (on the iPhone) signs it with your free Apple ID, installs it, and refreshes the signature
  every 7 days. After a one-time setup with the PC, installing, updating and refreshing all happen on the
  phone.

> SideStore's setup tools change from time to time: if a step below doesn't match what you see, follow
> the official guide at https://docs.sidestore.io and come back here for the KanjiApp-specific parts.

## How the pieces fit

```
GitHub Actions (Mac)                         iPhone
  npm ci, type-check, dictionary check               Safari: download artifact .zip
  expo prebuild  -> generates ios/ project     Files: unzip -> KanjiApp-<version>-unsigned.ipa
  Build or reuse the native Release app     SideStore: "+" -> pick the .ipa
  Bundle JS and assets, sign and zip               -> signs with your Apple ID, installs
  upload artifact                              SideStore: "Refresh All" every 7 days
```

A free Apple ID signature lasts **7 days**. When it expires the app won't open until refreshed; the data
inside it is kept.

## Part 1: Build the .ipa on GitHub

### First time only

1. Push the local commits: `git push origin main`. The workflow file
   (`.github/workflows/ios-unsigned-ipa.yml`) must be on GitHub before it appears in the Actions tab.
2. On github.com open the repository → **Actions**. If GitHub asks, click to enable workflows.
3. Decide on visibility (**Settings → General → Danger Zone → Change visibility**):
   - **Public:** macOS build minutes are free and unlimited.
   - **Private:** the free plan includes 2,000 minutes a month, but macOS minutes count 10×, so about 200
     macOS minutes: roughly 7–10 builds a month. Fine if you build once a week or less.

### Each build

0. Push your changes to `main`. For test builds, keep the current version. GitHub numbers each
   artifact separately. For a new release, bump `expo.version` in `app.json` and `version` in
   `package.json`. This triggers a full native build. If you rebuilt the dictionary, commit
   `assets/dict.db` and `assets/dict-version.json` too.
1. **Actions** → **iOS unsigned IPA** → **Run workflow** → branch `main` → **Run workflow**.
   Leave **Force an Xcode archive** unchecked for automatic reuse.
2. Click the new run to follow it. The steps, in order:
   | Step | What it does | Typical time |
   |---|---|---|
   | Set up Xcode | Selects the newest stable Xcode on the runner | seconds |
   | Install dependencies | `npm ci` from `package-lock.json` | 1–2 min |
   | Type-check | `npm run typecheck`, so a broken commit fails before the long native build | ~30 s |
   | Check the bundled dictionary | Fails early if `assets/dict.db` isn't committed | seconds |
   | Generate the native iOS project | Expo recreates `ios/` before any native downloads are restored | seconds |
   | Resolve native dependencies | Restore CocoaPods downloads and run `pod install` to identify the exact dependencies | varies |
   | Build or reuse native code | Reuse a matching app and rebuild the JS and assets, or run the full Xcode archive | varies |
   | Verify the bundle | Check the version, JS bundle and byte-for-byte match with the committed dictionary | seconds |
   | Record the App Group for SideStore | Ad-hoc signs the app and its widget with their entitlements | seconds |
   | Package the .ipa | Zips `Payload/KanjiApp.app` into `KanjiApp-<version>-unsigned.ipa` | seconds |
3. When the run shows a green tick, scroll to **Artifacts** at the bottom of the run page and download
   `KanjiApp-<version>-build-<run number>` (e.g. `KanjiApp-1.1.0-build-4`). Artifacts are kept for
   14 days.

### Checking cache reuse

The run summary shows which path ran and the commit used.

- **Reused native app** means Xcode compilation and linking were skipped. The workflow copies
  the unsigned app and widget, rebuilds the current Expo assets and Hermes bytecode, checks
  the result, and signs and packages a fresh IPA. Changes to lessons, screens and the dictionary
  normally take this path.
- **Full Xcode archive** runs on the first build, after cache eviction, or when native inputs
  change. These include the Xcode build, runner architecture, resolved pods, npm manifests,
  app configuration, generated native resources, local modules, widget and build scripts.
  The **IPA build cache** section shows Clang hits and misses for this path. Swift compiles
  normally. After a successful automatic build, the cache holds the unsigned native app without
  the Metro assets or JS bundle.

For a comparison build, select **Force an Xcode archive**. This bypasses the native app cache
for one run and leaves the existing entry alone. Download and compiler caches can still be used.

If a step fails, open it to read the log; the last red lines usually name the problem (see
Troubleshooting).

## Part 2: One-time SideStore setup (needs the Windows PC once)

SideStore refreshes apps on the phone by talking to the iPhone's own installation service through a
local VPN. For that it needs a **pairing file** from your PC, and it has to be installed once with a
computer-based tool.

1. **Prepare the PC:** install **iTunes** and **iCloud** from Apple's website (not the Microsoft Store
   versions). Connect the iPhone with a cable, unlock it and tap **Trust This Computer**.
2. **Prepare the iPhone (iOS 16+):** **Settings → Privacy & Security → Developer Mode** → on (the phone
   restarts). Apps signed with a free Apple ID only open with Developer Mode on.
3. **Create the pairing file and install SideStore** with the PC tool recommended in the SideStore docs
   (at the time of writing this is done with a small installer or with Jitterbug Pair plus Sideloadly or
   AltServer). The result: SideStore on the home screen and the pairing file on the phone.
4. **Install the VPN app** the SideStore docs name (from the App Store) and turn it on when SideStore asks.
5. **Open SideStore**, select the pairing file when prompted, and sign in with your Apple ID. Consider a
   separate Apple ID for signing rather than your main one.
6. **Trust the profile:** **Settings → General → VPN & Device Management** → your Apple ID → **Trust**.

From here on, the PC is no longer needed.

## Part 3: Install KanjiApp from the phone

1. On the iPhone, open the finished workflow run in **Safari** (sign in to GitHub; artifacts require it)
   and download the `KanjiApp-<version>-build-<N>` artifact.
2. In the **Files** app, open Downloads and tap the `.zip` to extract `KanjiApp-<version>-unsigned.ipa`.
3. In **SideStore** → **My Apps** → **+** → choose `KanjiApp-<version>-unsigned.ipa`. Make sure the SideStore VPN is
   on. SideStore signs and installs it (a minute or so).
   If SideStore asks about the app's extensions, choose **Keep**: they are the Home and Lock Screen widgets.
4. Open KanjiApp. On first launch it copies the bundled dictionary (a few seconds). To add the widgets, see
   `docs/widgets.md`.

## Part 4: Every 7 days: refresh

- Open **SideStore** → **My Apps** → **Refresh All** (with the VPN on). The remaining days are shown under
  each app.
- To make this automatic, the SideStore docs describe an iOS Shortcuts automation that refreshes in the
  background (for example, daily, or when charging).
- If a refresh is missed the app won't open, but its data stays; refresh and it works again. Only
  **deleting** the app deletes its data.

## Part 5: Updating KanjiApp

1. Bump the version, push, run the workflow again (Part 1, steps 0–3) and download the new artifact on the
   phone (Part 3, steps 1–2).
2. In SideStore → **+** → the new `.ipa`. It replaces the installed app and keeps the data, because the
   bundle identifier stays `com.personal.kanjiapp` (in `app.json`; never change it, or iOS treats it as a
   different app with its own, empty data).

## Free Apple ID limits

- At most **3** sideloaded apps at once, and **SideStore counts as one**. KanjiApp's widgets are an app
  extension that counts too: SideStore + KanjiApp + widgets = 3 of 3 (see `docs/widgets.md`).
- At most **10** app IDs per 7 days. The widget extension and its App Group use two more the first time.
- No push notifications, iCloud or other paid capabilities (KanjiApp doesn't need them).

## Troubleshooting

- **The run never appears in Actions:** the workflow file isn't on GitHub yet (`git push`), or Actions are
  disabled for the repository.
- **The run fails after 15 minutes with no steps** ("not acquired by Runner"): GitHub had no free Mac. Nothing to do: the
  workflow **Retry the IPA build** (`.github/workflows/retry-ios-ipa.yml`) starts it again until it gets one, for up to about
  6 hours. A build that ran and failed is not retried. To stop it, cancel the build, or the retry run if the build has just failed.
- **"Type-check" fails:** run `npm run typecheck` locally; fix and push.
- **"Check dependencies match the Expo SDK" fails:** run `npx expo install --fix` locally, run the checks
  (`npm test`, `npm run typecheck`), commit `package.json` and `package-lock.json`.
- **"Check the bundled dictionary" fails:** run `npm run db:build` locally and commit `assets/dict.db` and
  `assets/dict-version.json`.
- **Prebuild or CocoaPods errors:** usually a dependency mismatch; `npx expo install --check` locally
  shows packages that don't match the Expo SDK.
- **Xcode or iOS SDK version errors:** the Expo SDK may need a newer Xcode than the runner has; check which
  version "Set up Xcode" picked.
- **SideStore can't install or refresh:** the VPN is off, or the pairing file is stale (redo the pairing
  step from Part 2 after an iOS update or after resetting the phone's trust settings).
- **Signing in fails (October 2026):** iloader's SMS two-factor login failed, so use a code from a trusted device.
  SideStore's sign-in gave error -80045, which went away after changing or resetting the anisette server.
- **KanjiApp won't open after installing:** Developer Mode is off, or the profile isn't trusted.
- **Red error screen about a development server:** a Debug build was installed; the workflow builds
  Release, which contains the JavaScript bundle and needs no PC.
