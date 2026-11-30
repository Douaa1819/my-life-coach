# Project progress and status audit

_Last verified against the repository on the `feat/home-goals` branch. A passing test is **not** treated as "done": each feature is rated separately for being built, automatically tested, checked in a browser, checked on a real device, deployed, and release-ready. Where something is only partly true, it says so._

## How to read the ratings

| Symbol | Meaning               |
| ------ | --------------------- |
| ✅     | Yes, verified         |
| ◐      | Partly (see the note) |
| ❌     | No, or not done       |
| —      | Not applicable        |

| Column            | Definition                                                                                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Built**         | The code exists and is committed on this branch.                                                                                                                      |
| **Auto tests**    | Automated tests pass locally: Jest (with the data layer and native modules **mocked**), pgTAP (real local Postgres), or the Node check scripts (real local Supabase). |
| **Browser**       | Exercised by hand/script in Chrome at 390 px and 1280 px against the **local** Supabase stack.                                                                        |
| **Real device**   | Run on a physical phone or an emulator. **Nothing has been.**                                                                                                         |
| **Hosted**        | Deployed to a hosted Supabase project. **Nothing has been.**                                                                                                          |
| **Release-ready** | Could ship to real users as it stands.                                                                                                                                |

## Headline numbers (latest run)

| Check                                                    | Result                                            |
| -------------------------------------------------------- | ------------------------------------------------- |
| Jest                                                     | 790 tests in 68 suites passing                    |
| pgTAP database tests                                     | 661 tests in 12 files passing                     |
| RLS check through the REST API (`test:rls`)              | 36 / 36                                           |
| Auth flow (`test:auth`)                                  | 19 / 19                                           |
| AI Coach function end to end (`test:coach`, mock AI)     | 23 / 23                                           |
| Guided goal conversation, mock Gemini (`test:discovery`) | 48 / 48                                           |
| Account export and deletion (`test:account`)             | 24 / 24                                           |
| Typecheck, ESLint, Prettier                              | Clean (also on a pristine clone, as CI runs them) |
| Migrations                                               | 13, all applied to the **local** database only    |

## Feature status

### Foundation (earlier phases)

| Feature                                                              | Built | Auto tests | Browser | Real device | Hosted | Release-ready | Notes                                                                                                                                                                             |
| -------------------------------------------------------------------- | :---: | :--------: | :-----: | :---------: | :----: | :-----------: | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication (sign-up, sign-in, email verification, reset, guards) |  ✅   |     ✅     |    ◐    |     ❌      |   ❌   |      ❌       | Sign-in exercised in the browser repeatedly. Sign-up, verification and reset are verified by `test:auth`, not by clicking through. Hosted Auth config, SMTP and CAPTCHA not done. |
| Onboarding questionnaire                                             |  ✅   |     ✅     |   ❌    |     ❌      |   ❌   |      ❌       | Not re-verified in a browser in this audit. The 390 px and reduced-motion checks requested earlier were never done.                                                               |
| Profile screen (name, sound, haptics, reminders)                     |  ✅   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       | Sound switch persistence checked in the browser; the reminders block only shows "available in the mobile app" on web.                                                             |
| Design system, Nunito, SVG icon family, motion helpers               |  ✅   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       | Native tab bar keeps system icons by platform necessity.                                                                                                                          |
| Pebble mascot (moods, smile, spark)                                  |  ✅   |     ✅     |   ✅    |     ❌      |   —    |      ❌       |                                                                                                                                                                                   |
| Sound effects                                                        |  ✅   |     ◐      |    ◐    |     ❌      |   —    |      ❌       | **Web:** verified (browser counts oscillator notes, off switch silences). **Native `expo-audio`:** mocked in Jest only.                                                           |
| Haptic feedback                                                      |  ✅   |     ◐      |    —    |     ❌      |   —    |      ❌       | Mocked only; no-op on web.                                                                                                                                                        |
| Goals (list, create, edit, detail, status, delete)                   |  ✅   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       | RLS-tested with two users.                                                                                                                                                        |
| Goal-reached celebration                                             |  ✅   |     ✅     |   ✅    |     ❌      |   —    |      ❌       | Reduced motion checked in browser and Jest.                                                                                                                                       |
| Today screen (focus goal, goals, empty/loading/error states)         |  ✅   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       |                                                                                                                                                                                   |

### Backend roadmap items B1 to B8 and related features

| Item                                                                | Built | Auto tests | Browser | Real device | Hosted | Release-ready | Notes                                                                                                                                                                                                                           |
| ------------------------------------------------------------------- | :---: | :--------: | :-----: | :---------: | :----: | :-----------: | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **B1** `plan_items` and `tasks` tables                              |   ◐   |     ✅     |    ◐    |     ❌      |   ❌   |      ❌       | **Tasks:** complete, with UI on Today. **`plan_items`** (1-year to weekly ladder): database only, **no screens use it.**                                                                                                        |
| **B2** XP and secure rewards                                        |   ◐   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       | Server-side awards, caps, undo, idempotence, levels all work. UI is only a "Level N · XP" chip: no XP history or rewards screen.                                                                                                |
| **B3** Habits and tolerant streaks                                  |   ◐   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       | Works end to end on its tab. No habit detail or calendar, habits are not shown on Today, no link between habits and tasks.                                                                                                      |
| **B4** Check-ins and adaptive weekly review                         |   ◐   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       | Rules exactly as specified. An accepted suggestion is **stored but nothing consumes it yet**. The review is built when the app asks.                                                                                            |
| **B5** Reminders (local)                                            |   ◐   |     ◐      |    ◐    |     ❌      |   ❌   |      ❌       | Preferences table tested in pgTAP; planner tested in Jest. **Native scheduling and permissions are mocked only.** Web shows an explanation.                                                                                     |
| **B6** AI Coach foundation (tables, privacy controls, Coach screen) |  ✅   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       | Browser run used a mock AI.                                                                                                                                                                                                     |
| **B7** `coach-chat` Edge Function and suggestions                   |  ✅   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       | Runs locally only, with a **mock** model. **The real Gemini API has never been called.**                                                                                                                                        |
| B7 extra: guided goal conversation (G1 database, G2 function)       |   ◐   |     ✅     |   ❌    |     ❌      |   ❌   |      ❌       | **G1 and G2 built, local only, mock Gemini only** (`goal_drafts`, `goal-conversation`, `discovery-core`). No screens yet (G3 waits for the Android smoke test). Real Gemini never called. See GUIDED_GOAL_CONVERSATION_PLAN.md. |
| **B8** Account deletion and data export                             |  ✅   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       | Built and tested locally (pgTAP, Jest, and an end-to-end script against the local stack). **Not deployed.** Needs `delete-account` and `export-my-data` on the hosted project.                                                  |
| Mood check-in scene (eight emotions, Pebble reactions, particles)   |  ✅   |     ✅     |   ✅    |     ❌      |   ❌   |      ❌       | Reduced motion verified in Jest only.                                                                                                                                                                                           |
| Server push notifications                                           |  ❌   |     ❌     |   ❌    |     ❌      |   ❌   |      ❌       | Deliberately deferred; reminders are local only.                                                                                                                                                                                |

### Platform, delivery and release work

| Area                                                        | Status                                                                                                                                 |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Mobile configuration (identifiers, permissions, `eas.json`) | ✅ Verified with `expo config --type introspect`: no microphone permission; unused Android permissions removed. No EAS project exists. |
| JavaScript bundle compiles for Android                      | ✅ HTTP 200, about 9.4 MB.                                                                                                             |
| JavaScript bundle compiles for iOS                          | ✅ HTTP 200, about 9.0 MB.                                                                                                             |
| App runs on an Android emulator or phone                    | ❌ The emulator crashed Android's `system_server` twice on the development machine; the app was never seen running.                    |
| App runs on an iPhone or iOS simulator                      | ❌ No Mac and no Apple Developer account.                                                                                              |
| Native builds (EAS)                                         | ❌ None created.                                                                                                                       |
| Hosted Supabase project, migrations, Auth config            | ❌ None created or touched. A dry run and the owner's approval are required first.                                                     |
| Edge Function deployed with secrets                         | ❌ Not deployed.                                                                                                                       |
| Continuous integration                                      | ◐ Workflow fixed for Node 22 and extended (typecheck, lint, format, tests); it has not yet run on GitHub.                              |
| Privacy policy, terms, store listing, screenshots, icons    | ❌ Not started.                                                                                                                        |
| Accessibility on devices (TalkBack, VoiceOver)              | ❌ Role and label checks exist in Jest only.                                                                                           |
| Performance profiling on devices                            | ❌ Not done.                                                                                                                           |
| Documentation                                               | ✅ This set of documents.                                                                                                              |

## Project status audit

**What is genuinely finished?** The backend rules (XP, habits and streaks, check-ins and weekly review, reminder preferences, AI coach tables and limits) are finished _as local backend logic_ and are the best-tested part of the project: 560 database assertions plus an API-level RLS check. The goals, tasks, habits, check-in, mood and coach screens are finished as _web-verified features_. Nothing is "finished" in the sense of being ready for users.

**What has only been tested with mocks?** Native sound (`expo-audio`), haptics, local notification scheduling and permissions, and every screen in Jest (which mocks the data layer). The AI coach has been exercised only against a stand-in model, never against Gemini.

**What has been tested in a browser?** Today (focus, steps, XP, undo, skip, check-in, weekly review), Habits, the mood scene, Coach (with the mock AI), Profile, Goals and sign-in, at 390 px and 1280 px, against the local database. The browser runs were scripted during development and the scripts are not in the repository.

**What has not been tested on a physical device?** Everything. No Android phone, Android emulator session, iPhone or iOS simulator has run the app. Real rendering of emoji, animations, sound, haptics and reminders are all unverified.

**What has not been deployed?** Everything: no hosted database, no migrations, no Edge Function, no secrets, no builds, no store listings.

**What features are still missing?** The planning ladder UI over `plan_items`; the guided discovery conversation and SMART goal fields; consuming accepted weekly-review suggestions; habit detail and calendar; an XP and rewards screen; server push (deferred); a conversation list for the coach; onboarding re-verification.

**What prevents calling the app complete?** The missing features above, plus real-device behaviour that is simply unknown.

**What prevents releasing it?** No device testing on either platform; no real Gemini verification; no hosted backend; no account deletion or export; no privacy policy or terms; no store accounts, builds or listings; no accessibility or performance audit; no security review of the hosted configuration (CAPTCHA, SMTP, rate limits).

**What decisions or credentials are needed from you?**

- A Gemini API key and model name, entered locally by you (never committed), to verify the coach for real.
- Approval for any hosted Supabase work, preceded by a dry run. Creating the hosted project and its owner account.
- Android testing route: close heavy apps and retry the emulator, use a physical Android phone, or approve downloading a lighter system image.
- iPhone testing: an Apple Developer account (paid) for a build a friend can install, or confirmation that Expo Go for SDK 58 is available to them; and a reachable backend for them.
- Decisions on scope: whether the planning ladder, discovery flow and server push are in the first release.
- Legal: who owns the privacy policy and terms; the support and privacy contact address.
- Store accounts (Apple Developer Program, Google Play Console) and the final app name and listing text.
- Approval of the repository clean-up items listed in the pull request (stray image, tracked `.idea/` files).
