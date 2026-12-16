# Allora

Learn conversational Italian by talking to people, not flashcards.

The name, short name, premium plan name and support email live in `src/config/brand.ts`;
`index.html` gets the name at build time and `public/manifest.webmanifest` carries it by hand. The
GitHub repository, Cloud Run service and Artifact Registry repository are named `allora`. The GCP
project, the runtime service account and the `parliamo.*` browser storage keys keep the old
name on purpose: they cannot be renamed, or renaming them would sign learners out.

Allora is a mobile-first app where you practise Italian with an AI tutor. For now there is one: **Emmanuele the Roman**, a retired legionary who chats about daily life in Rome. You can write to him or switch to a hands-free voice call: speak into your microphone, and he answers out loud in natural Italian, with captions, translations and short grammar notes to help you learn from every reply.

## Platforms and launch plan

Allora is **mobile first**: phones are the primary target, and every screen, interaction and voice flow is designed for a small touch screen before it is adapted to larger ones.

1. **Android first.** The first store launch is on Google Play. Native Android work (Play Integrity App Check, Google Play Billing via RevenueCat, Play Store compliance) takes priority.
2. **iOS later.** The App Store release follows once Android is live. Keep the code portable (no Android-only assumptions in shared UI or business logic) so iOS can be added without rework.

The web build stays available for development, testing and web billing, but it is not the primary product surface.

## Meet your tutor

| Tutor | City | Who he is | Level | Talks about |
|---|---|---|---|---|
| **Emmanuele il Romano** | Roma | Retired legionary | A2-B1 | Daily life in Rome, work and routines, food and markets, Roman history |

Emmanuele has a hand-written persona prompt, a native saying, a sample greeting, his own Gemini voice (Charon) and two portrait expressions (resting and speaking).

### Premium tutors and adding a tutor

Premium can unlock extra tutors while Emmanuele stays free for everyone (`PREMIUM_PERSONA_IDS` in `src/product/data/personaPrompts.ts` starts empty until owner-supplied tutors are added):

- **How the lock works:** `src/product/data/personaPrompts.ts` exports `PREMIUM_PERSONA_IDS` and `isPremiumPersona(id)` (used to derive `Persona.isPremium`). On the server, `src/product/server/personaAccess.ts` enforces access on `POST /api/session` (create and update) and ahead of `requireQuota` on `POST /api/chat` with HTTP 403 `{ code: 'PREMIUM_REQUIRED' }`, and `src/product/server/liveBridge.ts` rejects `/api/live` upgrades with HTTP 403 `PREMIUM_REQUIRED`. `/api/tts` stays unrestricted so anyone can preview tutor voice samples.
- **Client behaviour:** Locked tutors appear in `OnboardingPage` with a **Premium** lock tag (or **Coming soon** with `aria-disabled` when billing is unavailable) and an **About `<name>`** preview button opening `PersonaProfileModal`. Tapping a locked tutor sends guests through sign-in first, opens `PlansScreen`, and selects the chosen tutor after purchase. `PlansScreen` adds **All tutors** (names and small portraits) once at least one premium tutor exists. If Premium expires while using a premium tutor, the conversation is kept and `PremiumEndedNotice` offers **See plans** or **Continue with Emmanuele**.
- **Adding a premium tutor (files & owner content):**
  - **Owner content needed per tutor:** `id`, name, full name, age, city, region, role; bio, 4 topics, `dailyContext`, `dialectSpecialty`, `cefrLevel`/`levelLabel`, native saying + translation; Italian persona prompt; Gemini prebuilt voice name + `voiceGender` (`male`/`female`) and sample audio text + translation; starter messages and quick replies per CEFR level; two original `.webp` portraits (resting and speaking, matching `src/assets/emmanuele/`).
  - **Files to update:** place portraits in `src/assets/<id>/`; add the prompt to `PERSONA_PROMPTS`, voice to `PERSONA_VOICES`, and ID to `PREMIUM_PERSONA_IDS` in `src/product/data/personaPrompts.ts`; define the `Persona` (with `isPremium: isPremiumPersona('<id>')`), append it to `TUTORS`, and update `createInitialMessages` in `src/product/data/personas.ts`. Then test text chat and a Live voice call at A1 and C1.

## Design

The layout adapts across screen sizes: phones get a bottom tab bar (Home, Chat, Notebook, Profile) that hides while typing; `md` and wider screens use the 72px icon rail on the left with the same four destinations; `lg` screens keep the utility panel beside the chat (tutor profile, notebook, talking share). Colours are Tailwind theme tokens in `src/index.css`:

| Token | Hex | Used for |
|---|---|---|
| `ink` | `#1B1725` | Text and headings |
| `cobalt` | `#256EFF` | Brand, primary actions, tutor bubbles (`cobalt-tint`) |
| `mint` | `#3DDC97` | Your bubbles (`mint-tint`), grammar card, mic, progress |
| `coral` | `#FF495C` | Your badge, saved phrases and quick replies (`coral-tint`) |
| `canvas` | `#FCFCFC` | Page background |

Text and headings use Raleway (self-hosted via Fontsource); data such as times and counts uses JetBrains Mono.

## Features

- **Home.** Daily practice goal ring, current streak, 7-day completion dots, and a quick card to continue your last conversation or start a call.
- **Chat with Emmanuele.** Every reply comes in Italian with an English translation and 1 to 3 notes on vocabulary, verbs, idioms, grammar or culture. Listen to any line, hide its translation, or save it to your notebook.
- **Multiple conversations.** Switch between conversations from the Chats list, start a new one with a tutor and a conversation topic from `src/product/data/topics.ts` (or open chat), or delete conversations with confirmation.
- **Hands-free voice calls.** Calls stream through Gemini Live, so the tutor answers in under a second and you can interrupt him mid-sentence. Ask him to go slower, repeat himself, or suggest something to say. If Live is unavailable, the call carries on turn by turn (speech recognition, then chat, then text-to-speech).
- **Captions.** Follow each line of the call in Italian with an English translation.
- **Natural voices.** Replies are spoken with Gemini text-to-speech. If it is unavailable, the app falls back to the browser's built-in Italian voice.
- **Shared notebook.** Phrases saved from any conversation are kept in a single notebook shared across all conversations and available in its own tab.
- **Habit tracking.** Tracks daily practice toward a chosen goal (5, 10, or 20 turns). A practice unit is one learner turn counted on the server during text chat or Live calls. Streaks are evaluated in the learner's local time zone: missing today does not break an active streak ending yesterday. Hitting the daily goal triggers a celebratory toast and light haptic feedback.
- **Daily reminder.** Stores a daily reminder time preference. Delivery is isolated behind `src/platform/client/reminders.ts`; web reports unsupported until the Android shell adds Capacitor Local Notifications.
- **Profile tab.** Manage learning settings, daily practice goal, reminder time, subscription plan and daily usage allowance, help and feedback, legal pages, sign out, and account deletion.
- **Adjustable tutoring.** Settings now live in Profile and let you choose correction style (Casual, Friendly Tutor, or Strict Professor), subtitles, auto-play replies aloud, and speaking speed.

### Navigation and back button

Navigation state runs through a platform back-stack seam (`src/platform/navigation/backStack.ts`, `src/platform/hooks/useBackNavigation.ts`, `useAppNavigation.ts`). Top-level tabs do not build history among themselves. Back closes the top open overlay first; a conversation opened from the list returns to the list on Back; pressing Back from any tab returns to Home; and Back on Home exits the app. The Android shell will add a Capacitor `backButton` listener to the same seam for the hardware back button (not wired yet).

## How it works

```
Browser (React)                         Server (Express)                Gemini
---------------                         ----------------                ------
Web Speech API  ── your speech ──▶  POST /api/chat  ──────────▶  gemini-3.8-flash
                                     (persona prompt + history,      returns JSON:
                                      correction strictness)         text, translation,
                                                                     grammarNotes
Audio player   ◀── WAV audio ────  POST /api/tts   ──────────▶  gemini-3.8-flash-lite-tts

Voice call     ◀── PCM audio ───▶  WS /api/live    ◀─────────▶  gemini-3.8-live
 (mic + speaker)    + transcripts    (server-owned prompt,         streaming audio in/out
                                      voice and level)
Captions       ◀── English ──────  POST /api/translate ──────▶  gemini-3.8-flash
```

The Gemini API key stays on the server. The browser only talks to the server's `/api/*` routes, including the `/api/live` WebSocket, which bridges each call to a Gemini Live session. On Vertex AI the Live model is served only from the `us` and `eu` multi-regions (not `global`), so set `GCP_REGION` to one of those; the deployed service uses `eu` (`GEMINI_LIVE_MODEL` overrides the model).

## Tech stack

React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · Motion · Lucide · Express · Google Gen AI SDK (`@google/genai`) · Web Speech API

## Running locally

**Prerequisites:** Node.js 20.19+ or 22.12+ and a [Gemini API key](https://aistudio.google.com/apikey).

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file with your key:
   ```bash
   cp .env.example .env
   # then set GEMINI_API_KEY in .env
   ```

3. Start the dev server (Express + Vite with hot reload):
   ```bash
   npm run dev
   ```
   Open http://localhost:3000 and allow microphone access when you start a call.

### Other scripts

| Command | What it does |
|---|---|
| `npm run build` | Builds the frontend into `dist/` |
| `npm start` | Serves the production build with Express |
| `npm run lint` | Type-checks the project with `tsc --noEmit`, failing on unused code |
| `npm test` | Runs the Vitest suite in `tests/` (offline; no GCP credentials needed) |

Speech recognition relies on the browser's Web Speech API, so voice calls work best in Chrome or Edge.

The billed API routes (`/api/chat`, `/api/translate`, `/api/tts`, `/api/stt`, `/api/session`, `/api/me`, `/api/habits`) are rate-limited per IP (`RATE_LIMIT_PER_MINUTE`, default 60) and per user (60 a minute). Each user can hold one open Live call and each IP two. When deploying behind a proxy such as Cloud Run, set `TRUST_PROXY_HOPS=1` so the limit applies to each client rather than to the proxy.

## Accounts, sessions and privacy

**Authentication.** Billed routes and the Live socket need a Firebase Auth or Google Identity ID token. HTTP requests send it as `Authorization: Bearer <token>`; Live calls send it as the WebSocket subprotocol `auth, <token>`, never in the URL. Tokens are checked against Google's certificates, and their audience must be `GCP_PROJECT` (Firebase) or `GOOGLE_CLIENT_ID` (Google Identity). Auth is enforced when `NODE_ENV=production` or `ENFORCE_AUTH=true`, and the server refuses to start without one of those audiences. Locally, requests without a token run as a dev user (`x-dev-user-id` header or `devUserId` query) and `dev-token:<id>` tokens are accepted. Dev-auth users skip the Firebase identity check, so onboarding works locally even with `GCP_PROJECT` set.

On load the client signs the learner in anonymously with Firebase (`src/platform/client/firebaseAuth.ts`), using the public web config from `GET /api/auth-config`, and the same anonymous account is reused on that device. That needs `FIREBASE_API_KEY` and `FIREBASE_APP_ID` set on the server and Anonymous sign-in enabled in the Firebase project `GCP_PROJECT`; without them, the client sends no token, which only works when auth is not enforced. Anyone can create anonymous accounts, so the per-IP limits remain the backstop against abuse.

**App Check.** Billed API routes and the `/api/live` WebSocket upgrade can require a Firebase App Check token (`X-Firebase-AppCheck` header on HTTP, or `appcheck, <token>` after `auth, <token>` in `Sec-WebSocket-Protocol`), verified via `firebase-admin/app-check`. `APP_CHECK_MODE` defaults to `off`; `monitor` verifies and records `appCheck: { ok, failed, missing }` counters in `/api/metrics` without blocking; `enforce` rejects invalid or missing tokens with HTTP 401 (`APP_CHECK_REQUIRED`) and prompts the learner to reload or update the app. Public routes (`/api/health`, `/api/auth-config`, `/api/webhooks/revenuecat`, static files) are uncovered. On web, the client lazily initializes reCAPTCHA Enterprise when `FIREBASE_APPCHECK_SITE_KEY` is served via `/api/auth-config`; native Android Play Integrity connects through `setNativeAppCheckProvider` in `src/platform/client/appCheck.ts`.

**Sign-in, merging and account deletion.** Learners can upgrade from guest to an authenticated account using Google popup sign-in or an email magic link (`sendSignInLinkToEmail`). Upon signing in, `POST /api/account/merge` moves the guest's sessions, per-user notebook phrases, habit tracking history and daily usage over to the account (unless the account already has active sessions, in which case guest sessions are discarded), deletes the guest `users` record, and deletes the anonymous Firebase user. `DELETE /api/account` deletes the learner's sessions, per-user notebook record, habit history, usage, and account documents, and permanently deletes their Firebase Auth user via `firebase-admin` (notifying the user if an active store subscription exists).

**Accounts and tiers.** Authenticated users are assigned a tier (`guest`, `free`, `premium`). `GET /api/me` returns the learner's account details, current tier, plan limits, subscription metadata, today's usage, and quota reset time (`resetsAt`). Guest records in Firestore carry a 30-day inactivity TTL on `expiresAtTs`. Accounts, sessions and habits live in the store selected by `SESSION_STORE` (`memory` or `firestore`).

**Daily usage limits.** Daily quotas are tracked per user in Firestore (`usage` collection) or memory: chat messages, helper requests (TTS, STT, translation), and voice seconds. `QUOTAS_MODE` controls enforcement: `off` disables tracking, `monitor` (default in production) meters usage and logs over-limit events, and `enforce` rejects requests with HTTP 429 (`QUOTA_EXCEEDED`) or cuts off live voice calls when daily limits are reached. Usage documents expire after 2 days via Firestore TTL on `expiresAtTs`.

**Plans and limits.** The app provides three subscription tiers:
- **Guest**: For unauthenticated learners exploring the app. Includes 5 chat messages, 2 minutes of voice calls, and 5 helper requests (TTS, STT, translation) per day.
- **Free**: For registered accounts with email/magic link or Google sign-in. Includes 15 chat messages, 5 minutes of voice calls, and 100 helper requests per day.
- **Premium**: For subscribers. Includes unlimited chat messages (fair use cap of 300), 30 minutes of voice calls, and unlimited helper requests per day.

When daily quotas are reached:
- In chat, a status card explains the limit, preserves unsent draft text in the composer, and prompts guests to sign in or free users to view plans (when billing is available).
- In voice calls, calls gracefully cut off with an explanatory modal when time expires, or prevent connecting if zero time remains today.
- In helper tools (Listen and Translate), transient inline alerts ("Daily limit reached") are shown for 4 seconds.
- The drawer utility panel displays a real-time daily usage meter showing progress towards message and call limits and the local reset time.
- The plans screen (`PlansScreen`) compares allowances between free and premium tiers, with monthly and annual options.

**Billing backend and subscription synchronization.** RevenueCat acts as the source of truth for premium subscriptions across web and mobile stores:
- `POST /api/billing/sync`: Authenticated endpoint that queries RevenueCat REST API v1 for the current learner's entitlements and synchronizes `users/<uid>.subscription`. Invoked by the client post-purchase or on app launch when subscriptions near expiration.
- `GET /api/billing/manage`: Authenticated endpoint that queries RevenueCat REST API v2 (`REVENUECAT_V2_SECRET_KEY` + `REVENUECAT_PROJECT_ID`) for a single-use authenticated Web Billing management URL (`Cache-Control: no-store`), so learners land directly on their subscription page without email verification. Returns 503 `BILLING_UNAVAILABLE` when either v2 variable is unset, 404 `NO_WEB_SUBSCRIPTION` when the learner has no active Web Billing subscription, and falls back to the SDK's `managementURL` on the client.
- `POST /api/webhooks/revenuecat`: Webhook listener secured with constant-time token comparison (`REVENUECAT_WEBHOOK_AUTH`). Processes subscriber events (initial purchase, renewal, expiration, user transfer) by pulling latest status directly from RevenueCat.
- Subscription state includes a 1-hour grace window (`SUBSCRIPTION_SKEW_MS`) past `expiresAt` to avoid disruptions during delayed renewal webhooks.
- Account deletion (`DELETE /api/account`) cleans up subscriber data in RevenueCat via `deleteSubscriber`.
- When `REVENUECAT_SECRET_KEY` (or the v2 variables) are omitted, the server starts normally and the corresponding billing endpoints return 503 `BILLING_UNAVAILABLE`.

**Learner sessions and shared notebook.** A session holds the learner's level, selected conversation topic (`topic`), and the last 50 conversation turns. Saved phrases are kept in a per-user notebook record shared across all conversations (`learnerNotebooks` collection in Firestore, or memory). The server assigns session IDs, the client remembers the active session on the device, and both chat and Live turns are checkpointed to it. `GET /api/session/list` returns summaries for the learner's active sessions (newest first, up to 50), `GET /api/session` returns the latest session, `GET /api/session/:sessionId` fetches a specific session, `POST /api/session` creates or updates a session (accepting `topic`, `personaId`, `learnerLevel`, `learnerName`, `grammarStrictness`, and `savedPhrases`), `DELETE /api/session/:id` deletes one session, and `DELETE /api/session` deletes all of a user's sessions and notebook data. Sessions expire after 30 days without activity.

`SESSION_STORE` picks where sessions and notebooks live. `memory` (the default, for local development) loses them on restart. `firestore` keeps one document per session in the `learnerSessions` collection and one document per user in `learnerNotebooks`, shared by all instances; a TTL policy on `expiresAtTs` deletes expired sessions. Production uses Firestore. Per-user rate limits stay in each instance's memory.

**Habit store and daily turn tracking.** The habit store tracks daily learner practice turns, streaks, time zone, and reminder settings. `GET /api/habits` returns the learner's current streak, longest streak, today's turn count against the daily goal (5, 10, or 20), completion summary for the current week and last 7 days, time zone, and reminder preference. `PUT /api/habits/settings` updates the daily goal, IANA time zone, or reminder time (`{ enabled, time }`). The habit store keeps ~60 days of daily turn counts, trimming older days. Like sessions, habits live in the store selected by `SESSION_STORE` (`memory` for dev or Firestore collection `learnerHabits` for production). Habit tracking and notebook records are both covered by guest→account merge (`POST /api/account/merge`) and account deletion (`DELETE /api/account`).

**Live call resilience.** The client pings every 5 s and reconnects with backoff after 10 s without a reply; the server pings every 10 s and ends calls that stop answering, so a dead socket never holds the call slot. A reconnect for the same session replaces the old call and resumes the Gemini session with its stored resumption handle. If the handle is rejected, a fresh Gemini session starts with a recap of the recent turns; only if that also fails does the call continue turn by turn.

**Privacy.** Learner audio and text go only to Vertex AI by default (`vertex_only`). Failover to Google AI Studio, whose terms allow prompts to be logged and reviewed, happens only with `ALLOW_AI_STUDIO_FALLBACK=true`, and is logged as an audit warning. Raw audio and transcripts are never logged.

**Metrics.** `GET /api/metrics` reports runtime configuration (models, billing, GCP region and client availability), privacy mode, p50/p90/p95 time to first audio and barge-in stop latency (measured on the device from speech detection), reconnect outcomes, Live lessons with audio minutes, and estimated chat and Live costs. When auth is enforced, only user IDs in `METRICS_ADMIN_USER_IDS` can read it. `/api/health` stays public and returns only `{ "status": "ok" }`.

## Deployment

Every push to `main` runs the CI checks (type check, tests, build) and, if they pass, deploys to Cloud Run through `.github/workflows/deploy.yml`. The workflow builds the `Dockerfile` image, pushes it to Artifact Registry tagged with the commit SHA, deploys it, and checks `/api/health`. GitHub authenticates to Google Cloud through Workload Identity Federation, so no service-account keys are stored.

The service runs as its own service account and calls Vertex AI with its built-in credentials, so it needs no `GEMINI_API_KEY`. Its environment variables are set in the workflow's `env_vars` block.

One-time setup (needs `gcloud` and `gh` logged in with owner rights on the project and repo):

```bash
scripts/setup-gcp-deploy.sh <gcp-project-id> [region] [service-name]
```

The script enables the APIs, creates the Artifact Registry repo, the deployer and runtime service accounts and the identity pool, and writes the GitHub repo variables the workflow reads. You can also trigger a deploy by hand from the Actions tab (**Deploy to Cloud Run → Run workflow**).

### Firebase Console setup (owner, before deploying)

1. **Sign-in providers:** In Firebase Console → Authentication → Sign-in method, enable **Google** and **Email/Password** with **Email link (passwordless sign-in)**.
2. **Authorised domains:** In Firebase Console → Authentication → Settings → Authorised domains, add the app's Cloud Run or custom domain.
3. **Customize action URL:** In Firebase Console → Authentication → Templates → edit template → "Customize action URL": `<APP_URL>/auth/action`.
4. **IAM permissions:** Ensure `roles/firebaseauth.admin` is granted to the runtime service account (`parliamo-italiano-runtime@<project>.iam.gserviceaccount.com`).
5. **App Check (when ready to roll out):** Create a score-based reCAPTCHA Enterprise website key in Google Cloud, register the web app in Firebase Console → App Check → Apps, store the key in GitHub repository variable `FIREBASE_APPCHECK_SITE_KEY`, then roll out `APP_CHECK_MODE` in `.github/workflows/deploy.yml` from `off` → `monitor` (watch `/api/metrics` `appCheck` counters) → `enforce`.

### RevenueCat setup (owner, before deploying billing)

| Variable | Source | Purpose |
|---|---|---|
| `REVENUECAT_SECRET_KEY` | Secret Manager (`revenuecat-secret-key`) | RevenueCat REST API v1 secret key for `/api/billing/sync`, webhooks, and account deletion |
| `REVENUECAT_V2_SECRET_KEY` | Secret Manager (`revenuecat-v2-secret-key`) | RevenueCat REST API v2 secret key for direct authenticated Web Billing management links (`GET /api/billing/manage`) |
| `REVENUECAT_PROJECT_ID` | GitHub variable (`REVENUECAT_PROJECT_ID`) | RevenueCat project ID used by the REST API v2 client |
| `REVENUECAT_WEBHOOK_AUTH` | Secret Manager (`revenuecat-webhook-auth`) | Bearer token verified on `POST /api/webhooks/revenuecat` |
| `REVENUECAT_WEB_PUBLIC_KEY` | GitHub variable (`REVENUECAT_WEB_PUBLIC_KEY`) | RevenueCat Web Billing public API key exposed via `/api/auth-config` |

1. **RevenueCat project:** Create the project, entitlement `premium`, and offering `default` with packages `$rc_monthly` and `$rc_annual`. Copy the project ID and store it in the GitHub repository variable `REVENUECAT_PROJECT_ID`.
2. **Secret Manager secrets:** Create a REST API v1 secret key and a REST API v2 secret key (with permissions `customer_information:subscriptions:read_write` and read customers), plus a random webhook secret, and store them in Secret Manager:
   ```bash
   printf '%s' '<REVENUECAT_SECRET_KEY>' | gcloud secrets create revenuecat-secret-key --data-file=- --project=<project>
   printf '%s' '<REVENUECAT_V2_SECRET_KEY>' | gcloud secrets create revenuecat-v2-secret-key --data-file=- --project=<project>
   openssl rand -hex 32 | tr -d '\n' | gcloud secrets create revenuecat-webhook-auth --data-file=- --project=<project>
   gcloud secrets add-iam-policy-binding revenuecat-secret-key --member=serviceAccount:<runtime-sa> --role=roles/secretmanager.secretAccessor --project=<project>
   gcloud secrets add-iam-policy-binding revenuecat-v2-secret-key --member=serviceAccount:<runtime-sa> --role=roles/secretmanager.secretAccessor --project=<project>
   gcloud secrets add-iam-policy-binding revenuecat-webhook-auth --member=serviceAccount:<runtime-sa> --role=roles/secretmanager.secretAccessor --project=<project>
   ```
3. **Webhook configuration:** In RevenueCat → Integrations → Webhooks, set endpoint URL to `<APP_URL>/api/webhooks/revenuecat` with `Authorization: Bearer <the-webhook-secret>`. Check that "Send test event" returns 200.
4. **Web Billing public key:** In RevenueCat → Project Settings → Apps → Web Billing app, copy the Public API key (sandbox or production) and store it in the GitHub repository variable `REVENUECAT_WEB_PUBLIC_KEY`. The server exposes it safely to the browser client via `GET /api/auth-config`.
5. **Stripe & Web Billing products:**
   - In RevenueCat → Project Settings → Apps, create a Web Billing app and connect a verified Stripe account.
   - Create products `allora_pro_monthly` (£3.99/mo) and `allora_pro_annual` (£29.99/yr with a 7-day free trial), each with a 3-day grace period.
   - Attach both to entitlement `premium`, and to offering `default` as `$rc_monthly` and `$rc_annual`.
6. **Sandbox testing:**
   - Set `REVENUECAT_WEB_PUBLIC_KEY` to the sandbox Web Billing public key in the environment or GitHub repository variables.
   - Use Stripe test card `4242 4242 4242 4242` (any valid future date, 3-digit CVC) in checkout to test successful subscriptions and trial activation.
   - Use card `4000 0000 0000 0002` to verify payment decline error handling.

## Store compliance, legal pages and content reports

### Legal pages and consent

Static, self-contained HTML pages live in `public/privacy.html`, `public/terms.html`, and `public/delete-account.html` (viewable without sign-in). In production, `server.ts` serves them at `/privacy`, `/terms`, and `/delete-account` before the SPA wildcard; in dev, `legalUrl()` links to the `.html` files directly.

- Footer links (**Privacy** and **Terms**, opening in a new tab) appear on `OnboardingPage`, `SignInScreen`, `PlansScreen`, and `AccountMenu`.
- Learners must tick the 18+ and Terms/Privacy confirmation checkbox on onboarding (and restored users whose `me.consent?.termsVersion !== TERMS_VERSION` see a blocking `ConsentDialog`). Consent is persisted on `users/<uid>.consent` via `POST /api/account/consent` (and copied from guest to account on merge when the account has none).
- Replace the draft legal text and every `[to confirm: …]` placeholder, then remove the `DRAFT – not yet reviewed` banners before launch.

### Content reporting and model safety

- Every AI tutor reply in text chat (`ChatInterface`) and live voice-call captions (`VoiceCallModal`) has a **Report** action opening `ReportDialog` (reporting during a call does not end the call).
- `POST /api/report` validates the payload, stores `{ id, userId, sessionId, source, text, reason, comment, createdAt }` in the `reports` Firestore collection (or in-memory store in dev), and logs `[Report] New content report` with `{ reason, source }` only (never message text or user ID).
- Guest reports are transferred to the signed-in account on merge (`POST /api/account/merge`), and all user reports are deleted on account deletion (`DELETE /api/account`).
- Both `/api/chat` and `/api/live` pass explicit `safetySettings` (`BLOCK_MEDIUM_AND_ABOVE` for harassment, hate speech, sexually explicit, and dangerous content) and append safety instructions to the tutor system prompt. Blocked chat replies return HTTP 200 with a fixed Italian decline line (`BLOCKED_REPLY_TEXT`); real upstream failures still return 5xx.

### Reviewing reports (owner setup)

1. **Email alert:** In Cloud Logging, create a log-based alert matching `"[Report] New content report"` routed to your support email.
2. **Review in Firestore:** Open Google Cloud Console → **Firestore → Data → `reports`** to inspect submitted reports.
3. **Manual cleanup:** No TTL is configured on `reports`; delete each report document by hand once handled.

### Google Play Console forms

| Form | Answer |
|---|---|
| Privacy policy URL | `<APP_URL>/privacy` |
| Account deletion URL | `<APP_URL>/delete-account` |
| Data safety: collected | Name; email address; user IDs; messages (in-app messages / other user-generated content); voice or sound recordings (processed, not stored); purchase history; app interactions. Encrypted in transit: yes. Deletion can be requested: yes. Shared with third parties: no (service providers are processors). |
| Target audience | 18 and over |
| Content rating (IARC) | Answer honestly; note the app has AI-generated text and voice chat with an AI (not between users) |
| Ads | No |
| App access | "All features are available without credentials as a guest. To test Premium, sign in with any Google account and use a Play test card." Provide a demo account if the reviewer asks. |
| AI-generated content | Yes; in-app reporting is available on every tutor reply |

## Project structure

`src/` is split into three layers so the parts any paid AI app needs can be reused without the Italian tutor:

- **`src/platform/`**: what you would reuse for another app: auth, accounts and consent, RevenueCat billing, tiers and daily quotas, rate limiting, App Check, content reports, metrics, the Gemini client helper, and the sign-in, account and legal UI.
- **`src/product/`**: the Italian tutor: chat, speech, session and habit routes, the Live voice bridge, personas and prompts, learner sessions and habits, and the tutor UI.
- **`src/config/`**: per-app values both layers read: `brand.ts` (name, plan name, support email, tagline) and `legal.ts` (terms version).

Platform code may import only `src/platform` and `src/config`, never `src/product`; `tests/architecture.test.ts` fails if it does. Where platform code needs app data it takes it as a dependency instead: `createAccountRouter({ sessions, habits })` receives the session and habit stores, `scheduleMaintenance` accepts any store with `purgeExpiredSessions`, and `setSignOutCleanup` lets the app clear its own browser data on sign-out (wired in `src/main.tsx`). `server.ts` and `src/App.tsx` are where the two layers are wired together.

To start another app from this one, copy the repository, replace `src/product/` and `src/config/`, and rewire `server.ts` and `src/App.tsx`.

```
├── server.ts                      # Wiring: security headers, rate limits, auth stack, routers, /api/me, /api/metrics, static serving, Live bridge
├── public/                        # Web manifest, icons, and static legal pages (privacy.html, terms.html, delete-account.html)
├── src/
│   ├── App.tsx                    # Composes screens and dashboard layout from the hooks below
│   ├── main.tsx                   # Entry point: fonts, anonymous sign-in, sign-out cleanup
│   ├── assets/emmanuele/          # Tutor portraits (resting and speaking)
│   ├── config/                    # brand.ts, legal.ts
│   ├── platform/
│   │   ├── server/                # auth, appCheck, accountMiddleware, accountRoutes, accountStore (+ Firestore), billingRoutes, billingSync,
│   │   │                          # revenueCat(V2), plans, quota, usageStore (+ Firestore), rateLimiter, reportRoutes, reportStore, metrics,
│   │   │                          # maintenance, modelSafety, privacyAndPolicy, firebaseAdmin, identityAdmin, genAi, vertexCooldown
│   │   ├── client/                # apiClient, appCheck, billing, billingWeb, clientConfig, firebaseAuth, haptics, legalUrl, me, notice,
│   │   │                          # quotaError, reminders
│   │   ├── navigation/            # backStack
│   │   ├── hooks/                 # useAccount, useBackNavigation, useDialog, useLimitReached, useWebBilling
│   │   └── components/            # AccountMenu, ConsentCheckbox, ConsentDialog, LegalLinks, LimitReachedCard, MagicLinkEmailForm,
│   │                              # NoticeToast, SignInScreen, UsageMeter
│   └── product/
│       ├── server/                # chatRoutes, speechRoutes, sessionRoutes, sessionStore (+ Firestore), habitRoutes, habitStore (+ Firestore),
│       │                          # habitMath, personaAccess, liveBridge (/api/live WebSocket bridge to Gemini Live)
│       ├── client/                # habitsClient, learnerSession, liveCall, speech
│       ├── hooks/                 # useAppNavigation, useConversationList, useConversationStats, useScreenFlow, useTutorChat
│       ├── components/            # BottomTabBar, ChatInterface, ConversationListScreen, DevSettingsDrawer, HabitGoalSelector, HomeTab,
│       │                          # IconRail, LearningSettingsControls, NewConversationSheet, NotebookTab, OnboardingPage, PersonaBadge,
│       │                          # PersonaProfileModal, PlansScreen, PremiumEndedNotice, ProfileTab, ReportDialog, SettingsDialog,
│       │                          # TodayHabitCard, TopHeader, UserBadge, UtilityPanel, VoiceCallModal
│       ├── data/                  # personas.ts, personaGreetings.ts, personaPrompts.ts, topics.ts
│       └── types.ts
└── index.html
```
