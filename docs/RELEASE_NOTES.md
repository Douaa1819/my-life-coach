# Release notes

_What has been delivered, grouped by milestone and commit. This is a development history, **not a published release**: nothing here is deployed to a hosted backend or a store. Status of each item is in [`PROJECT_PROGRESS.md`](PROJECT_PROGRESS.md)._

## Already on `master` before this branch

Phases 1 to 4 of the project, in short:

- **Foundation (Nov 1 to 3):** Expo SDK 58 project, design system (soft purple, Nunito), navigation with five tabs, a Supabase client that only accepts the publishable key, design and UX documentation, and a CI workflow.
- **Authentication and database (Phase 3):** email and password with verification and reset, protected routes, `profiles` with Row Level Security.
- **Onboarding (Phase 4):** questionnaire, draft restoration, server-owned completion (`complete_onboarding`), animated components, email templates.
- **Goals, first version (`94e77fd`):** client writes, goal screens and Home focus goals; plus onboarding journey tests and production-preparation documentation.

## This branch: `feat/home-goals` (19 commits at the time of writing plus the documentation commit; 0 behind `master`)

### Milestone 1: Real data on Home and a stable Goals experience

| Commit    | Change                                                                                                               |
| --------- | -------------------------------------------------------------------------------------------------------------------- |
| `52aaca5` | Onboarding: handle failures when saving the draft                                                                    |
| `c472735` | Ignore the JetBrains `.idea` directory                                                                               |
| `57ac534` | Tests for the Supabase client configuration, PKCE storage and app-state refresh                                      |
| `8a4c084` | Home shows real goal data instead of sample missions and a streak                                                    |
| `bfc04cc` | Database docs updated to match                                                                                       |
| `e31a8ef` | Goal screens work on web refresh, delete and deep links (confirm on web, safe back navigation, guards while loading) |

### Milestone 2: Today redesign and a richer visual identity

| Commit    | Change                                                                                                                                                                                      |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `6bdf463` | Today redesigned: focus goal, goals progress in green, empty/loading/error states, goal-reached celebration with confetti, animated check, Nunito typography, edged buttons, optional sound |
| `2378b72` | One SVG icon family, Pebble moods (proud, thinking, sleepy), native sound (`expo-audio` with prerendered WAVs), optional vibration, Profile switches                                        |

### Milestone 3: Mobile configuration

| Commit    | Change                                                                                                                                                                                                                                                                |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `b5ba7e7` | Declare `expo-asset`, a required peer of `expo-audio`                                                                                                                                                                                                                 |
| `9618cec` | Android package and iOS bundle id `com.aicoach.app`; `expo-haptics` replaces timed vibration; microphone and unused Android permissions removed (verified from the resolved config); `eas.json`; iOS export-compliance flag; `MOBILE_TESTING.md`; Jest timeout raised |

### Milestone 4: Backend foundation (local database only)

| Commit    | Item                                                                                                                                                                                                                |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `7dc2a22` | Backend implementation plan (design only)                                                                                                                                                                           |
| `d86c735` | **B1:** `plan_items` and `tasks` with RLS, per-column grants, tree and position triggers (96 pgTAP assertions)                                                                                                      |
| `a0f5159` | **B2:** server-side XP (`xp_rules`, append-only `xp_ledger`, one award per item, daily caps, undo for 10 minutes, skip), Tasks on Today, `Level · XP` chip                                                          |
| `e3753cc` | **B3:** habits and tolerant streaks (rest days, weekdays/custom/weekly cadences, no "broken streak"), Habits tab, habit XP                                                                                          |
| `b23dce9` | **B4:** optional check-ins and the adaptive weekly review (completion bands, wellness weights, never more work when drained, stated uncertainty), Today cards                                                       |
| `89107d4` | **B5:** opt-in local reminders (off by default, quiet hours, at most two a day), fixed warm catalogue, Profile setting; `expo-notifications`                                                                        |
| `0dd6d0d` | **B6/B7:** AI Coach: coach tables with privacy defaults (everything shared is **off** by default), `coach-chat` Edge Function with a crisis path, limits and validated suggestions, Coach tab, `npm run test:coach` |

### Milestone 5: Mood check-in experience

| Commit    | Change                                                                                                                                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `d6954c7` | Animated mood scene: eight emotions with gradients, particles and a reacting Pebble (optional smile), rotating warm messages; the exact emotion is stored and the 1–5 mood is derived on the server; reduced motion respected |

### Milestone 6: Repository health

| Commit      | Change                                                                                                                                                                                 |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0520e06`   | `.gitattributes` (LF everywhere), a CSS type declaration so typecheck works on a fresh clone, CI changed to Node 22 (the stack's minimum) with typecheck, lint, format check and tests |
| _(this PR)_ | Documentation set, README refresh, screenshots                                                                                                                                         |

## Database changes in this branch

Eight new migrations after the three on `master`: `plan_items_and_tasks`, `xp_ledger`, `habits`, `checkins_adaptive`, `notification_preferences`, `coach_foundation`, `service_role_text_checks`, `mood_emotion`. They add 15 tables and 2 views (all with Row Level Security), 11 new client-callable functions and 1 service-role function. **None has been applied to a hosted project.** Details: [`DATABASE.md`](DATABASE.md).

## Dependencies added

`react-native-svg`, `expo-audio`, `expo-asset` (peer of `expo-audio`), `expo-haptics`, `expo-notifications` (plus their small transitive packages) and `@expo-google-fonts/nunito`. All are SDK-58 compatible versions installed through `expo install`.

## Tests added

Jest grew to 602 tests in 61 suites; 10 pgTAP files with 560 assertions; the RLS script covers 36 checks; the coach function has 23 end-to-end checks and 32 unit tests for its pure logic.

## Known limitations

- **Never run on Android or iOS.** The JavaScript bundles compile for both; the emulator on the development machine was unstable; there is no Mac or Apple account.
- **Native sound, haptics and reminders** are verified only through mocks.
- **The AI Coach has only been tested against a stand-in model.** The real Gemini API has not been called and the function is not deployed.
- **Nothing is deployed:** no hosted database, no migrations, no secrets, no builds, no store listing.
- **Built locally, not deployed:** account deletion and data export (B8): `delete-account` and `export-my-data` Edge Functions, a "Your data" screen, pgTAP and end-to-end tests.
- **Not built:** the planning-ladder screens over `plan_items`, the guided discovery conversation and SMART fields, server push notifications, a habit detail view, an XP history screen.
- Accepted weekly-review suggestions are stored but nothing consumes them yet.
- The coach function builds "today" in UTC, which can be a day off for people far from UTC.
- Pre-existing items on `master` left untouched: a stray `.jfif` image in the repo root and tracked `.idea/` files.

## Deployment notes

- **Do not merge this and then run `supabase db push` automatically.** Hosted rollout is a separate, approved step: create the project, `db push --dry-run`, review, approved push, then Auth configuration, secrets and function deployment (see [`PRODUCTION.md`](PRODUCTION.md) and the roadmap).
- Merging only changes the repository. The CI workflow will run on the pull request (Node 22: typecheck, lint, format check, tests).
- Local `.env` files must use the variable name `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
