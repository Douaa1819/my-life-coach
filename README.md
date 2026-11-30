# AI Personal Coach

A mobile app (Android and iOS, with a web build used for development) that helps people turn what they want from life into small, doable daily steps, guided by a friendly mascot, **Pebble**, and an optional AI coach. It is built to be kind rather than stressful: skipping is penalty-free, streaks forgive rest days, reminders never guilt, and the AI sees only what the person chooses to share.

**Status: in development, not release-ready.** The core experience works end to end in a web browser against a local Supabase stack. It has **not** been run on a real Android or iOS device, the AI coach has only been tested with a mock model, and nothing is deployed to a hosted backend. The honest, feature-by-feature picture is in [`docs/PROJECT_PROGRESS.md`](docs/PROJECT_PROGRESS.md).

## What it does today

Email sign-up with verification, onboarding, goals in six life areas, a Today screen with small daily steps and server-awarded XP, habits with tolerant streaks, an optional animated mood check-in (eight emotions, a reacting Pebble), a gentle weekly look-back, opt-in local reminders, and an AI coach with privacy controls (everything shared is **off** by default). Plain-language description: [`docs/PROJECT_OVERVIEW.md`](docs/PROJECT_OVERVIEW.md).

## Documentation

| Document                                                                         | For                         |
| -------------------------------------------------------------------------------- | --------------------------- |
| [`docs/PROJECT_OVERVIEW.md`](docs/PROJECT_OVERVIEW.md)                           | Everyone: what and why      |
| [`docs/TECHNICAL_DOCUMENTATION.md`](docs/TECHNICAL_DOCUMENTATION.md)             | Developers: how it works    |
| [`docs/DEVELOPMENT_SETUP.md`](docs/DEVELOPMENT_SETUP.md)                         | New developers: get running |
| [`docs/PROJECT_PROGRESS.md`](docs/PROJECT_PROGRESS.md)                           | Status audit                |
| [`docs/ROADMAP_AND_RELEASE_CHECKLIST.md`](docs/ROADMAP_AND_RELEASE_CHECKLIST.md) | What remains before release |
| [`docs/RELEASE_NOTES.md`](docs/RELEASE_NOTES.md)                                 | What has been delivered     |
| [`docs/DATABASE.md`](docs/DATABASE.md)                                           | Schema and rules            |
| [`docs/README.md`](docs/README.md)                                               | Index of all documents      |

## Stack

| Tool           | Version     | Notes                                           |
| -------------- | ----------- | ----------------------------------------------- |
| Node.js        | 22.13+      | Required by React Native 0.88 and Expo 58       |
| Expo SDK       | 58          | Expo Go from the store runs SDK 58 only         |
| React Native   | 0.88        | New Architecture, React Compiler enabled        |
| Expo Router    | 58          | File routes in `src/app/`, typed routes         |
| TypeScript     | 6.0         | `strict` plus `noUncheckedIndexedAccess`        |
| TanStack Query | 5           | Server state                                    |
| Zod            | 4           | Env validation and data contracts               |
| Reanimated     | 4           | Animations, reduced motion respected            |
| Supabase       | CLI 3, js 2 | Postgres, Auth (PKCE), RLS, Edge Functions      |
| Jest + RNTL    | 30 / 14     | `jest-expo` preset; plus pgTAP for the database |

There are no `ios/` or `android/` folders: native projects are generated at build time (Continuous Native Generation). Configure native behaviour in `app.json`.

## Getting started

```bash
npm ci
cp .env.example .env     # Windows PowerShell: copy .env.example .env
npm run db:start         # local Supabase (needs Docker Desktop)
npx expo start           # press w for web
```

Full instructions, including Android, iOS, the AI coach checks and troubleshooting: [`docs/DEVELOPMENT_SETUP.md`](docs/DEVELOPMENT_SETUP.md). The app needs exactly two public variables, `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; never put a secret key in the app.

## Scripts

| Command                  | What it does                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------- |
| `npm run typecheck`      | `tsc --noEmit`                                                                      |
| `npm run lint`           | `expo lint` (ESLint flat config)                                                    |
| `npm run format`         | Prettier write                                                                      |
| `npm run format:check`   | Prettier check                                                                      |
| `npm test`               | Jest                                                                                |
| `npm run test:ci`        | Jest with coverage                                                                  |
| `npm run verify`         | Typecheck, lint, format check and tests (the CI gate)                               |
| `npm run verify:android` | Production Hermes bundle for Android into `dist/` (ignored)                         |
| `npm run db:start`       | Start the local Supabase stack (needs Docker Desktop)                               |
| `npm run db:stop`        | Stop the local stack                                                                |
| `npm run db:reset`       | Recreate the local database from `supabase/migrations/`                             |
| `npm run db:test`        | pgTAP database tests (RLS, constraints, triggers, XP, streaks)                      |
| `npm run db:types`       | Regenerate `src/lib/supabase/database.types.ts`                                     |
| `npm run test:rls`       | Two-user RLS check through the REST API (local stack only)                          |
| `npm run test:auth`      | End-to-end auth flow with email links (local stack only)                            |
| `npm run test:coach`     | AI Coach function checks with a mock model (local stack, see setup docs)            |
| `npm run test:account`   | Account export and deletion checks (local stack, `functions serve`)                 |
| `npm run test:discovery` | Guided goal conversation checks with a mock Gemini (local stack, `functions serve`) |

## Architecture in brief

```text
src/
  app/            Routes only: (auth), (tabs) Today / Goals / Habits / Coach / Profile, goal/*, onboarding
  design/         Tokens (color, type, space, motion) and theme hooks
  components/     ui (buttons, cards, icons…), brand (Pebble), navigation, layout
  features/       auth, onboarding, profile, goals, tasks, habits, checkins, notifications, coach, celebration, home
  lib/            supabase client + types, sound, vibration, query defaults, forms
supabase/
  migrations/     11 SQL migrations          tests/database/  pgTAP tests
  functions/      coach-chat Edge Function (AI Coach) and its shared pure logic
scripts/          RLS, auth and coach checks; sound generator; mock Gemini
docs/             All documentation
```

Conventions: route files stay thin; each feature has one `*.api.ts` (the only place that calls Supabase), a Zod `*.schema.ts` and `use-*.ts` TanStack Query hooks; the server decides rewards and rules (XP, streaks, review bands, AI limits); UI colours come from `useTheme()`. More in [`docs/TECHNICAL_DOCUMENTATION.md`](docs/TECHNICAL_DOCUMENTATION.md).

## Security essentials

Row Level Security is on for every table; clients get per-column grants and call `SECURITY DEFINER` functions for anything with consequences. Only the Supabase URL and the **publishable** key ship in the app, and it refuses to start with a `sb_secret_` key or a `service_role` JWT. The Gemini key lives only in Edge Function secrets. The AI coach reads only what the person has switched on, and its output is treated as untrusted text. See [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/SECURITY-TEST-PLAN.md`](docs/SECURITY-TEST-PLAN.md) and the security section of the technical documentation.

## Hosted deployment

Not done. The hosted Supabase project is separate from this repository, and committing here does not update it. Nothing may be applied or deployed to a hosted project without the owner's explicit approval, preceded by `supabase db push --dry-run`. The procedure is in [`docs/PRODUCTION.md`](docs/PRODUCTION.md) and [`docs/ROADMAP_AND_RELEASE_CHECKLIST.md`](docs/ROADMAP_AND_RELEASE_CHECKLIST.md).

## Known limitations

See the full list in [`docs/TECHNICAL_DOCUMENTATION.md`](docs/TECHNICAL_DOCUMENTATION.md#16-known-technical-limitations). The important ones: never run on a real device; the AI coach is untested against the real Gemini API; no hosted backend; account deletion and data export are not built; the planning-ladder screens over `plan_items` are not built.
