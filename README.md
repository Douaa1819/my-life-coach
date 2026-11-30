# AI Personal Coach

**AI Personal Coach is an AI-powered goal-setting, habit-building and personal-development app for Android and iOS.** It helps people find out what they genuinely want, turn it into a realistic plan, and act on it a little every day, with a friendly mascot named **Pebble** and an optional AI coach.

It combines three roles: a **goal-management system** (objectives, milestones, habits, tasks), a **personal secretary** (a calm daily plan and reminders) and a **supportive coach** (questions, encouragement, adjustments when life changes).

> **The AI suggests and guides; the user remains in control.** Nothing the AI proposes becomes a goal, a task or a habit unless the person says yes.

> **Status: in development, not release-ready.** The core experience works end to end in a web browser against a local Supabase stack. It has **not** been run on a real Android or iOS device, the AI features have only been tested with a mock model, and nothing is deployed to a hosted backend. Section 6 is the honest, feature-by-feature picture.

## Contents

1. [Product overview](#1-product-overview)
2. [Core product modules](#2-core-product-modules)
3. [Product philosophy and design principles](#3-product-philosophy-and-design-principles)
4. [Technical architecture](#4-technical-architecture)
5. [Application navigation](#5-application-navigation)
6. [Current implementation status](#6-current-implementation-status)
7. [Development setup](#7-development-setup)
8. [Project structure](#8-project-structure)
9. [Roadmap](#9-roadmap)
10. [Documentation index](#10-documentation-index)

## 1. Product overview

The app is meant to help a person:

- **Discover** what they genuinely want to achieve.
- **Turn** objectives into realistic, actionable plans.
- **Build** consistent daily habits.
- **Complete** tasks and reach milestones.
- **Track** progress and understand how they are doing.
- **Receive** supportive AI coaching.
- **Adapt** the plan when circumstances change.

It is not a medical, therapy or financial-advice product, and says so. Plain-language description: [`docs/PROJECT_OVERVIEW.md`](docs/PROJECT_OVERVIEW.md).

## 2. Core product modules

Each module below states its intended behaviour. What exists today is in [section 6](#6-current-implementation-status); a module's description is **not** a claim that it works.

### A. Discover Yourself

For people who do not yet know what they want. A guided, one-question-at-a-time AI conversation explores interests, priorities, motivations and obstacles, summarises the answers in the person's own words, and proposes possible objectives. The person can accept, edit or reject every suggestion. Declining a question is always a valid answer, and the AI never invents facts about the person.

### B. Goals and objectives

Create objectives manually or with AI assistance, organised by life area (health, career, learning, money, relationships, personal growth) and by horizon (3 months, 6 months, 1 year, 5 years). Where useful, a goal captures the motivation, the desired outcome, the starting point and potential obstacles. Goal creation stays short and avoids overwhelming forms.

### C. AI planning

The hierarchy is:

```text
Long-term vision → Objectives → Milestones → Habits and tasks → Daily execution
```

The AI turns an objective into realistic milestones, actionable tasks, suggested habits and a schedule. **The person reviews and edits the plan before it is activated.** The database already stores the levels (yearly objective, six-month milestone, monthly, weekly), see [`docs/DATABASE.md`](docs/DATABASE.md).

### D. Today: the daily personal assistant

A focused daily view: today's priorities and steps, daily progress, habit and task completion, contextual reminders, a short supportive message and an optional quick mood and energy check-in. The daily experience stays uncluttered.

### E. Habits, tasks and milestones

| Concept       | Meaning                                                         | Completion                                                 |
| ------------- | --------------------------------------------------------------- | ---------------------------------------------------------- |
| **Habit**     | A recurring action the person wants to build into their routine | Checked per day or week; builds a streak                   |
| **Task**      | A one-time action                                               | Pending, completed or skipped; skipping carries no penalty |
| **Milestone** | A meaningful achievement that contributes to an objective       | Reached when its objective's step is achieved              |

Reminders are opt-in and local. Streaks are tolerant: rest days are built in, a missed day never produces a "broken" state, and the app welcomes people back instead of scolding.

### F. Progress and motivation

XP and levels, habit streaks, milestone achievements, progress indicators based on **real application data**, and weekly and monthly reports. Motivation is supportive and never guilt-inducing. Engagement mechanics such as XP, streaks and achievements are inspired by the general concept popularised by apps like Duolingo, but the product keeps its own original identity, wording and visuals.

### G. AI Coach

A short, kind conversation that answers questions, helps overcome obstacles, suggests adjustments and supports daily execution. It sees only what the person has chosen to share (everything shared is **off** by default), its output is treated as untrusted text, and any step it proposes is added only after the person accepts.

### H. Weekly and monthly reviews

Reviews analyse actual data: planned versus completed actions, habit consistency, milestones reached, obstacles and postponed tasks, and recommendations for the next period. The recommendations are suggestions the person accepts or dismisses.

### I. Profile and personalization

Profile name, Pebble avatars, themes, sound and haptic preferences, reminder preferences, privacy controls for the AI coach, and account management including deletion.

## 3. Product philosophy and design principles

- Simple and fast goal creation; minimal effort for daily planning.
- Clear separation between goals, milestones, habits and tasks.
- Supportive, non-judgmental coaching; no guilt-based copy anywhere (a test scans reminder text for forbidden words).
- User control over AI suggestions and over their own data.
- **Real progress data, not invented statistics.**
- Accessible, responsive design: reduced motion respected, colour contrast measured, touch targets sized. Multilingual support is a goal, not a feature that exists today.
- Privacy and security by design.

**Visual identity: Soft Purple + Playful + Premium**, with **Pebble** (a seed-shaped mascot drawn in code, with several moods) as the face of the app. Details: [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md) and [`docs/MOTION_GUIDELINES.md`](docs/MOTION_GUIDELINES.md).

## 4. Technical architecture

### Stack

| Technology                          | Role in this project                                                                                                                                     | Version              |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| React Native + Expo                 | Cross-platform mobile app (a web build is used for development). Native projects are generated at build time; there are no `ios/` or `android/` folders. | RN 0.88, Expo SDK 58 |
| TypeScript                          | `strict` plus `noUncheckedIndexedAccess`                                                                                                                 | 6.0                  |
| Expo Router                         | File-based routes in `src/app/`, typed routes                                                                                                            | 58                   |
| Supabase Auth                       | Email sign-up and sign-in (PKCE), email verification, password reset                                                                                     | supabase-js 2        |
| Supabase PostgreSQL                 | All user data; constraints and `SECURITY DEFINER` functions enforce the rules                                                                            | CLI 3                |
| Row Level Security                  | Every table is owner-only; clients get per-column grants                                                                                                 |                      |
| Supabase Edge Functions             | Deno functions for everything that needs a secret or elevated rights (AI calls, account deletion and export)                                             |                      |
| TanStack Query                      | Server state, caching and optimistic updates in `use-*.ts` hooks                                                                                         | 5                    |
| Zod                                 | Environment validation and contracts between the app and the database                                                                                    | 4                    |
| Expo SecureStore                    | Stores the session token on the device                                                                                                                   | 58                   |
| Reanimated                          | Animations; reduced motion respected                                                                                                                     | 4                    |
| Jest + React Native Testing Library | Unit and component tests; pgTAP covers the database                                                                                                      | 30 / 14              |
| Zustand                             | Small client-side preferences (sound, haptics)                                                                                                           | 5                    |

### How the pieces communicate

```text
Mobile app (Expo)
  │  publishable key only, user's session, RLS applies
  ▼
Supabase: Auth + PostgreSQL (RLS, constraints, SECURITY DEFINER functions)
  ▲
  │  service role, secrets live here only
Edge Functions ──► AI service (Gemini)
  coach-chat · goal-conversation · delete-account · export-my-data
```

1. The app talks to Supabase with the **publishable** key and the signed-in user's session. Every read and write passes through RLS. Each feature has one `*.api.ts` file, the only place that calls Supabase.
2. Anything with consequences (completing a task and awarding XP, checking a habit, the weekly review, accepting a coach suggestion, creating a goal from a draft) is a database function. The client cannot award XP itself.
3. Anything needing a secret goes through an Edge Function. The function authenticates the caller, applies per-user limits, calls the AI, **validates the output**, and writes with the service role. The app never sees the AI key.

### Security rules

- **AI API keys stay server-side.** The app refuses to start with a `sb_secret_` key or a `service_role` JWT. Only the Supabase URL and the publishable key ship in the app.
- **User data is protected by RLS** on every table, with two-user tests through the REST API (`npm run test:rls`).
- **AI output is validated** before use: shape, length, tone and grounding checks, no invented facts, no dates, bounded step sizes; unusable output is retried once and then replaced by a safe fallback.
- **XP and rewards are validated server-side**, with daily caps and idempotence.
- **Users remain in control of their data:** the AI reads only what is switched on, conversations can be deleted, and account deletion and data export exist (locally, see section 6).
- **AI access is fail-closed.** The Gemini Free Tier is for synthetic testing only; real-user AI access stays blocked until the paid tier and the legal review are approved.

More: [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/SECURITY-TEST-PLAN.md`](docs/SECURITY-TEST-PLAN.md), [`docs/TECHNICAL_DOCUMENTATION.md`](docs/TECHNICAL_DOCUMENTATION.md).

## 5. Application navigation

### Main tabs

| Tab         | Route      | Responsibility                                                                                |
| ----------- | ---------- | --------------------------------------------------------------------------------------------- |
| **Today**   | `/`        | The daily view: focus goal, steps, XP level, optional check-in, weekly look-back, other goals |
| **Goals**   | `/goals`   | Browse goals by status (active, paused, reached, archived), create and manage them            |
| **Habits**  | `/habits`  | Repeating routines with tolerant streaks and server XP                                        |
| **Coach**   | `/coach`   | The AI coach conversation, ideas it proposes, and its privacy controls                        |
| **Profile** | `/profile` | Name, reminders, sound and haptics, your data and account, sign out                           |

### Secondary screens (from `src/app/`)

| Route                                                                  | Purpose                                                                    | State                           |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------- | ------------------------------- |
| `/welcome`, `/sign-in`, `/sign-up`, `/check-email`, `/forgot-password` | Authentication entry                                                       | Built                           |
| `/verify-email`, `/reset-password`                                     | Targets of the links in Supabase emails                                    | Built                           |
| `/onboarding`                                                          | First-run questionnaire (name, goal, areas, motivation, pace, coach style) | Built                           |
| `/goal/new`, `/goal/[id]`, `/goal/edit/[id]`                           | Create, view and edit a goal                                               | Built                           |
| `/account-data`                                                        | Download or delete your data                                               | Built (local backend)           |
| `/missions`                                                            | A full task-management page                                                | **Placeholder** ("coming soon") |
| `/progress`                                                            | Progress, trends and reports                                               | **Placeholder** ("coming soon") |

## 6. Current implementation status

Based on the repository and [`docs/PROJECT_PROGRESS.md`](docs/PROJECT_PROGRESS.md) (the detailed, per-feature audit). "Verified" means automated tests pass and, where marked, the feature was exercised in a browser against the **local** Supabase stack. **Nothing has been verified on a physical device, and nothing is hosted.**

Latest recorded run: Jest 790 tests in 68 suites, pgTAP 661 tests in 12 files, `test:rls` 36/36, `test:auth` 19/19, `test:coach` 23/23, `test:discovery` 48/48, `test:account` 24/24, typecheck, lint and Prettier clean. 13 migrations, all applied to the **local** database only.

### Implemented and verified (locally)

- Email authentication, verification, password reset and route guards (the email-link flow is verified by script, not by clicking through).
- Onboarding questionnaire, profile screen (name, sound, haptics, reminders).
- Goals: list, create, edit, detail, status changes, deletion, goal-reached celebration; RLS tested with two users.
- Tasks on Today with **server-side XP** (caps, undo, skip, idempotence, levels) and an XP level chip.
- Habits with tolerant streaks and server XP.
- Optional mood check-in (eight emotions, a reacting Pebble) and the adaptive **weekly review** with suggestions the person accepts or dismisses.
- AI coach foundation: tables, privacy controls (all off by default), conversation screen, the `coach-chat` function with limits and validation, step suggestions added only on acceptance. Tested with a **mock model**.
- Account deletion and data export (`delete-account`, `export-my-data`), tested end to end locally.
- Design system, Pebble with eight moods, SVG icon family, motion helpers, reduced motion.

### Implemented but not fully tested

- **Sound effects, haptics and local notification scheduling:** logic and web behaviour are tested; native behaviour (silent mode, permissions, Android 13+ notifications) is mocked only.
- **Continuous integration:** a GitHub workflow exists (typecheck, lint, format, tests); its result on GitHub is unverified.
- **Guided goal conversation, G1 and G2** (see below): built and tested against a mock model, with no screens.

### Discovery and AI goal planning (G1 / G2)

| Part                                                                             | Status                                                                                    |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| **G1**: `goal_drafts` migration, usage limits, consent, `create_goal_from_draft` | Built, local only, pgTAP-tested                                                           |
| **G2**: `goal-conversation` Edge Function and its pure logic (`discovery-core`)  | Built, local only, tested with a mock Gemini (`npm run test:discovery`)                   |
| **G3**: the screens                                                              | **Not started.** It waits on an Android smoke test and the owner's approval               |
| Real Gemini                                                                      | **Never called.** Free Tier is for synthetic testing only; real-user AI access is blocked |

The 5-year vision text, the SMART-style goal fields and the plan levels exist in the database, but **no screen creates or shows them yet**.

### In progress / awaiting design approval

Private design mockups exist for a simpler Home, a dedicated To-do page, a redesigned Habits and Coach, goal date picker, Pebble Girl and Pebble Boy avatars, and a Light/Dark setting. **None of it is implemented.** A reported problem that the Today plan, Habits and Coach do not load on the owner's phone is **not yet diagnosed**: the code and the local database agree, so the likely cause is a backend the phone cannot reach or that lacks the migrations, but this is unconfirmed.

### Planned or not implemented

| Area                                                                  | Status                                                                                                          |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Planning screens (milestones and the 1-year to weekly ladder)         | Database only; no screens                                                                                       |
| Discovery conversation screens (G3)                                   | Not started                                                                                                     |
| Dedicated task-management page (`/missions`)                          | Placeholder                                                                                                     |
| XP and rewards screen; progress screen (`/progress`)                  | Placeholder; only a "Level · XP" chip exists                                                                    |
| **Monthly reports**                                                   | Not implemented (weekly review only)                                                                            |
| **Pebble avatars and theme setting**                                  | Not implemented. The app follows the phone's light or dark setting; a profile avatar field exists but is unused |
| Habit detail and calendar; habits on Today                            | Not implemented                                                                                                 |
| Global (cross-habit) streak and flame indicator                       | Not implemented; streaks exist per habit only                                                                   |
| Coach conversation list; consuming accepted weekly-review suggestions | Not implemented                                                                                                 |
| Server push notifications                                             | Deliberately deferred; reminders are local only                                                                 |
| Hosted Supabase project, deployed functions, secrets, builds, stores  | None created. Needs the owner's approval at each step                                                           |
| Privacy policy, terms, minimum-age rule                               | Drafts only, unreviewed; no age check exists in the app                                                         |
| Multilingual support                                                  | Not implemented                                                                                                 |

### Known limitations and blockers

- **Never run on a real device.** The Android emulator crashed on the development machine; there is no Mac or Apple account for iOS.
- **The real Gemini API has never been called**, and the Free Tier must not be used with real users.
- **`coach-chat` does not yet enforce the Gemini tier rule**; that is a tracked roadmap item.
- **No hosted backend.** A phone cannot reach `127.0.0.1`, so testing on a device needs a reachable backend (see [`docs/MOBILE_TESTING.md`](docs/MOBILE_TESTING.md)).
- Email confirmation links use the `aicoach://` scheme; there is no web landing page yet (no domain).
- The default app icon is still the Expo template icon.
- Dependency audit findings (moderate) have not been triaged.

## 7. Development setup

Full guide, with Android, iOS and troubleshooting: [`docs/DEVELOPMENT_SETUP.md`](docs/DEVELOPMENT_SETUP.md).

**Prerequisites:** Node.js 22.13 or newer, npm, Git, **Docker Desktop** (local Supabase, database tests, Edge Functions). Android Studio and a Mac with Xcode are optional.

```bash
git clone https://github.com/Douaa1819/my-life-coach.git
cd my-life-coach
npm ci                    # exact versions from package-lock.json
cp .env.example .env      # Windows PowerShell: copy .env.example .env
npm run db:start          # local Supabase; applies every migration to a fresh database
npx expo start            # press w for the web build
```

**Environment.** The app reads exactly two public variables: `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. `npx supabase status` prints the local values. **Never** put a secret key or a Gemini key in `.env` or in the app. Edge Function secrets are described in [`supabase/functions/README.md`](supabase/functions/README.md).

| Where the app runs | `EXPO_PUBLIC_SUPABASE_URL`                    |
| ------------------ | --------------------------------------------- |
| Browser on your PC | `http://127.0.0.1:54321`                      |
| Android emulator   | `http://10.0.2.2:54321`                       |
| Physical phone     | `http://<your PC's LAN IP>:54321`, same Wi-Fi |

Sign-up emails go to **Mailpit** at `http://127.0.0.1:54324`, not to real inboxes.

**Database.** `npm run db:reset` recreates the local database from `supabase/migrations/`; `npx supabase migration up` applies new migrations to an existing one; `npm run db:types` regenerates `src/lib/supabase/database.types.ts`. Applying anything to a hosted project is a separate, explicitly approved step.

**Scripts** (from `package.json`):

| Command                                                  | What it does                                                         |
| -------------------------------------------------------- | -------------------------------------------------------------------- |
| `npm run typecheck` / `lint` / `format:check` / `format` | TypeScript, ESLint (`expo lint`), Prettier check and write           |
| `npm test` / `npm run test:ci`                           | Jest / Jest with coverage                                            |
| `npm run verify`                                         | Typecheck, lint, format check and tests (the CI gate)                |
| `npm run verify:android`                                 | Production Android bundle into `dist/` (ignored)                     |
| `npm run db:start` / `db:stop` / `db:reset`              | Local Supabase lifecycle                                             |
| `npm run db:test`                                        | pgTAP database tests (RLS, constraints, triggers, XP, streaks)       |
| `npm run test:rls`                                       | Two-user RLS check through the REST API                              |
| `npm run test:auth`                                      | End-to-end auth flow with email links                                |
| `npm run test:coach`, `test:account`, `test:discovery`   | Function checks with a mock model; need `functions serve` (see docs) |

## 8. Project structure

```text
src/
  app/              Routes only: (auth), (tabs), goal/*, onboarding, account-data, missions, progress
  components/       ui (buttons, cards, icons…), brand (Pebble), navigation, layout
  design/           Tokens (colour, type, space, motion) and theme hooks
  features/         One folder per feature (see below)
  lib/              supabase client and generated types, sound, vibration, query defaults, forms,
                    and pure logic shared with Edge Functions (account, coach, discovery)
  providers/        App-wide providers
  config/           Environment validation
supabase/
  migrations/       13 SQL migrations
  tests/database/   pgTAP tests
  functions/        coach-chat, goal-conversation, delete-account, export-my-data, and _shared/ pure logic
scripts/            RLS, auth, coach, account and discovery checks; mock Gemini; sound generator
docs/               All documentation
assets/             Icons, splash, sounds
```

Each folder in `src/features/` (`auth`, `onboarding`, `profile`, `goals`, `tasks`, `habits`, `checkins`, `notifications`, `coach`, `celebration`, `home`, `account`) follows the same pattern:

| File pattern  | Where to look for                                        |
| ------------- | -------------------------------------------------------- |
| `screens/`    | Screens; the route files in `src/app/` are thin wrappers |
| `components/` | Feature-specific components                              |
| `use-*.ts`    | TanStack Query hooks                                     |
| `*.api.ts`    | The only place that calls Supabase                       |
| `*.schema.ts` | Zod schemas and types                                    |
| `__tests__/`  | Jest tests, next to the code they cover                  |

Database tests live in `supabase/tests/database/`; function checks in `scripts/`.

## 9. Roadmap

The detailed, item-by-item plan with acceptance checks, estimates and approval gates is in [`docs/REMAINING_IMPLEMENTATION_ROADMAP.md`](docs/REMAINING_IMPLEMENTATION_ROADMAP.md). In outline:

1. **Verify on a real device** (an Android smoke test) and fix what it reveals; find out why the phone cannot load Today, Habits and Coach.
2. **Design approvals, then build:** a simpler Home, a dedicated To-do page, Habits and Coach redesign, Pebble Girl and Pebble Boy avatars, and a Light/Dark setting.
3. **The discovery screens (G3)** and the planning ladder over milestones.
4. **Rewards and progress:** an XP screen, habit flames, a progress page, and monthly reports.
5. **Real Gemini evaluation** locally with the owner's own key, then the coach tier guard.
6. **Hosted rollout through approval gates**, privacy policy and terms with legal review, age and region rules.
7. **Stores:** builds, icons, listings, privacy forms. This starts only after the steps above.

Every phase is started only on the owner's explicit approval.

## 10. Documentation index

| Document                                                                                                           | For                                                 |
| ------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------- |
| [`docs/README.md`](docs/README.md)                                                                                 | Index of all documents                              |
| [`docs/PROJECT_OVERVIEW.md`](docs/PROJECT_OVERVIEW.md)                                                             | What and why, in plain language                     |
| [`docs/PROJECT_PROGRESS.md`](docs/PROJECT_PROGRESS.md)                                                             | Per-feature status audit                            |
| [`docs/REMAINING_IMPLEMENTATION_ROADMAP.md`](docs/REMAINING_IMPLEMENTATION_ROADMAP.md)                             | What remains, with estimates and gates              |
| [`docs/ROADMAP_AND_RELEASE_CHECKLIST.md`](docs/ROADMAP_AND_RELEASE_CHECKLIST.md)                                   | Phased plan and release checklist                   |
| [`docs/TECHNICAL_DOCUMENTATION.md`](docs/TECHNICAL_DOCUMENTATION.md)                                               | Architecture, schema, security, testing             |
| [`docs/DEVELOPMENT_SETUP.md`](docs/DEVELOPMENT_SETUP.md)                                                           | Getting running, every check, troubleshooting       |
| [`docs/DATABASE.md`](docs/DATABASE.md)                                                                             | Tables, policies and functions                      |
| [`docs/GUIDED_GOAL_CONVERSATION_PLAN.md`](docs/GUIDED_GOAL_CONVERSATION_PLAN.md)                                   | Discovery conversation design and G1/G2 status      |
| [`docs/B8_ACCOUNT_DELETION_AND_EXPORT_PLAN.md`](docs/B8_ACCOUNT_DELETION_AND_EXPORT_PLAN.md)                       | Account deletion and export                         |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md), [`docs/MOTION_GUIDELINES.md`](docs/MOTION_GUIDELINES.md)         | Visual identity and motion                          |
| [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/SECURITY-TEST-PLAN.md`](docs/SECURITY-TEST-PLAN.md)                 | Security model and test plan                        |
| [`docs/MOBILE_TESTING.md`](docs/MOBILE_TESTING.md), [`docs/LOCAL_GEMINI_TESTING.md`](docs/LOCAL_GEMINI_TESTING.md) | Device and local-AI testing                         |
| [`docs/HOSTED_ROLLOUT_CHECKLIST.md`](docs/HOSTED_ROLLOUT_CHECKLIST.md), [`docs/PRODUCTION.md`](docs/PRODUCTION.md) | Hosted rollout (nothing executed)                   |
| [`docs/legal/`](docs/legal/README.md)                                                                              | Draft privacy, terms and AI disclosure (unreviewed) |
