# VeriCheck — Frontend ↔ Backend Contract (frontend-first)

The React Native frontend already calls the endpoints in this document
(`front-end/src/services/discussApi.ts`, `front-end/src/services/featuresApi.ts`,
`front-end/src/services/voice.ts`; types in `front-end/src/types/discuss.ts`
and `front-end/src/types/features.ts`). The FastAPI backend implements them
next phase **to this contract**. This document supersedes
`docs/discuss_backend_contract.md`, which now only points here.

Until an endpoint exists, the app shows an explicit **"backend update
pending"** state (HTTP 404/501) or a clearly-labelled on-device fallback.
No fake comments, users, votes, counts, or AI answers are ever shown as real.

**Out of scope (project owner's decision):** image/video verification and
reverse image search are **not** part of this contract and must not be
implemented. Existing text / URL / file (document) verification is unchanged.

## Conventions

- Base URL: same as the rest of the app (Settings → Backend URL).
- JSON bodies, `snake_case` on the wire; the client maps to camelCase and
  validates shape. Malformed payloads are rejected client-side, so field
  names/types below are normative. Unknown extra fields are ignored.
- Timestamps are ISO-8601 UTC (`2026-12-21T10:15:00Z`). Scores that are
  probabilities/credibility are numbers in `[0, 1]`, or `null` when unknown
  — never send an invented number to fill a field.
- Errors use FastAPI's shape `{"detail": "..."}` (422 validation arrays are
  also handled). Send a stable machine-readable code in `detail` where
  noted (e.g. `report_not_found`) plus a human message if the shape allows.
- **404 vs 501:** a not-yet-implemented route currently 404s in FastAPI and
  the client reads 404/501 as "backend update pending". Once a route
  exists, prefer `501` from any placeholder/stub handler so that `404`
  keeps meaning "resource not found". Endpoints below state which 404s are
  real not-found cases.
- No API keys are ever sent from the app. Provider keys (search, fact-check,
  translation, LLM) live only in the backend `.env`.

### Identity (interim — replace before public launch)

The backend has no accounts yet, so Discuss/feature requests carry:

```
X-VeriCheck-Device-Id: dev-<stable anonymous per-device id>
X-VeriCheck-Display-Name: <local profile name, max 60 chars>   (optional)
```

- Treat this as **untrusted**: enough for an FYP demo (own-comment
  detection, like/vote state, follows, rate limiting), not for moderation
  authority. Anyone can forge a device id; design abuse limits accordingly.
- Before any public deployment, replace with real authentication (accounts
  + tokens) and derive `author_id` server-side. The frontend change is then
  only the header value.
- Never return another user's device id, email, or exact coordinates.
- A user resetting app data gets a new device id and loses ownership of
  prior comments/votes/follows. That is accepted for the demo and must be
  stated in the UI copy where relevant.

### Privacy — location

- The client sends **coarse** coordinates only: latitude/longitude rounded
  to 2 decimal places (~1 km) plus an `area_label` (e.g. "Rawalpindi").
  The server must re-round/clamp anything more precise and store only the
  coarse cell (or a geohash of similar precision), never precise GPS.
- Responses contain `distance_km` as a **rounded number** (whole km) and
  `area_label`. The UI renders "~3 km away" / "<1 km away". Exact
  coordinates of other users must never be returned, in any endpoint,
  including heatmap and alerts.
- Radius filtering/aggregation is server-side (haversine on coarse cells
  is fine at 1–50 km radii).
- Location is opt-in. Features that need it must degrade to manual area
  selection; never block verification on location permission.

### Verdict integrity (applies to every community feature)

- Reliable retrieved evidence outweighs ML writing-style predictions, and
  insufficient/conflicting evidence yields **Unverified**, not a forced
  REAL/FAKE verdict. Nothing in this contract changes that.
- Comments, votes, reputation, follows, and heatmap counts are community
  opinion/activity. They must **never** feed back into verdicts, model
  training, evidence scoring, or source credibility without a separate,
  documented research decision. The UI keeps them visually subordinate to
  the evidence-based verdict.

### Common errors

| Status | Meaning | Client behaviour |
|---|---|---|
| 400 | Malformed request beyond schema validation | Error banner with `detail` |
| 403 | Not allowed (e.g. deleting someone else's comment) | Error banner |
| 404 | Route not implemented yet, or resource not found (see endpoint) | "Backend update pending" / not-found state |
| 409 | Conflict (e.g. duplicate follow state change race) | Refresh state, retry once manually |
| 413 | Payload too large | "Too large" guidance |
| 422 | Validation failed | Field-level message from `detail` |
| 429 | Rate limited; **must** send `Retry-After` (seconds) | Wait message; GETs auto-retry only if wait ≤ 2 s |
| 501 | Route stubbed / not implemented | "Backend update pending" state |
| 503 | Provider (chat/translation/PDF) unavailable or unconfigured | Fallback state per endpoint; original content stays visible |

## Already-implemented core endpoints (unchanged, summary only)

These exist in the backend today and are **not** redefined here; the
frontend client is `front-end/src/services/backend.ts` and response mapping
is `front-end/src/services/adapter.ts`.

| Endpoint | Purpose |
|---|---|
| `GET /health`, `GET /models` | Service/model status |
| `POST /predict`, `POST /predict/batch` | ML writing-style prediction only — never the verdict |
| `POST /extract-claims` | Claim extraction |
| `POST /search`, `GET /news/top-headlines` | Evidence search / keyless headlines |
| `POST /verify`, `POST /verify/url`, `POST /verify/file` | Evidence verification (text / URL / document file) |
| `POST /extract`, `POST /extract/url` | Document/URL text extraction |
| `GET /report/{report_id}`, `GET /history`, `DELETE /history/{report_id}` | Stored reports |

Note `GET /report/{report_id}/pdf` below is new and must not shadow
`GET /report/{report_id}`.

## Discuss: multilingual chat, comments, translation (summary)

Full client: `discussApi.ts`. Languages: `auto, en, ur, ur-Latn` (Roman
Urdu), `es, ar, hi, fr, de` (extensible). `auto` = detect from the text.
Internal reasoning/verification stays in English; replies are translated to
the requested language. The assistant must be grounded in the one report
(verdict, claims, evidence, sources), must not invent facts or change the
verdict, and must say so when it cannot answer from the report.

### POST /discuss/{report_id}/chat

Request: `{ "message": "ye khabar sach hai kya?", "language": "ur-Latn",
"history": [{ "role": "user", "content": "…" }] }`
(message ≤ 2000 chars; history = last ≤ 10 turns, oldest first).

Response `200`: `{ "message_id": "msg_123", "answer": "…",
"language": "ur-Latn", "detected_language": "ur-Latn",
"citations": [{ "title": "…", "url": "https://…", "publisher": "…",
"relation": "SUPPORTS" }] }` where `relation ∈ SUPPORTS|CONTRADICTS|NEUTRAL|null`
and citation URLs are http(s) only.

Errors: `404` report not found · `422` empty/too-long message ·
`429` rate limited · `503` chat/translation provider unavailable (client
then offers the labelled on-device report summary).

### POST /discuss/{report_id}/chat/feedback

`{ "message_id": "msg_123", "helpful": true }` → `200 { "recorded": true }`.
Used to evaluate answer quality; never shown publicly per-user.

### GET /discuss/{report_id}/comments

Query: `radius_km` (1|5|10|25|50), `lat`, `lng` (coarse), `sort`
(`newest`|`most_liked`), `limit` (1–100, default 50), optional `cursor`.

Response `200`: `{ "comments": [ … ], "next_cursor": null }`, each comment:

```json
{
  "id": "c_123", "report_id": "…", "parent_id": null,
  "author_name": "Ayesha", "is_own": false,
  "text": "Hamare area mein bhi yehi khabar chal rahi hai…",
  "language": "ur-Latn", "created_at": "2026-12-21T10:15:00Z",
  "distance_km": 3, "area_label": "Rawalpindi",
  "like_count": 12, "liked_by_me": false, "reply_count": 1,
  "cites_source": false, "status": "visible",
  "replies": [ { "…same shape, parent_id = c_123…" } ]
}
```

- Only comments within `radius_km` of the supplied coarse location.
- `status`: `visible | flagged`; `removed` comments are omitted entirely.
- `cites_source`: true when the comment contains a URL whose domain the
  backend could resolve (UI badge "Cites source" — it does **not** mean
  the claim in the comment is verified).

### GET /discuss/{report_id}/nearby-summary

Query: `radius_km`, `lat`, `lng` →
`{ "report_id": "…", "radius_km": 10, "comment_count": 23,
"participant_count": 14, "latest_activity_at": "2026-12-21T10:15:00Z" }`
(`latest_activity_at` may be `null`).

### POST /discuss/{report_id}/comments · POST /discuss/comments/{comment_id}/replies

Body: `{ "text": "…max 1000 chars…", "language": "ur-Latn",
"location": { "lat": 33.6, "lng": 73.04, "area_label": "Rawalpindi" } }`.
Response `201`: the created comment/reply (`is_own: true`). Server
detects/stores the language (client value is a hint). One reply level is
enough for the UI; replies to replies attach to the thread root (backend
may flatten).

### POST /discuss/comments/{comment_id}/like

`{ "liked": true }` → `200 { "like_count": 13, "liked_by_me": true }`.
Idempotent; one like per device per comment.

### POST /discuss/comments/{comment_id}/report

`{ "reason": "spam" }`, `reason ∈ spam|abuse|misinformation|other` →
`200 { "reported": true }`. Auto-flag after N distinct reports (suggest 3)
pending moderator review; never auto-delete on reports alone.

### DELETE /discuss/comments/{comment_id}

Author only (matching device identity now, account later) →
`200 { "deleted": true }` · `403` not own comment · `404` already gone.

### POST /translate

`{ "text": "…max 2000 chars…", "source_language": "auto",
"target_language": "es" }` → `200 { "translated_text": "…",
"source_language": "ur-Latn", "target_language": "es",
"provider": "libretranslate" }`.

- Provider: **self-hosted LibreTranslate** (free/open-source), configured
  only via backend `.env` (e.g. `LIBRETRANSLATE_URL`, optional
  `LIBRETRANSLATE_API_KEY`). No translation keys in the app.
- Roman Urdu (`ur-Latn`) is not a standard LibreTranslate code: backend
  maps it where possible and honestly returns `503` for unsupported pairs;
  the client keeps showing the original text.
- Cache by (text hash, source, target). Preserve names, numbers, dates;
  never translate URLs. `503` when unconfigured/down — client shows original.

## Voice (speech-to-text / read-aloud) — client-only, no backend endpoint

Client: `front-end/src/services/voice.ts`. **No native voice module is
bundled in the current build and no dependency was added**, so the app
honestly reports `not-installed`: `getVoiceAvailability()` returns
`{ speechToText: 'not-installed', textToSpeech: 'not-installed', note }`,
`startListening(language)` / `speak(text, language)` throw
`VoiceUnavailableError`, and `stopSpeaking()` is a safe no-op. The UI
disables mic/speaker affordances with that note; it must never pretend to
listen or speak. Languages: `en → en-US`, `ur → ur-PK`, `es → es-ES`
(Roman Urdu input maps to the Urdu engine; other Discuss languages fall
back to `en-US` and that fallback must be surfaced, not silent).

To enable later, with free/open-source libraries (verify maintenance and
React Native 0.88 / New Architecture compatibility at install time before
committing):

- Speech-to-text: `@react-native-voice/voice`
- Text-to-speech: `react-native-tts`

Native steps summary (React Native CLI — a JS-only update is not enough):

1. `npm install @react-native-voice/voice react-native-tts`, then
   `cd ios && pod install` on a Mac for the iOS build.
2. Android: add `RECORD_AUDIO` permission (and speech-recognition service
   visibility queries if the library requires them) to
   `AndroidManifest.xml`; request the runtime permission before listening.
3. iOS: add `NSMicrophoneUsageDescription` and
   `NSSpeechRecognitionUsageDescription` to `Info.plist` with honest copy;
   request authorisation before listening.
4. Rebuild both apps natively (`npx react-native run-android` /
   `run-ios`); Metro reload alone will not pick up the modules.
5. Only `voice.ts` changes: probe the native modules in
   `getVoiceAvailability()` (device support for `ur-PK` recognition/TTS
   voices varies — report per-language availability honestly and prompt
   for system voice-data download where the OS requires it), delegate
   `startListening`/`speak`/`stopSpeaking`, and keep
   `VoiceUnavailableError` for genuinely unsupported devices.
6. Privacy: on-device engines where the OS offers them; if a platform
   engine sends audio to a vendor service, say so in the permission copy.
   No audio is sent to the VeriCheck backend under this contract.

## Claim timeline

### GET /discuss/{report_id}/timeline

Full server-side timeline for one report: when the claim/evidence/
fact-checks appeared and when the verdict was issued or updated. Identity
headers as above (used only for rate limiting; the timeline is the same
for everyone).

Response `200`:

```json
{
  "events": [
    { "id": "ev_1", "at": "2026-12-20T09:00:00Z", "kind": "evidence",
      "title": "Example story headline", "detail": "Supports the claim",
      "url": "https://example.com/story", "publisher": "Example News" },
    { "id": "ev_2", "at": "2026-12-21T10:00:00Z", "kind": "verdict",
      "title": "Verdict: Likely Real", "detail": "…explanation…",
      "url": null, "publisher": null }
  ]
}
```

- `kind ∈ claim|evidence|factcheck|verdict|update`. `claim` = earliest
  known circulation of the claim (only when the backend actually knows
  it — omit rather than guess); `update` = verdict/report revision.
- Events sorted ascending by `at`; `url` http(s) or `null`.
- Errors: `404` report not found · `429`.
- **Works today without the backend:** `timelineFromAnalysis(analysis)`
  builds events only from dated evidence in the saved report plus the
  verdict date (undated evidence is omitted, no invented claim date) and
  the UI labels it as the local timeline.

## Source profiles

### GET /sources/{domain}

Backend-wide aggregate for one publisher domain (`domain` normalised:
lowercase, no scheme/`www.`/path, e.g. `example.com`).

Response `200`:

```json
{
  "domain": "example.com", "publisher": "Example News",
  "credibility_score": 0.82, "credibility_category": "high",
  "summary": "…",
  "total_reports": 12, "supports_count": 20,
  "contradicts_count": 3, "neutral_count": 5,
  "history": [{ "at": "2026-12-01T00:00:00Z", "score": 0.8 }],
  "recent_reports": [
    { "report_id": "…", "title": "…claim…",
      "verdict_label": "Likely Real", "at": "2026-12-21T10:00:00Z" }
  ]
}
```

- Counts aggregate evidence items from that domain across stored reports
  by relation; `total_reports` counts distinct reports. `credibility_score`
  is the mean evidence credibility in `[0, 1]` or `null` with no data;
  `history` is that mean bucketed over time (suggest weekly buckets,
  ascending). `recent_reports` newest first, ≤ 10.
- Unknown domain: return `200` with zero counts and
  `credibility_score: null` (not 404, so "unknown source" is never
  confused with "endpoint not implemented"). `422` for a malformed domain.
- This is an aggregate of how the source performed **as evidence in
  VeriCheck reports**, not a general publisher rating — `summary` must
  say so. Community votes/comments never affect it.
- **Works today without the backend:** `sourceProfileFromAnalyses(domain,
  analyses)` aggregates only this device's saved reports and returns
  `origin: 'local-history'` with a summary that says exactly that.

## Followed topics & alerts

### GET /topics

Response `200`: `{ "topics": [{ "id": "politics", "label": "Politics",
"kind": "topic", "followers": 120, "followed": true },
{ "id": "local-rawalpindi", "label": "Local: Rawalpindi", "kind": "area",
"followers": 45, "followed": false }] }`
(`kind ∈ topic|area`; `followed` is for the requesting device identity).

**Works today without the backend:** the client ships `DEFAULT_TOPICS`
(Politics, Health, Scams & Fraud, Sports, Weather, Education, Technology,
Local: Rawalpindi, Local: Islamabad) with `followers: null` — unknown,
never invented — and stores follow choices locally
(`mergeFollowState`). Local follows sync via the endpoint below once it
exists; the backend list then wins for labels/counts.

### POST /topics/{topic_id}/follow

`{ "following": true }` → `200 { "id": "politics", "following": true,
"followers": 121 }`. Idempotent (re-following changes nothing, count
included). `404` unknown topic · `422` missing/invalid `following`.

### GET /alerts

Alerts for the requesting device: new verdicts in followed topics/areas,
updates to reports the user follows/discussed, community replies.
Response `200`: `{ "alerts": [{ "id": "al_1", "title": "…", "body": "…",
"at": "2026-12-21T09:00:00Z", "report_id": "…", "read": false,
"kind": "topic" }] }`, newest first, ≤ 50.
`kind ∈ topic|area|report-update|community|system`; `report_id` may be
`null`. Alert text must not overstate: a followed-topic alert says a claim
was checked and its verdict, never that the topic itself is true/false.

Delivery is **in-app polling only** under this contract (no push). Push
(FCM/APNs device-token registration) is a future contract addition and
needs its own privacy review. Cap generation (suggest ≤ 20 alerts/device/
day, collapse duplicates per report) so follows cannot become spam.

### POST /alerts/{alert_id}/read

`{}` → `200 { "read": true }`. Idempotent; only the owning device may
mark its alerts read (`403`/`404` otherwise — do not leak existence).

## Community voting & reputation

> UI rule (normative): voting is **community opinion**, displayed below /
> subordinate to the evidence-based verdict with copy such as "Community
> opinion never changes the evidence verdict — it is context, not proof."
> Percentages use `votePercentages()` (whole numbers summing to 100).

### GET /discuss/{report_id}/vote

Response `200`: `{ "real": 7, "fake": 2, "unsure": 1, "my_vote": "real",
"total": 10 }` (`my_vote ∈ real|fake|unsure|null` for this device).
`404` report not found.

### POST /discuss/{report_id}/vote

`{ "vote": "fake" }` → `200` with the updated totals (same shape as GET).
One vote per device per report; voting again **changes** the vote (counts
move, total unchanged). `422` invalid vote · `404` report not found.
Anti-brigading: rate-limit per device and per report, and never display
who voted how.

### GET /me/reputation

Response `200`: `{ "level": 3, "title": "Trusted Contributor",
"points": 160, "next_level_points": 400, "badges": ["First comment"] }`
(`next_level_points: null` at the top level).

Level thresholds (client `reputationLevel(points)` mirrors these exactly;
backend is authoritative for points/badges):

| Level | Title | Points required |
|---|---|---|
| 1 | Newcomer | 0 |
| 2 | Contributor | 50 |
| 3 | Trusted Contributor | 150 |
| 4 | Community Helper | 400 |
| 5 | Fact-check Champion | 1000 |

Suggested point awards (backend-tunable, must be documented if changed):
comment +5, comment that cites a resolvable source +5 extra, reply +3,
receiving a like +1, chat feedback +1. **No points for voting** (it would
incentivise voting over evidence), daily cap per device (suggest 50),
points revoked when content is removed for abuse. Badges are
achievement labels only; reputation grants **no** moderation power and no
influence on verdicts under this contract.

## Misinformation heatmap

### GET /heatmap?radius_km={1..100}&lat={coarse}&lng={coarse}

Aggregated claim activity by coarse area around the supplied location
(suggest a rolling 30-day window; if a different window is used, include
`window_days` in the response so the UI can state it).

Response `200`:

```json
{
  "zones": [
    { "id": "rawalpindi", "area_label": "Rawalpindi", "distance_km": 2,
      "claim_count": 18, "likely_false_count": 9, "unverified_count": 5,
      "intensity": 1.0 },
    { "id": "islamabad", "area_label": "Islamabad", "distance_km": 14,
      "claim_count": 7, "likely_false_count": 2, "unverified_count": 3,
      "intensity": 0.39 }
  ]
}
```

- Counts are claims checked from/within each coarse area cell, split by
  verdict; `intensity ∈ [0, 1]` is `claim_count` relative to the busiest
  zone (client recomputes via `zoneIntensity` if omitted). Colour comes
  from `heatColorIntensity` and must always be paired with text counts —
  colour alone is never the only signal.
- **Privacy (normative):** area labels + counts only — no device ids, no
  exact coordinates, no per-user data. Suppress or merge zones with very
  few claims (suggest k-anonymity floor of 5) so a zone cannot identify
  one person's activity. A claim only contributes a location if the user
  opted in to sharing coarse location for that check.
- Wording: this shows where claims are being **checked**, which is not
  proof an area spreads misinformation; UI copy must say so.
- Errors: `422` missing/invalid radius or coordinates · `429`.
- No local fallback: without the backend the screen shows the pending
  state. The client never invents zones from local history (one device's
  history is not a heatmap).

## PDF export

### GET /report/{report_id}/pdf

Backend-generated PDF of the stored report (verdict, claim, explanation,
evidence with URLs, model writing-style caveat, generated-at timestamp).

Response `200`: `{ "url": "https://…/report.pdf",
"expires_at": "2026-12-22T10:00:00Z" }` (`expires_at` may be `null` for a
non-expiring URL). The client only opens/shares the URL. Prefer a signed,
expiring URL; generation should be cached/idempotent per report version.
Errors: `404` report not found · `429` · `503` PDF renderer unavailable.

**Works today without the backend:** `buildTextReport(analysis)` produces
a plain-text export on-device from the saved report (share-sheet ready).
The client must never render a fake "PDF" locally and present it as the
backend report.

## Moderation, rate limits, abuse (all endpoints)

Suggested per-device-id limits (tune, but keep `429` + `Retry-After`):

| Endpoint group | Limit |
|---|---|
| Chat | 20/min |
| Comments/replies | 10/min |
| Likes, votes, follows, alert-read | 60/min |
| Translate | 60/min |
| Timeline, source profile, topics, alerts, reputation, heatmap | 60/min |
| PDF generation | 10/min (cached downloads excluded) |
| Verify (existing) | Existing backend limits unchanged |

- Server must re-validate every client-enforced limit (comment ≤ 1000
  chars, chat/translate ≤ 2000 chars, radius/limit ranges, enum values).
- Basic profanity/spam filtering on comments + the report queue above;
  moderator role is a later addition. Removed content revokes reputation
  points it earned.
- Because device identity is forgeable, treat all community counts as
  demo-grade: no endpoint may grant authority, visibility boosts, or
  verdict influence based on votes/reputation/followers.
- Retention: define and document how long comments, votes, alerts, coarse
  locations, and translation cache entries are kept, and delete a device's
  community data on request once accounts exist. Coarse location cells
  should be the first thing aged out.

## Storage sketch (next phase)

SQLite is enough for the FYP demo; Postgres for deployment. Discuss tables
from the previous contract, plus feature additions:

- `discuss_comments(id, report_id, parent_id, author_device_id,
  author_name, text, language, coarse_lat, coarse_lng, area_label,
  status, created_at)`
- `discuss_likes(comment_id, device_id, created_at)` — unique pair
- `discuss_reports(comment_id, device_id, reason, created_at)`
- `discuss_chat_feedback(report_id, message_id, device_id, helpful, created_at)`
- `translation_cache(text_hash, source_language, target_language, translated_text)`
- `topics(id, label, kind)` — seeded with the client's `DEFAULT_TOPICS` ids
- `topic_follows(topic_id, device_id, created_at)` — unique pair
- `alerts(id, device_id, kind, title, body, report_id, read_at, created_at)`
- `community_votes(report_id, device_id, vote, created_at, updated_at)` —
  unique `(report_id, device_id)`; vote changes update in place
- `reputation_ledger(id, device_id, points, reason, ref_id, created_at)` —
  points are the ledger sum, so revocation is a compensating entry;
  `badges(device_id, badge, awarded_at)`
- `claim_locations(report_id, coarse_lat, coarse_lng, area_label,
  created_at)` — only with explicit user opt-in; heatmap aggregates from
  this joined to report verdicts, with small-cell suppression
- `claim_events(id, report_id, kind, at, title, detail, url, publisher)` —
  timeline rows that cannot be derived from the report itself
  (first-seen claim, verdict updates); evidence/verdict events may be
  derived at read time instead
- Source profiles: derived/materialised from stored report evidence
  (domain, relation, credibility, report id, timestamp) — no separate
  source-of-truth table, and never from community activity
- `report_pdfs(report_id, report_version, url, expires_at, created_at)` —
  generation cache; regenerate when the report version changes

## Frontend behaviour until each endpoint exists

| Feature | Situation | UI |
|---|---|---|
| Voice | Native module not installed (today) | Mic/speaker disabled with the honest note from `getVoiceAvailability()` |
| Chat | 404/501 | Labelled on-device report summary + "backend update pending" banner |
| Comments | 404/501 | "Backend update pending" empty state + opt-in DEMO layout preview |
| Translation | 404/503 | Original comment text stays visible |
| Timeline | 404/501 or offline | Local timeline from the saved report, labelled local |
| Source profile | 404/501 or offline | Local-history profile (`origin: 'local-history'`), labelled as this-device only |
| Topics | 404/501 or offline | `DEFAULT_TOPICS` with local follow state; follower counts shown as unknown |
| Alerts | 404/501 | "Backend update pending" empty state; no invented alerts |
| Voting / reputation | 404/501 | Pending message; no invented counts, points, or badges |
| Heatmap | 404/501 | Pending state; no invented zones |
| PDF export | 404/501/503 | Offer the on-device text export (`buildTextReport`) instead |
| Any feature | Backend unreachable / 429 / 5xx | Error banner with retry; local fallbacks above still available |
