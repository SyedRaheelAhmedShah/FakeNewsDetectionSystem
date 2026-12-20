# VeriCheck — Feature Inventory

Syed asked for **all** roadmap features in the frontend now, as the final
frontend delivery, with the backend adapted afterwards. So this document is
no longer a wish list — it is an honest inventory of what state each feature
is in. Every feature below has a frontend screen/flow, typed API contract
types, and an honest pending state where the backend does not exist yet.
**Nothing in section (c) works end-to-end until the backend phase implements
the named endpoint** — the app says so on screen instead of faking data.

The full request/response contract for every pending endpoint is in
`docs/frontend_backend_contract.md` (Discuss detail:
`docs/discuss_backend_contract.md`).

## (a) Works now, locally on the device (no backend needed)

| Feature | What works today |
|---|---|
| Local profile auth | Login / signup / OTP / password-reset screens store a profile **on this device only**; no email is sent, no password reaches a server. Backend has no auth yet. |
| History, bookmarks, saved reports | Verification history with search + verdict filters, bookmarks, delete; saved reports persist locally and open offline. |
| Offline saved reports | Saved evidence reports are readable with no connection; the app shows an explicit offline state instead of spinning. |
| PDF / share export of a report | A saved report can be exported/shared from the device (printable evidence artefact for examiners). |
| Theme + UI language | Light / dark / system theme; English / Urdu UI. |
| Backend-URL configuration | Emulator / LAN device / HTTPS presets, validation, real "Test connection" against `/health`. |
| Learn + demo samples | Labelled hypothetical/demo content — not live news, not fact-checks. |
| Settings | Chat language, default radius, translation mode, location privacy, notification preferences (stored locally; push delivery is section (d)). |
| Follow topics (local list) | Choosing/following topics is stored on-device; alerts generated from them need the backend (section (c)). |
| Approximate-area picker | Manual area selection for Nearby/heatmap — no GPS required, coarse area only, never exact location. |

## (b) Works now with the current FastAPI backend

These call endpoints that **already exist** in the sibling `vericheck-ai`
backend. Verdicts are evidence-first: reliable retrieved evidence outweighs
the ML writing-style score, and weak/conflicting evidence → `Unverified`,
never a forced Real/Fake.

| Feature | Endpoint(s) |
|---|---|
| Text verification | `POST /verify` |
| URL verification | `POST /verify/url` |
| File verification (document/text extraction) | `POST /verify/file` |
| Claim extraction | `POST /extract-claims` |
| Evidence search | `POST /search` |
| Top headlines (Home + Trending) | `GET /news/top-headlines` |
| History sync + report fetch | `GET /history`, `GET /report/{id}` |
| Backend health / model status | `GET /health`, `GET /models` |
| Result screen | Claim breakdown, evidence list with citations, model writing-style card kept visibly separate from the verdict. |

## (c) Frontend done — backend phase pending

Screens, navigation, typed contract types and honest pending/DEMO states are
in the app. Each row names the contracted endpoint the backend must
implement next phase (full schemas in `docs/frontend_backend_contract.md`).
Until then the UI shows a "backend update pending" state — **no fake users,
comments, votes, AI answers or heatmap data are presented as real.**

| Feature | Contracted endpoint(s) — not yet implemented | Notes |
|---|---|---|
| Discuss v2 — AI chat (multilingual: Auto/English/Urdu/Roman Urdu/Spanish + more) | `POST /discuss/{report_id}/chat` | Pinned verdict + evidence header, suggested questions, citations. Until live, answers are clearly labelled on-device report summaries. |
| Discuss v2 — Nearby radius comments (1–50 km) | `GET /discuss/{report_id}/comments`, `POST /discuss/{report_id}/comments`, `POST /discuss/{report_id}/comments/{id}/replies`, `POST /discuss/{report_id}/comments/{id}/like`, `POST /discuss/{report_id}/comments/{id}/report`, `DELETE /discuss/comments/{id}` | Threaded comments/replies, likes, report, delete, bookmark + follow-discussion. Coarse area only. |
| Comment/chat translation | `POST /translate` | Per-comment translation; self-hosted LibreTranslate planned (free/open-source). |
| Claim timeline | `GET /discuss/{report_id}/timeline` | First seen → updates → fact-checks, from provider timestamps. |
| Source credibility profiles | `GET /sources/{domain}` | Publisher track record aggregated over stored reports. Show evidence, not defamatory labels. |
| Follow topics + alerts inbox | `POST /topics/{topic_id}/follow`, `GET /alerts`, `POST /alerts/{id}/read` | Backend scheduler generates alerts; inbox works by polling until push exists (section (d)). |
| Community voting + reputation | `POST /discuss/{report_id}/vote`, `GET /me/reputation` | Crowd signal shown **beside** the AI verdict, never changing it. Needs real auth + anti-brigading before public launch. |
| Misinformation heatmap | `GET /heatmap` | Aggregated coarse areas only; privacy review essential before real data. |
| Moderation queue (admin) | `GET /admin/reports`, `POST /admin/reports/{id}/action` | Required once comments are public; simple web page over the reports queue is enough. |

## (d) Native setup required (in your RN CLI project)

These features have their frontend interface in the app, but they only light
up after native libraries/permissions are added to your existing
`android/` / `ios/` folders. Exact steps are in `README.md`
("Native setup for the new features"). All libraries named are free /
open-source.

| Feature | Native piece needed |
|---|---|
| Voice input (speech-to-text) | `@react-native-voice/voice`; Android `RECORD_AUDIO`, iOS `NSSpeechRecognitionUsageDescription` + `NSMicrophoneUsageDescription`. Language support varies by device. |
| Read-aloud (TTS) | `react-native-tts`; no special permission, uses on-device voices. |
| Share-sheet intake ("Verify with VeriCheck" from WhatsApp/browser) | Android `ACTION_SEND` (`text/plain`) intent filter + `MainActivity` intent handling; iOS Share Extension target. Needs the native folders — cannot be done in JS alone. |
| GPS-based Nearby radius | `@react-native-community/geolocation`; Android `ACCESS_COARSE_LOCATION` (coarse only, by design), iOS `NSLocationWhenInUseUsageDescription`. Manual area picker works without it. |
| Push notifications for alerts | FCM (free tier) + notification permission (`POST_NOTIFICATIONS` on Android 13+, iOS APNs entitlement). Until then the alerts inbox polls. |
| Deep links (`vericheck://`) | Android intent-filter scheme + iOS `CFBundleURLTypes` registration. |

## Future beyond this delivery

- **Image/video verification + reverse image search** — explicitly skipped
  for this delivery at Syed's request; not implemented or pending.
- **Browser extension** — verify while reading news; separate codebase,
  reuses the backend API.
- **Real accounts + sync** — auth backend, password-reset email, privacy
  policy; unlocks multi-device history and real moderation identity.
- **Full UI localisation** — Spanish, Arabic (RTL), etc. Chat/comments are
  already multilingual; this is translation files + RTL layout QA.
- **Accessibility pass** — screen-reader flows, font scaling, contrast
  audit with TalkBack/VoiceOver on device (labels/touch targets partially
  done).

## Deliberately not recommended

- **Paid APIs** (Google Translate, premium search) —
  the free/open-source stack covers the demo and the viva; paid tiers add
  cost without academic value. No paid dependency without Syed's approval.
- **Letting community votes change verdicts** — verdicts stay
  evidence-based; crowd opinion is context beside the verdict, not proof.
- **Exact-location features** — privacy risk, no academic benefit over
  approximate radius/coarse area.
- **More ML models before finishing M6–M8 evaluation** — the eight-model
  comparison + LIAR generalisation is the academic core; protect that time.
