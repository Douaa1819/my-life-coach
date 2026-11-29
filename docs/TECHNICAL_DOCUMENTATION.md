# Technical documentation

_For developers. This describes what is implemented and verified in the repository at the time of writing. Planned features are listed only in [`ROADMAP_AND_RELEASE_CHECKLIST.md`](ROADMAP_AND_RELEASE_CHECKLIST.md), never here as if they existed. Column-level schema detail is in [`DATABASE.md`](DATABASE.md); the original design rationale is in [`BACKEND_PLAN.md`](BACKEND_PLAN.md)._

**Deployment status in one line:** every database migration and the Edge Function run on a **local** Supabase stack only. Nothing has been applied to or deployed on a hosted project.

## 1. Technology stack

| Layer           | Technology                                                                        | Version (from `package.json`)                        |
| --------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Runtime         | Node.js                                                                           | **22.13 or newer** (required by RN 0.88 and Expo 58) |
| App framework   | Expo SDK / React Native / React                                                   | 58 (`~58.0.22`) / 0.88.1 / 19.3.0                    |
| Language        | TypeScript (`strict`, `noUncheckedIndexedAccess`)                                 | `~6.0.3`                                             |
| Routing         | Expo Router (file routes, typed routes, `Stack.Protected` guards)                 | `~58.0.29`                                           |
| Server state    | TanStack Query                                                                    | `^5.105.1`                                           |
| Client state    | Zustand (sound, vibration, celebration only)                                      | `^5.0.16`                                            |
| Validation      | Zod                                                                               | `^4.6.7`                                             |
| Animation       | Reanimated / react-native-worklets                                                | `4.7.1` / `0.13.0`                                   |
| Graphics        | react-native-svg (icon family, mood gradients)                                    | `15.16.0`                                            |
| Styling         | Design tokens in `src/design`, NativeWind 4 for global CSS                        | `^4.2.7`                                             |
| Fonts           | Nunito via `@expo-google-fonts/nunito`                                            | `^0.4.2`                                             |
| Audio / haptics | `expo-audio` / `expo-haptics`                                                     | `~58.0.12` / `~58.0.8`                               |
| Notifications   | `expo-notifications` (local scheduling only)                                      | `~58.1.10`                                           |
| Secure storage  | `expo-secure-store` (session), chunked                                            | `~58.0.2`                                            |
| Backend         | Supabase: Postgres, Auth (PKCE), Row Level Security, Edge Functions               | CLI `^3.0.0`, `supabase-js ^2.118.0`                 |
| AI              | Google Gemini REST API, called **only** from an Edge Function                     | model name is a function secret                      |
| Tests           | Jest 30, React Native Testing Library 14 (`jest-expo`), pgTAP, Node check scripts | `~30.5.2` / `^14.1.0`                                |
| Lint / format   | ESLint 9 (`eslint-config-expo`), Prettier 3 (+ Tailwind plugin)                   | `^9.0.0` / `^3.9.10`                                 |

`expo-glass-effect` and `@expo/ui` are installed but not imported anywhere in `src/` (leftovers from the project template).

## 2. Architecture

```text
┌───────────────────────────── Expo app (Android, iOS, web) ──────────────────────────────┐
│  src/app (thin routes) → src/features/* (screens, hooks, API modules, Zod schemas)      │
│  TanStack Query ── reads/writes ──► Supabase REST (RLS) and RPC functions               │
│  coach screen ───── invoke ───────► Edge Function `coach-chat`                           │
│  device: notifications (local), audio, haptics, SecureStore (session)                    │
└──────────────────────────────────────────────────────────────────────────────────────────┘
                     │ publishable key + user JWT                    │ user JWT
                     ▼                                               ▼
        ┌────────── Supabase ──────────┐              ┌──── Edge Function coach-chat ────┐
        │ Auth (email, PKCE)           │              │ verify JWT → validate → crisis    │
        │ Postgres + RLS on all tables │◄── RLS reads─│ check → rate limit → read only    │
        │ SECURITY DEFINER functions   │  as the user │ what the user shared → Gemini     │
        │ (XP, habits, check-ins …)    │              │ (key in function secrets) →       │
        └──────────────────────────────┘◄─ service ───│ validate answer → store           │
                                          role writes └───────────────────────────────────┘
```

Design rules that hold across the codebase:

1. **The app is an untrusted client.** Authorisation lives in Postgres (RLS, column grants, definer functions) and the Edge Function. The only keys in the app are the Supabase URL and the **publishable** key; the app refuses to start with a `sb_secret_` key or a `service_role` JWT (`src/config/env.ts`).
2. **The server decides outcomes.** XP, task completion, streaks, review bands and AI limits are computed in the database. The client displays results; it never computes rewards.
3. **Data enters the UI through Zod.** Each feature has one `*.api.ts` module (the only place that calls Supabase), a `*.schema.ts` (Zod row → camelCase domain object), and a `use-*.ts` (TanStack Query hooks).
4. **Errors are mapped, not shown.** `toDataAccessError` keeps only an error _code_ and maps it to `network`, `forbidden`, `notFound`, `invalid` or `unknown`; screens show kind, fixed wording and never raw messages.

## 3. Repository structure

```text
src/
  app/                 Routes only. (auth)/ welcome, sign-in, sign-up, forgot-password, check-email;
                       (tabs)/ index (Today), goals, habits, coach, profile; goal/[id], goal/new,
                       goal/edit/[id]; onboarding, verify-email, reset-password.
                       missions.tsx and progress.tsx are leftover "coming soon" placeholders.
  design/              tokens.ts (color, type, space, radius, motion), theme, motion helpers
  components/
    ui/                Button, Card, Text, TextField, PillGroup, AnimatedCheck, Skeleton, Icon (SVG)…
    brand/             Pebble mascot (moods, smile, spark)
    navigation/        Native tabs (iOS/Android) and a headless tab bar for web; root navigator
    layout/            Configuration-error and coming-soon screens
  config/              Public env parsing and validation
  features/
    auth/              Sign-in/up, verification, reset, auth state machine, access rules
    onboarding/        Questionnaire, draft storage, completion RPC
    profile/           Profile screen, sound and haptics settings
    goals/             Goals CRUD, progress helpers
    tasks/             Today's plan: tasks API, XP totals, add/complete/undo/skip
    habits/            Habits screen, tolerant-streak display, check-in
    checkins/          Mood scene (eight emotions), check-in form, weekly review card
    notifications/     Reminder preferences, planner, scheduling service, Profile setting
    coach/             Coach screen, privacy controls, suggestions
    celebration/       Goal-reached sheet and confetti
    home/              Today screen composition
  lib/
    supabase/          Typed client, generated types, chunked SecureStore, error mapping
    sound/ vibration/  Sound (synthesised on web, prerendered WAV on native) and haptics + preferences
    coach/             Tests for the shared coach logic
    query/ forms/      QueryClient defaults, Zod form hook
  providers/ test/ types/
supabase/
  migrations/          11 ordered SQL migrations (see §5)
  tests/database/      10 pgTAP files
  functions/           coach-chat/ (Edge Function) and _shared/coach-core.ts (pure logic)
  config.toml templates/
scripts/               verify-rls, verify-auth-flow, verify-coach, mock-gemini, generate-sounds
docs/                  This documentation (index in docs/README.md)
assets/                Images, expo.icon, prerendered sound effects (WAV)
```

## 4. Frontend

**Navigation.** `RootNavigator` uses `Stack.Protected` guards driven by `resolveAccess()`, which turns auth state into `loading`, `signedOut`, `recovery`, `onboarding` or `app`. Signed-out users see `(auth)`; signed-in users with `profiles.onboarding_completed = false` are sent to `/onboarding`; everyone else gets the five tabs. The splash screen stays up while the session loads and fonts load. Native platforms use Expo's native tab bar (system symbols); the web uses a headless tab bar (`app-tabs.web.tsx`), so tab icons differ slightly between them.

**Providers.** `AuthProvider` (Supabase session), `QueryClientProvider`, safe-area and gesture providers. `ReminderSync` and `GoalReachedHost` are mounted only when `access === 'app'`.

**State.** Server state lives in TanStack Query (keys such as `['tasks', userId, date]`, `['xp', userId]`, `['habits', userId, …]`). Zustand holds only the sound and vibration preferences and the goal-celebration sheet state. The two preferences persist in SecureStore (localStorage on web).

**Design system.** Tokens in `src/design/tokens.ts`; primary purple `#7968E8`, success green for progress, Nunito fonts. Components read colours through `useTheme()` (light and dark). Motion helpers (`springTo`, `timingTo`, `fadeTo`, `useMotionPreference`) wrap Reanimated 4 and respect reduced motion. See [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) and [`MOTION_GUIDELINES.md`](MOTION_GUIDELINES.md).

**Icons.** One drawn SVG icon family (`components/ui/icon-paths.ts`, 24 px grid, 2.2 stroke). The native tab bar must use system symbols, so it is the one place that differs.

**Mood scene.** `features/checkins/`: `moods.ts` defines the eight emotions (emoji, valence, Pebble reaction, particles, light/dark gradients, three messages each). `MoodStage` cross-fades SVG gradients, shows Pebble and a popping emoji bubble; `FloatingParticles` draws drifting motes (omitted under reduced motion); `MoodPicker` is a radio group of eight labelled faces.

**Sound and haptics.** Web synthesises tones with Web Audio; native plays two prerendered WAV files (`scripts/generate-sounds.mjs`) through `expo-audio` (respects the silent switch, mixes with other audio). Haptics use `expo-haptics`. Both are opt-in/out in Profile; vibration is off by default.

## 5. Supabase and database

Eighteen tables and two views, all in `public`, **all with Row Level Security enabled**. Detail per column is in [`DATABASE.md`](DATABASE.md).

| Migration                                 | Adds                                                                                                                   |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `20261103120000_create_profiles`          | `profiles` (+ auto-create on sign-up)                                                                                  |
| `20261104090000_onboarding`               | `user_preferences`, `goals`, `complete_onboarding()`, text/array validators                                            |
| `20261113180000_goals_client_writes`      | Client insert/update/delete on own goals, `completed_at` trigger                                                       |
| `20261127190000_plan_items_and_tasks`     | `plan_items`, `tasks`, tree and position triggers                                                                      |
| `20261128100000_xp_ledger`                | `xp_rules`, `xp_ledger`, `xp_totals`/`xp_today` views, task functions, goal XP trigger                                 |
| `20261128120000_habits`                   | `habits`, `habit_checkins`, check/uncheck/streak functions                                                             |
| `20261128140000_checkins_adaptive`        | `daily_checkins`, `weekly_reviews`, `plan_adjustments`, review and decision functions                                  |
| `20261128160000_notification_preferences` | `notification_preferences`, quiet-hours helper                                                                         |
| `20261128180000_coach_foundation`         | `coach_settings`, `coach_conversations`, `coach_messages`, `coach_usage`, `coach_suggestions`, limiter, accept/dismiss |
| `20261128190000_service_role_text_checks` | Lets the service role run the `is_clean_text` validator                                                                |
| `20261128200000_mood_emotion`             | `daily_checkins.mood_emotion`, server-derived mood, new `log_checkin`                                                  |

**Relationships.** Everything user-owned references `auth.users(id)` with `on delete cascade`, so deleting a user removes all their data. `goals` → `plan_items` (self-referencing tree) → `tasks`; `habits` → `habit_checkins`; `coach_conversations` → `coach_messages`/`coach_suggestions`; `weekly_reviews` → `plan_adjustments` (1:1). `tasks.goal_id` cascades; `tasks.plan_item_id` is set null on delete.

**Conventions.** Owner column `user_id` defaults to `auth.uid()` and is never client-writable. Clients get **per-column** `insert`/`update` grants; server-owned columns (XP, status that unlocks rewards, `source`, scores, AI output) are never granted. Writes with consequences go through `SECURITY DEFINER` functions with `search_path = ''` that check `auth.uid()` themselves. Same-owner triggers stop a row pointing at another user's parent. Text rules are `check` constraints using `private.is_clean_text`. Helpers live in the `private` schema, which clients cannot use.

**Client-callable functions** (`execute` granted to `authenticated` only): `complete_onboarding`, `complete_task`, `undo_task`, `skip_task`, `check_habit`, `uncheck_habit`, `habit_streak`, `log_checkin`, `get_weekly_review`, `decide_adjustment`, `accept_coach_suggestion`, `dismiss_coach_suggestion`. **Service-role only:** `coach_try_consume`.

## 6. Authentication and RLS

- **Auth:** Supabase email and password, PKCE flow, email confirmation required. Verification and reset links open `aicoach://verify-email` and `aicoach://reset-password` (`exp://…` in Expo Go) and the screen exchanges the code for a session. The session is stored in `expo-secure-store`, chunked to stay under value-size limits (localStorage on web).
- **Policies:** every table has owner-only `select`; `insert/update/delete` policies exist only where the app writes directly (goals, tasks, plan items, habits, check-in deletes, preferences, coach settings, conversation deletes). Tables the server owns (`xp_ledger`, `weekly_reviews`, `plan_adjustments`, `coach_messages`, `coach_usage`, `coach_suggestions`, `habit_checkins`) have **no** client write policy and no write grant.
- **Verification:** 560 pgTAP assertions act as two or more different users (isolation, forbidden writes, constraint boundaries); `npm run test:rls` re-checks through the real REST API with two signed-in users; `npm run test:auth` exercises the auth flow with email links.

## 7. Rewards: XP

XP is awarded only inside definer functions, once per `(user, kind, ref)` (a unique key), so repeating a request, racing two devices, or undo-and-redo cannot pay twice. Values live in `xp_rules` and can be tuned without an app release: `task_completed` = 10 × effort (1 to 3), capped at 100 per local day; `goal_reached` = 100, cap 200; `habit_checked` = 5, cap 50. Level _n_ starts at 100 × (n − 1)² XP. `complete_task` checks ownership, `pending` status and that the task date is today or yesterday **in the person's time zone**; `undo_task` works for ten minutes and voids the XP; skipping awards nothing. A trigger awards goal XP when a goal becomes completed and voids it if reopened. Check-ins, accepted coach suggestions and reminders award **no** XP.

## 8. Tasks, goals, habits, check-ins

- **Goals:** CRUD with six categories and four horizons; `completed_at` is set by trigger.
- **Tasks:** daily steps (`title`, `duration_minutes` 1–240, `effort` 1–3). `position` is assigned by a trigger under an advisory lock; status and completion are server-only. Clients can edit or delete only `pending` tasks.
- **`plan_items`:** the intermediate planning tree (1-year, 6-month, monthly, weekly) exists in the database with full constraints and tests, but **no app screen uses it yet**.
- **Habits:** cadence daily, weekdays, weekly (target per week) or custom days; `rest_days_per_week` 0–2. Streaks are computed by `habit_streak`, never stored: a scheduled day with a check-in adds one, today never counts as a miss, misses are forgiven while no more than the rest allowance fall in any 7 days, weekly habits count weeks reaching the target, and the best run is always kept. There is no "broken streak" state.
- **Check-ins:** all answers optional. The exact emotion is stored in `mood_emotion` and the 1–5 `mood` is **derived on the server** from it (loved 5, thrilled 5, happy 4, calm 4, okay 3, down 2, frustrated 2, overwhelmed 1), enforced by a constraint. Check-ins are private, deletable by the person, and award no XP.
- **Weekly review (`get_weekly_review`):** builds once per Monday–Sunday week. Completion = completed ÷ planned steps (skipped steps neutral; under 3 steps gives no band). Bands: under 60% suggests about 15% less; 60% to under 75% maintain; 75–85% (85 included) maintain; over 85% consider about 10% more, **unless** average energy ≤ 2 or stress ≥ 4. Wellness score weights: mood 30, energy 25, stress 20 (inverted), sleep 15, effort-versus-results 10, renormalised over answered parts; confidence is none/low/medium/high by number of check-in days and is stated in the suggestion text. Suggestions expire after 14 days. An accepted suggestion is **stored**, but nothing reads it yet.

## 9. Notifications

Reminders are **scheduled on the device** with `expo-notifications` and are opt-in, off by default. `notification_preferences` stores the person's choices (times, quiet hours default 21:30–08:00, reminder types, a hard cap of 2 per day not writable by clients). `schedule.ts` is a pure planner that never schedules inside quiet hours and never more than the cap per day; `reminder-service.ts` cancels everything then schedules exactly the plan (weekly triggers; a one-off "welcome back" note a few days ahead, moved forward each time the app opens). The permission prompt appears only when the person turns the switch on; denial and "blocked in system settings" are handled. Content is a fixed catalogue with no personal data and no pressure wording (tested). On web the service is a no-op. **There is no server push and no stored push token.** Verified only with mocked native calls; never run on a device.

## 10. AI Coach and Gemini

`supabase/functions/coach-chat/index.ts` (Deno) with pure logic in `supabase/functions/_shared/coach-core.ts` (shared with Jest tests).

1. Verifies the caller's JWT, validates the body (message 1–2000 characters, optional conversation id).
2. **Crisis check:** a cautious pattern match returns a fixed supportive reply pointing to real people and emergency services, with **no model call** and no usage limit in the way; the reply is flagged `crisis_redirect`.
3. **Limits:** `coach_try_consume` (service role) allows 40 requests per day and 6 per minute per person atomically.
4. **Context:** reads, **as the user** (RLS applies), only what `coach_settings` allows (`share_goals`, `share_habits`, `share_checkins`, all **off by default**). Goals are sent as title, category and horizon and today's steps as title and status; check-ins are 7-day averages and **notes are never read**. Internal ids are never sent to the model.
5. Calls Gemini's `generateContent` with the key from `GEMINI_API_KEY` and model from `GEMINI_MODEL`, asking for JSON `{reply, suggested_steps[]}`.
6. **Treats the answer as untrusted:** the reply is trimmed and length-limited; each suggested step is validated (title 1–120, 1–240 minutes, effort 1–3, at most three, de-duplicated, goal link only to a goal that was shared) and stored as a `coach_suggestions` _proposal_. The model cannot add to a plan, award XP, or change a setting. Accepting is a separate user action (`accept_coach_suggestion`).
7. Returns stable error codes only (`invalid_input`, `unauthenticated`, `rate_limited`, `quota_exceeded`, `unavailable`).

**Verification status:** 32 Jest tests cover the pure logic; `npm run test:coach` runs 23 end-to-end checks against the local stack with `scripts/mock-gemini.mjs` standing in for Gemini. **No call to the real Gemini API has ever been made, and the function is not deployed.** The `GEMINI_API_BASE` variable exists only so a local mock can be used; it is not set in production.

## 11. Environment variables and secrets

| Variable                               | Where                     | Notes                                                        |
| -------------------------------------- | ------------------------- | ------------------------------------------------------------ |
| `EXPO_PUBLIC_SUPABASE_URL`             | app (`.env`)              | Public. `https` required in production builds                |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | app (`.env`)              | Public by design. Never a `sb_secret_` or `service_role` key |
| `GEMINI_API_KEY`                       | Edge Function secret only | **Never in the app or in Git.** Local: git-ignored env file  |
| `GEMINI_MODEL`                         | Edge Function secret only | Model name; required, no default                             |
| `GEMINI_API_BASE`                      | local testing only        | Points the function at the mock server                       |

Note: the variable must be named `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. A local `.env` that uses `EXPO_PUBLIC_SUPABASE_KEY` makes the app show "App configuration is incomplete".

## 12. Local setup

See [`DEVELOPMENT_SETUP.md`](DEVELOPMENT_SETUP.md).

## 13. Testing strategy

| Layer                    | Tool                             | Count (latest run)   | What it proves                                                                                              |
| ------------------------ | -------------------------------- | -------------------- | ----------------------------------------------------------------------------------------------------------- |
| Unit and component       | Jest + RNTL                      | 602 tests, 61 suites | Logic, screens, hooks with mocked data layer, accessibility roles, reduced motion                           |
| Database                 | pgTAP (`npm run db:test`)        | 560 tests, 10 files  | Constraints, triggers, RLS, privileges, XP, streaks, review bands, limits                                   |
| RLS through the API      | `npm run test:rls`               | 36 checks            | Two real users cannot read or change each other's data                                                      |
| Auth flow                | `npm run test:auth`              | 19 checks            | Sign-up, verification, reset, link handling                                                                 |
| Coach function           | `npm run test:coach`             | 23 checks            | Auth, validation, privacy defaults, crisis path, rate limit (mock model)                                    |
| Account functions        | `npm run test:account`           | 24 checks            | Export contains only the caller's rows, rate limit, confirmation and recent sign-in rules, deletion cascade |
| Browser (manual scripts) | Chrome DevTools Protocol harness | not in the repo      | End-to-end flows at 390 px and 1280 px, used during development                                             |
| Static                   | `tsc`, ESLint, Prettier          | clean                | Types, lint, formatting                                                                                     |

**What the tests do not cover:** real devices, native audio/haptics/notifications (mocked in Jest), the real Gemini API, a hosted Supabase project, screen readers on devices, performance profiling. The browser harness scripts used during development are not part of the repository.

## 14. Build and deployment

- **Quality gate:** `npm run verify` = typecheck, lint, format check, `test:ci`. CI (`.github/workflows/node.js.yml`) runs typecheck, lint, format check and `npm test` on Node 22. Database, RLS and coach checks need Docker and run locally.
- **Native builds:** native projects are generated (Continuous Native Generation; no `ios/` or `android/` folders). `eas.json` has `preview` and `production` profiles, but **no Expo account, EAS project or build has been created.** Identifiers are `com.aicoach.app` for Android and iOS.
- **Hosted backend:** not created. The intended procedure (link, dry run, approved `db push`, Auth URL configuration, SMTP, secrets, function deploy) is in [`PRODUCTION.md`](PRODUCTION.md) and the roadmap. **Deploying anything requires the product owner's explicit approval.**

## 15. Security considerations

Implemented: RLS everywhere; column-level grants; definer functions with fixed `search_path`; secrets only in function secrets; secure session storage; no secret keys accepted by the app; coach privacy defaults; crisis path without a model call; untrusted-model-output validation; per-person usage limits; kind, code-only error messages. Also see [`SECURITY.md`](SECURITY.md) and [`SECURITY-TEST-PLAN.md`](SECURITY-TEST-PLAN.md).

Open items: no CAPTCHA and default auth rate limits; the Auth API reveals whether an email already has an account at sign-up (flagged by `test:auth`); no MFA; no account deletion or data export yet; the Edge Function answers CORS with `*`; mood and check-in data are sensitive and need a privacy policy; when a person opts in, their data is sent to Google, which needs legal review and disclosure; no audit logging; no dependency-vulnerability scan has been run.

## 16. Known technical limitations

- Android and iOS: the JavaScript bundles compile, but the app has **not run on any device or emulator**. The Android emulator on the development machine was unstable (memory pressure).
- Native sound, haptics and reminders are verified only through mocks.
- `plan_items` has no UI; accepted weekly-review suggestions are stored but not consumed; the coach does not read them.
- The coach function treats "today" and "the last 7 days" using the UTC date, so for people far from UTC the shared steps and averages can be off by a day. The app itself uses the person's time zone.
- Only the newest coach conversation is shown; there is no conversation list or streaming.
- English only; no offline mode; lists are unpaginated.
- 14 Expo packages are a patch or minor behind the SDK's recommended versions (not applied deliberately).
- Expo web in development can log server-render noise; the web build is a development target, not a shipping target.
- A cold Metro start can need several GB of memory; some Jest form tests are slow (timeout raised to 20 s).
- Pre-existing repository items on `master` not touched here: a stray `.jfif` image in the repo root and tracked `.idea/` files.
