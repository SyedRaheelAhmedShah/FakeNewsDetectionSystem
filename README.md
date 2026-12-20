# VeriCheck — React Native frontend

VeriCheck is a fake-news detection and evidence-verification app. This repo is
the **React Native CLI** frontend (React Native 0.88, React 19, TypeScript,
Redux Toolkit, React Navigation 7). It talks to the **FastAPI backend** in the
sibling `vericheck-ai` project, which extracts claims, runs ML writing-style
models, retrieves evidence from news/fact-check providers, and returns a
verdict where **reliable evidence outweighs the model score** (weak or
conflicting evidence → `Unverified`, never a forced Real/Fake).

This is the **final frontend delivery**: every roadmap feature has its screen,
typed API contract and honest pending state in the app now; the backend is
adapted to that contract in the next phase. Full inventory:
`docs/feature_roadmap.md`. Full contract: `docs/frontend_backend_contract.md`
(Discuss detail: `docs/discuss_backend_contract.md`).

> **Honesty notes up front**
>
> - **Accounts are local profiles only.** The backend has no auth yet. Login /
>   signup / OTP / password-reset screens store a profile **on this device
>   only**; no email is sent and no password is sent to the server.
> - **Demo samples are labelled.** Sample claims and the Learn quiz are
>   hypothetical/demo content, not live news and not fact-checks.
> - **New features are frontend-first; their backend endpoints do not exist
>   yet.** Discuss v2 (multilingual AI chat + Nearby radius comments), claim
>   timeline, source credibility profiles, follow-topics alerts inbox,
>   community voting + reputation and the misinformation heatmap call the
>   contract in `docs/frontend_backend_contract.md`; the backend implements
>   it next phase. Until then the UI shows honest "backend update pending"
>   states (and clearly labelled on-device report summaries / opt-in DEMO
>   previews) — no fake users, comments, votes or AI answers are presented
>   as real. Community votes, when live, sit **beside** the verdict and
>   never change it.
> - **Voice/TTS, GPS radius, share-sheet intake and push need native setup**
>   in your existing `android/` / `ios/` folders — see
>   [Native setup for the new features](#native-setup-for-the-new-features).
>   Without it those interfaces stay in their pending state; everything
>   else still works. Location is always coarse/approximate, never exact.
> - **No API keys in the app.** Evidence-provider keys live only in the
>   backend `.env`. Never put a key in this codebase.
> - **No `android/` / `ios/` folders are included yet.** See
>   [Generating the native folders](#generating-the-native-folders-android--ios).

All commands below are **Windows PowerShell, one line at a time** — paste one
line, press Enter, wait for it to finish, then paste the next.

---

## Features

**Works now with the current backend**

- Text / URL / file (document) verification (`/verify`, `/verify/url`,
  `/verify/file`), claim breakdown, evidence list with citations, model
  writing-style card kept separate from the verdict.
- Home with backend health + quick verify + live top headlines; Trending.
- History with search, verdict filters, bookmarks, backend sync, delete.

**Works now locally on the device**

- Local profile auth, light/dark/system theme, English/Urdu UI.
- Offline saved reports (readable with no connection) + PDF/share export.
- Follow-topics list, approximate-area picker, settings (chat language,
  default radius, translation mode, location privacy, notifications).
- Backend-URL configuration for emulator / LAN device / HTTPS.

**Frontend done — backend phase pending** (contracted endpoints in
`docs/frontend_backend_contract.md`; screens show pending states until then)

- Discuss v2: AI Chat (multilingual — Auto/English/Urdu/Roman Urdu/Spanish
  + more, citations, suggested questions) | Nearby radius comments
  (1–50 km, threaded replies, likes, report/delete, per-comment translation).
- Claim timeline, source credibility profiles.
- Follow topics + alerts inbox.
- Community voting + reputation (beside the verdict, never changing it).
- Misinformation heatmap (aggregated coarse areas only).

**Needs native setup** (steps below): voice input + read-aloud (TTS),
share-sheet intake ("Verify with VeriCheck"), GPS-based radius, push
notifications, `vericheck://` deep links.

## Prerequisites

- **Node.js 22.13 or newer** (check with `node -v`) and npm.
- **JDK 17** (required by React Native 0.88 Android builds; check `java -version`).
- **Android Studio** with an Android SDK + emulator (for Android), and the
  `ANDROID_HOME` environment variable set.
- **Python 3.11+** for the backend.
- iOS builds need a **Mac with Xcode + CocoaPods**; they cannot be built on Windows.
- Follow the official React Native environment setup for your platform if
  anything above is missing: <https://reactnative.dev/docs/set-up-your-environment>
  (choose "React Native CLI", not Expo).

## 1. Install frontend dependencies

```powershell
cd path\to\vericheck-frontend
npm install
```

## 2. Start the backend (separate PowerShell window)

The backend lives in the sibling `vericheck-ai` folder. Easiest path — its
setup script creates the venv, installs requirements, creates `.env` from the
example (never overwriting yours), and starts the server:

```powershell
cd path\to\vericheck-ai
powershell -ExecutionPolicy Bypass -File .\setup-and-run.ps1
```

Then fill in **only your own rotated provider keys** in `vericheck-ai\.env`
(open it with `notepad .env`). Leave providers you don't have empty — they are
simply skipped. Never paste keys in chat or commit `.env`.

Manual alternative, one line at a time:

```powershell
cd path\to\vericheck-ai
py -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:PYTHONPATH = "src"
.venv\Scripts\python.exe -m uvicorn vericheck.backend.app:app --host 0.0.0.0 --port 8000
```

Verify it is up (new PowerShell window):

```powershell
Invoke-RestMethod http://localhost:8000/health
```

You should see `status: ok` plus which models/providers are configured.
API docs: <http://localhost:8000/docs>. Keep the backend window open while
using the app; `Ctrl+C` stops it.

> `--host 0.0.0.0` matters: it lets an emulator/phone reach the backend.
> Without it the server only listens on your PC itself.

## 3. Point the app at the backend

Default backend address: **`http://10.0.2.2:8000`** (Android emulator).
You can change it in the app under **Profile → Backend server** (presets,
validation, and a real "Test connection" button that calls `/health`), or set
the build-time default with `npm run configure` (see below).

| Where the app runs | Backend URL to use | Notes |
| --- | --- | --- |
| Android emulator | `http://10.0.2.2:8000` | `10.0.2.2` is the emulator's alias for your PC. `localhost` inside the emulator means the emulator itself — wrong. |
| iOS simulator | `http://localhost:8000` | The simulator shares your Mac's network. |
| Physical phone (same Wi-Fi) | `http://192.168.1.10:8000` | Replace `192.168.1.10` with your PC's LAN IP: run `ipconfig` and use the IPv4 address. Backend must run with `--host 0.0.0.0`, and Windows Firewall must allow Python on port 8000 (private network). |
| Production | `https://your-server.example` | HTTPS only. |

**Cleartext (plain HTTP) note:** HTTP is allowed only for local development
(emulator / simulator / LAN). Android **release** builds block cleartext
traffic by default and iOS App Transport Security blocks it too, so a
production backend must be HTTPS. For a debug build on a physical Android
device you may need `android:usesCleartextTraffic="true"` on the
`<application>` tag in `android/app/src/main/AndroidManifest.xml` (debug
manifest only — remove/avoid it for release).

Build-time default (optional; the in-app setting overrides it):

```powershell
$env:API_BASE_URL = "http://192.168.1.10:8000"
npm run configure
```

This rewrites `front-end/src/config/runtime.ts`. It accepts HTTPS anywhere
and HTTP only for localhost/emulator/private-LAN addresses, and rejects
credentials, paths and query strings.

## Generating the native folders (android / ios)

This repo intentionally ships **without** `android/` and `ios/` (they were
not part of the original upload, and fabricating them would break the build).
React Native 0.88 has **no `eject` command**; the supported way is to
generate a fresh template app with the same name/version and copy its native
folders in:

```powershell
cd ..
npx @react-native-community/cli@20.2.0 init FakeNewsDetection --version 0.88.0 --skip-install
Copy-Item -Recurse FakeNewsDetection\android vericheck-frontend\android
Copy-Item -Recurse FakeNewsDetection\ios vericheck-frontend\ios
```

The project name `FakeNewsDetection` must match `app.json` (`name`), which is
what `index.js` registers. `displayName` in `app.json` is `VeriCheck`.

Then, in the copied native projects:

1. **Deep-link scheme** `vericheck://` — see
   [Deep-link scheme registration](#deep-link-scheme-registration) below.
2. **Cleartext for local dev** (debug only): see the note above.
3. **Permissions** for the new features: see
   [Native setup for the new features](#native-setup-for-the-new-features).
4. **iOS pods** (Mac only):

   ```powershell
   cd ios
   pod install
   cd ..
   ```

Delete the temporary `FakeNewsDetection` folder afterwards if you like; only
its `android/` and `ios/` were needed.

## Native setup for the new features

Do these in **your** RN CLI project's native folders (generated above, or
your existing project's). All libraries are free/open-source. After any
native change, rebuild the app (`npm run android` / `npm run ios`) — a JS
reload is not enough. iOS steps need a Mac with Xcode.

### Voice input + read-aloud (TTS)

```powershell
npm install @react-native-voice/voice
npm install react-native-tts
cd ios
pod install
cd ..
```

Android — add to `android/app/src/main/AndroidManifest.xml`, above
`<application>`:

```xml
<uses-permission android:name="android.permission.RECORD_AUDIO" />
```

iOS — add to `ios/FakeNewsDetection/Info.plist`:

```xml
<key>NSSpeechRecognitionUsageDescription</key>
<string>VeriCheck uses speech recognition so you can dictate a claim to verify.</string>
<key>NSMicrophoneUsageDescription</key>
<string>VeriCheck uses the microphone so you can dictate a claim to verify.</string>
```

Notes: speech recognition uses the device's on-device/OS speech service —
language support (e.g. Urdu) varies by device and installed language packs.
TTS uses on-device voices; no extra permission is needed.

### Share-sheet intake ("Verify with VeriCheck")

Lets users share text/a link from WhatsApp, a browser, etc. straight into
the verify flow.

**Android** — add this intent filter inside the main `<activity>` in
`android/app/src/main/AndroidManifest.xml` (next to the existing
`MAIN`/`LAUNCHER` filter):

```xml
<intent-filter>
    <action android:name="android.intent.action.SEND" />
    <category android:name="android.intent.category.DEFAULT" />
    <data android:mimeType="text/plain" />
</intent-filter>
```

Then handle the incoming intent in
`android/app/src/main/java/com/fakenewsdetection/MainActivity.kt` — sketch
(adapt the package name to yours; forward the shared text to JS via the
deep link so the existing navigation handles it):

```kotlin
override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    handleShareIntent(intent)
}

override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleShareIntent(intent)
}

private fun handleShareIntent(intent: Intent?) {
    if (intent?.action == Intent.ACTION_SEND && intent.type == "text/plain") {
        val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT) ?: return
        val uri = Uri.parse(
            "vericheck://verify?text=" + Uri.encode(sharedText)
        )
        startActivity(Intent(Intent.ACTION_VIEW, uri))
    }
}
```

**iOS** — a Share Extension is a separate Xcode target (Mac only):

1. Open `ios/FakeNewsDetection.xcworkspace` in Xcode.
2. File → New → Target → **Share Extension**, name it e.g.
   `VeriCheckShare`, language Swift.
3. In the extension's `Info.plist`, set `NSExtensionActivationRule` to
   accept text/URLs (`NSExtensionActivationSupportsText` and
   `NSExtensionActivationSupportsWebURLWithMaxCount` = 1).
4. In `ShareViewController.swift`, read the shared item from
   `extensionContext.inputItems`, then open
   `vericheck://verify?text=<percent-encoded text>` via the responder chain
   (`UIApplication.shared.open` is unavailable inside extensions — walk
   `next` responders to find the `UIApplication`), and call
   `extensionContext.completeRequest(returningItems: nil)`.
5. Build/run the main app target; "VeriCheck" then appears in the iOS
   share sheet (enable it under More… the first time if hidden).

### GPS-based Nearby radius (optional)

The manual approximate-area picker works without this. For device location
(coarse only, by design — never exact):

```powershell
npm install @react-native-community/geolocation
cd ios
pod install
cd ..
```

Android — add to `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />
```

Do **not** add `ACCESS_FINE_LOCATION`; coarse area is all Nearby/heatmap use.

iOS — add to `ios/FakeNewsDetection/Info.plist`:

```xml
<key>NSLocationWhenInUseUsageDescription</key>
<string>VeriCheck uses your approximate area to show discussions near you.</string>
```

### Push notifications for alerts (optional, later)

The alerts inbox works by polling once the backend alerts endpoint exists.
For push delivery, add Firebase Cloud Messaging (free tier) via
`@react-native-firebase/app` + `@react-native-firebase/messaging`, declare
`POST_NOTIFICATIONS` in `AndroidManifest.xml` (Android 13+), and enable the
Push Notifications capability + APNs key in Xcode for iOS. This also needs
the backend to store device tokens and send pushes — part of the backend
phase, not this delivery.

### Deep-link scheme registration

Scheme: `vericheck://` (used by share intake and notification taps).

Android — add inside the main `<activity>` in `AndroidManifest.xml`:

```xml
<intent-filter>
    <action android:name="android.intent.action.VIEW" />
    <category android:name="android.intent.category.DEFAULT" />
    <category android:name="android.intent.category.BROWSABLE" />
    <data android:scheme="vericheck" />
</intent-filter>
```

iOS — add to `ios/FakeNewsDetection/Info.plist`:

```xml
<key>CFBundleURLTypes</key>
<array>
  <dict>
    <key>CFBundleURLName</key>
    <string>com.vericheck.app</string>
    <key>CFBundleURLSchemes</key>
    <array>
      <string>vericheck</string>
    </array>
  </dict>
</array>
```

## Dropping this into your existing React Native CLI project

If you already have a working RN CLI project (with its own `android/`/`ios/`),
copy these from this repo into it, keeping your native folders:

- `App.tsx`, `index.js`, `app.json` (set `name` to your existing app name if
  it differs — it must match the native registration)
- the whole `front-end/` folder and the `docs/` folder
- root config files: `babel.config.js`, `metro.config.js`, `tsconfig.json`,
  `.eslintrc.js`, `.prettierrc.js`, `jest.config.js`, `jest.setup.js`,
  `react-native.config.js`, `.watchmanconfig`, `.gitignore`
- merge `package.json`: add this repo's `dependencies`/`devDependencies` and
  scripts into yours (keep your project `name`), then:

```powershell
npm install
cd ios
pod install
cd ..
```

Then apply the [native setup](#native-setup-for-the-new-features) for the
features you want lit up (voice/TTS, share intake, GPS, deep links).

## Run the app

Start Metro (leave it running):

```powershell
npm start
```

In a second PowerShell window:

```powershell
npm run android
```

iOS (Mac only):

```powershell
npm run ios
```

## Checks

```powershell
npm run typecheck
npm run lint
npm test
npm run test:ci
```

## Architecture overview

```
index.js                 registers the app from app.json
App.tsx                  re-exports front-end/src/App
docs/
  feature_roadmap.md           feature inventory: works now / backend
                               pending / native setup required
  frontend_backend_contract.md typed contract for every pending endpoint
  discuss_backend_contract.md  Discuss v2 contract detail
front-end/src/
  App.tsx                providers (Redux, safe-area, theme) + RootNavigator
  config/                app constants, backend URL resolution/validation,
                         runtime.ts (generated default backend origin)
  navigation/            RootNavigator (splash → onboarding → local auth →
                         tabs), TabNavigator, deep linking, route types
  screens/               onboarding, auth (local profile), home, scanner
                         (verify + result), history, discuss (AI chat +
                         nearby radius comments), explore (claim timeline,
                         source profiles, follow topics + alerts inbox,
                         community voting/reputation, heatmap), learn,
                         trending, settings/profile/sources/about
  services/              backend.ts (typed FastAPI calls), adapter.ts
                         (response mapping/validation), api.ts (HTTP +
                         errors), authService.ts (local profile),
                         discuss.ts/discussApi.ts (Discuss v2),
                         features.ts (timeline/sources/topics/alerts/
                         voting/heatmap contract calls), voice.ts
                         (voice input/TTS interface), language.ts,
                         location.ts, persistence
  store/                 Redux Toolkit slices: auth, settings, history, chat
  components/ theme/     shared UI kit and design tokens (light/dark/system)
  types/ validation/     shared TypeScript types, yup schemas
front-end/scripts/
  configure.cjs          writes the build-time backend origin (npm run configure)
```

Backend endpoints used **today**: `/health`, `/models`, `/verify` (primary),
`/verify/file`, `/verify/url`, `/extract-claims`, `/search`,
`/news/top-headlines`, `/history`, `/report/{id}`. The backend decides the
verdict; the app displays claims, model analysis, evidence and sources as
returned, and labels demo/legacy records as such. Legacy client-side signal
weights may still be stored locally but are **not used** for verdicts.

Discuss/explore endpoints are **contracted, not yet implemented** — see
`docs/frontend_backend_contract.md`. The app must not be described as having
live community/chat/alerts features until the backend phase lands them.

## Troubleshooting

- **"Network request failed" / backend unreachable in the app**
  1. Is the backend running? `Invoke-RestMethod http://localhost:8000/health`
  2. Right address for the device? Emulator = `10.0.2.2`, iOS simulator =
     `localhost`, physical phone = your PC's LAN IP (see table). Use
     **Profile → Backend server → Test connection**.
  3. Physical device: same Wi-Fi, backend started with `--host 0.0.0.0`,
     Windows Firewall allows Python/port 8000 on private networks.
  4. Release build + `http://` address: cleartext is blocked — use HTTPS.
- **Metro cache / stale bundle:** stop Metro, then
  `npm start -- --reset-cache`. If native deps changed, rebuild the app
  (`npm run android`) instead of only reloading JS.
- **`10.0.2.2` doesn't work on a real phone:** correct — that alias exists
  only inside the Android emulator. Use the LAN IP preset.
- **Port 8000 already in use:** stop the old backend window (`Ctrl+C`) or
  start uvicorn on another port and update the app's backend URL to match.
- **Login/signup "doesn't reach the server":** expected — accounts are local
  profiles on this device (backend has no auth yet). Verification requests
  are what go to the backend.
- **Discuss/explore shows "backend update pending":** expected in this
  delivery — those endpoints are contracted in
  `docs/frontend_backend_contract.md` and land in the backend phase.
- **Voice/share/GPS buttons do nothing or show pending:** the native setup
  above has not been applied to your `android/`/`ios/` folders yet, or the
  app was not rebuilt after applying it.
- **Verdict is Unverified:** that is an honest outcome when evidence is weak
  or conflicting, or when no evidence providers are configured in the
  backend `.env`. Check `/health` (`search_configured`, `providers`).
