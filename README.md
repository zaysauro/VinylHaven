<div align="center">

# 💿 Vinyl Haven

### A cozy record store in the browser, with a turntable you can actually play.

Upload your own MP3s, design a cover for each record in the built-in cover studio, then drag it onto the platter and drop the needle. Store albums play procedural lo-fi; your records play the real file with vinyl warmth and crackle. Zero build step.

[![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=for-the-badge&logo=html5&logoColor=white)](index.html)
[![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=for-the-badge&logo=css3&logoColor=white)](css/styles.css)
[![JavaScript](https://img.shields.io/badge/Vanilla_ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)](js/app.js)
[![Web Audio](https://img.shields.io/badge/Web_Audio_API-procedural-8B5CF6?style=for-the-badge)](js/app.js)

</div>

---

## ✨ Features

- 💿 **Play your own MP3s:** upload MP3/M4A/OGG/WAV/FLAC, or drop the file straight onto the turntable. Title, artist, year, genre and embedded cover art are read from the ID3 tags
- 🎨 **Cover studio:** gradients, 8 patterns (vinyl grooves, sunburst, halftone…), your own photo with zoom/drag/filters (B&W, sepia, duotone, 70s fade), 5 fonts, vintage frame and ring wear, 9 presets, "surprise me", PNG download. Or just upload a finished image
- 💾 **Your collection persists:** records (audio + cover) are saved in the browser with IndexedDB; edit or delete them any time. Nothing is uploaded to a server
- 📦 **Back up and move your collection:** "Export collection" downloads one `.vinylhaven` file with every record, cover and studio photo; "Import" (or dropping the file on the page) restores it in any browser. The shelf also shows how much space is used and left
- 📱 **Safari / iPhone ready:** audio is unlocked on the first tap, plays with the silent switch on (iOS 17+), recovers after calls, and files are stored in a way Safari keeps readable
- 🎚️ **Interactive turntable:** play/pause, seek bar, 33/45 RPM (real pitch shift on MP3s), volume, scratch, spin-up/spin-down motor effect, tonearm that tracks the song position
- 🔒 **Keeps playing in the background (apps):** on Android a notification and the lock screen show the record and cover, with play/pause, ±10 s and a seek bar; headphone buttons work too. On iPhone the music keeps playing with the screen locked and shows on the lock screen
- 📂 **"Open with Vinyl Haven" (apps):** open an MP3 from Files, e-mail or WhatsApp and it becomes a new record; open a `.vinylhaven` backup and the collection is imported
- 🔤 **Works offline:** fonts are bundled with the site (`fonts/`), nothing is loaded from other servers
- ⌨️ **Keyboard and media keys:** Space to play/pause, ←/→ to seek, plus Media Session (lock screen controls and artwork)
- 🎶 **Procedural sound:** store albums play lo-fi synthesized in real time with vinyl hiss and pops
- 🖱️ **Drag and drop:** mouse drag, or long-press and drag on touch screens
- 🗂️ **Catalog:** 6 fictional albums, genre filters and real-time search
- 🛒 **Cart:** add/remove items, counter, subtotal, slide-out drawer and checkout
- 🎨 **Warm aesthetic:** aged paper, wood and amber, built with CSS custom properties and animations

## 🚀 Run it

No build. Just serve the folder (or open `index.html` directly):

```bash
python -m http.server 8080
```

Fonts are bundled in `fonts/` (SIL Open Font License, see `fonts/OFL.txt`). Store albums are synthesized; your uploaded records stay in your browser's storage.

## ✅ Tests

```bash
npm install
npx playwright install chromium
npm test
```

`tests/e2e.js` opens the site in Chromium and checks, end to end: loading with no errors and no outside requests, ID3 tags, the cover studio, MP3 playback, seek, 45 RPM, editing, saving across reloads, export and import into a fresh browser, deleting, the touch drag on a phone-sized screen, and the Android/iOS bridges (file saving byte by byte, the playback notification and its buttons, "Open with"). CI runs it on every push.

## 📱 Android, iPhone and Mac apps

The same turntable also ships as native apps that wrap the site, so your collection lives inside the app.

### Android (APK)

- **Ready to install:** [`dist/VinylHaven.apk`](dist/VinylHaven.apk). Copy it to the phone, open it and allow "install unknown apps" when asked. Android 8.0 or newer
- **Build it yourself:** `cd android && ./gradlew assembleRelease` (needs JDK 17+ and the Android SDK). The APK lands in `android/app/build/outputs/apk/release/`
- Kotlin + WebView, served from `https://appassets.androidplatform.net` so storage is persistent. Uploads use the Android file picker, "Export collection" and "Download PNG" open "Save to…", the back button closes dialogs and then sends the app to the background. A foreground service (`PlaybackService`) with a `MediaSession` keeps the music going and powers the notification and lock-screen controls (Android 13+ asks for notification permission the first time you play)
- The APK is signed with `android/app/sideload.keystore`, a key kept **public on purpose** so newer APKs install over older ones. To publish on Google Play, create your own key and change `signingConfigs` in `android/app/build.gradle.kts`

### iPhone / iPad (Swift)

- Open `ios/VinylHaven.xcodeproj` in **Xcode 16 or newer**, pick your Apple ID under *Signing & Capabilities → Team*, plug in the iPhone and press Run. A free Apple ID works for your own device (the app expires after 7 days; a paid developer account removes that limit and allows TestFlight / App Store)
- SwiftUI + WKWebView, iOS 16+. The site is served from `vinylhaven://app/` so storage is persistent; audio uses the "playback" session so it plays with the silent switch on; exports open the share sheet ("Save to Files", AirDrop…); background audio is enabled. On iPhone the record's audio is played directly by the system (iOS pauses Web Audio in the background), so the volume slider is hidden: use the phone's volume buttons
- iOS only installs apps signed with an Apple account, so there is no ready-to-install file for iPhone like the APK

### Mac (Swift)

- **Download:** open the latest run of the *Testes e apps* workflow in the repository's **Actions** tab and download the `VinylHaven-mac` artifact (or the `VinylHaven-mac.zip` asset of a release). Unzip it and drag **Vinyl Haven.app** into **Applications**. macOS 13 or newer, Apple Silicon and Intel
- **First launch:** the app is not notarized by Apple, so macOS blocks it the first time. Open it once, then go to *System Settings → Privacy & Security* and click **Open Anyway**. Or run `xattr -dr com.apple.quarantine "/Applications/Vinyl Haven.app"` in Terminal
- **One command with Xcode installed:** `bash macos/install.sh` builds the app, installs it in Applications, pins it to the Dock and opens it (outside the repository: `curl -fsSL https://raw.githubusercontent.com/zaysauro/VinylHaven/claude/relaxed-fermat-6b8blh/macos/install.sh | bash`)
- **Or build it in Xcode:** open `macos/VinylHaven.xcodeproj` in Xcode 16 or newer and press Run (no Apple account needed, it is signed ad hoc)
- AppKit + WKWebView. Native menus (⌘O upload a record, ⇧⌘I / ⇧⌘E import/export the collection, ⌘P play/pause, ⌘3 / ⌘4 RPM), the Mac's own Open and Save dialogs, drag MP3s from Finder onto the turntable, and "Open With → Vinyl Haven" or double-clicking a `.vinylhaven` backup. Closing the window hides the app and the music keeps playing; click the Dock icon to bring it back

### Automatic builds

`.github/workflows/apps.yml` runs the tests and builds the apps on every push: the APK on Linux, the iOS app on macOS (simulator build plus an unsigned `.ipa`) and the Mac app (`VinylHaven-mac.zip`). Download them from the run's *Artifacts*. Pushing a tag such as `v1.0.0` also creates a GitHub Release with the APK, the unsigned `.ipa` and the Mac app.

All the apps copy `index.html`, `css/`, `js/`, `fonts/` and `assets/icon.svg` from the repository root at build time, so a change to the site reaches the apps on the next build. `dist/VinylHaven.apk` is a snapshot: rebuild and replace it after changing the site.

## 🧱 Structure

| File | Role |
|---|---|
| `index.html` | store layout: header, turntable, shelf, cart, upload and cover studio dialogs |
| `css/styles.css` | theme, layout and animations |
| `js/app.js` | catalog, audio engine (MP3 + synth), animation loop, upload form, drag and drop, filters, search and cart |
| `js/cover-studio.js` | canvas cover renderer (`CoverArt`) and the studio editor (`CoverStudio`) |
| `js/id3.js` | tiny ID3v2 reader for tags and embedded cover art |
| `js/db.js` | IndexedDB storage for your records |
| `js/native.js` | bridge to the Android and iOS apps (saving files, now-playing info) |
| `css/fonts.css`, `fonts/` | bundled web fonts |
| `tests/` | end-to-end tests (Playwright) and their sample MP3 |
| `assets/` | app icon (SVG for the site, 1024 px PNG for iOS) |
| `android/` | Android app (Kotlin, Gradle) |
| `ios/` | iPhone/iPad app (Swift, Xcode) |
| `macos/` | Mac app (Swift, AppKit, Xcode) |
| `dist/VinylHaven.apk` | ready-to-install Android build |
| `.github/workflows/apps.yml` | CI that runs the tests and builds the apps |

### Why it feels smooth

- The platter and tonearm are driven by one `requestAnimationFrame` loop with eased velocity, so the record speeds up, slows down and changes RPM without jumps, and the loop sleeps when nothing moves
- Store-album notes are scheduled ahead on the audio clock instead of with `setInterval`, and every node is stopped and disconnected after use
- One delegated listener for the whole shelf, debounced search, and cover previews redrawn at most once per frame

## 💡 Learn from it

A compact example of:

- Routing an `<audio>` element through the **Web Audio API** and synthesizing music and noise (oscillators, filters, noise buffers)
- Drawing images, gradients, patterns and text on **canvas**
- Storing files offline with **IndexedDB**
- Native **HTML5 drag and drop** plus a touch fallback
- Building a full storefront UI in **vanilla JavaScript**, no framework

<div align="center">

**Drop the needle, and drop a ⭐ if it made you smile.**

</div>
