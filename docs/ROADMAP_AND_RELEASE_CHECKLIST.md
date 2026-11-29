# Roadmap and release checklist

_What remains before the app can be called complete and released. Facts about the current state come from [`PROJECT_PROGRESS.md`](PROJECT_PROGRESS.md). Effort figures are **estimates** for one developer working full time, not promises; they exclude waiting for approvals, accounts, store review and anyone else's time._

## Part 1: Phased roadmap

| Phase | Goal                                                                       |    Estimate (developer days)    | Needs from you                                                                       |
| ----- | -------------------------------------------------------------------------- | :-----------------------------: | ------------------------------------------------------------------------------------ |
| 1     | Finish the product and visual experience                                   |            12 to 16             | Scope decisions (see below)                                                          |
| 2     | Complete missing functionality, including B8 (account deletion and export) | 10 to 15 (without server push)  | Scope decisions; approval before any hosted work                                     |
| 3     | Verify the real Gemini integration                                         |             3 to 5              | Gemini API key and model name, entered locally                                       |
| 4     | Test on real Android and iOS devices                                       |             8 to 12             | A phone or healthy emulator; for iOS an Apple account and a Mac or build service     |
| 5     | Security, privacy and accessibility audit                                  |             5 to 8              | Legal/privacy owner                                                                  |
| 6     | Hosted backend rollout (dry run first)                                     |             2 to 4              | **Explicit approval**, hosted project, SMTP                                          |
| 7     | Store preparation and final release                                        | 6 to 10, plus store review time | **Explicit approval**, store accounts, listing content                               |
| Total |                                                                            |       **about 46 to 70**        | Calendar time will be longer: reviews, approvals and device availability add waiting |

**Phase 1: finish the product.** Planning-ladder screens over the existing `plan_items` table (goal → 1-year → 6-month → monthly → weekly → daily), an XP and level screen, habit detail and habits on Today, a coach conversation list and calmer streaming-style replies, onboarding re-verification (390 px, reduced motion), removal of the leftover placeholder routes, and a visual polish pass including dark mode.

**Phase 2: missing functionality.** B8 (a `delete-account` function using the admin API plus a `export-my-data` function, with Profile screens and tests), making accepted weekly-review suggestions actually influence what the coach suggests, the guided discovery conversation and SMART goal fields (if in scope), and optional server push (separate approval; adds device tokens and a scheduler).

**Phase 3: real Gemini.** Run the coach against the real API locally, build a small evaluation set (including crisis phrases in more than one language), review prompts, tune limits and cost, fix the UTC-versus-local-date issue in the coach's context, decide on streaming.

**Phase 4: real devices.** Android emulator or phone: navigation, auth deep links, sound, haptics, animations, reduced motion, reminders and permissions (including Android 13+), keyboard behaviour, edge-to-edge. iOS: the same, via a development build or TestFlight. Fix what is found; this phase loops with phases 1 and 2.

**Phase 5: audit.** Re-review every RLS policy and definer function, dependency vulnerability scan, privacy review of what reaches Gemini, TalkBack and VoiceOver passes, contrast and text scaling, performance profiling on a low-end phone.

**Phase 6: hosted rollout.** Create the hosted project; link; `db push --dry-run` shown to you; approved push; configure Auth URLs, email templates, SMTP, rate limits and CAPTCHA; set secrets; deploy the function; smoke-test; write the rollback plan.

**Phase 7: store release.** Accounts, builds, listing, screenshots, privacy forms, internal testing track, review, staged rollout.

**Critical path:** Phase 1 and 2 (feature freeze) → Phase 4 (device testing and fixes) → Phase 5 (final audit) → Phase 6 (hosted rollout) → Phase 7 (stores). Everything that needs a stable build waits for the freeze.

**Can run in parallel:** Phase 3 (needs only the key) alongside Phases 1 and 2; legal documents, store assets and accounts setup from now; hosted-project preparation and dry-run rehearsal on a throwaway project (with your approval) before the freeze; accessibility reading of designs during Phase 1; iOS and Android device testing in parallel with each other.

**Estimate risks:** device testing is the largest unknown (nothing has run on a device yet); store review can add days; legal review of sending data to Google is outside engineering.

## Part 2: Release checklist

Legend for **Your approval?**: _Yes_ = I will not do it without your explicit approval; _No_ = routine engineering work inside the approved scope.

### 1. Product and feature completion

| Item                                             | What needs to be done                                                  | Why it matters                                                           | Depends on                      | How we verify                                      | Your approval? |
| ------------------------------------------------ | ---------------------------------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------- | -------------------------------------------------- | -------------- |
| Planning ladder UI                               | Screens to create and browse 1-year, 6-month, monthly and weekly items | The product promises a long-term-to-daily plan; only the database exists | `plan_items` (done)             | Browser flow plus Jest; pgTAP already covers rules | Yes (scope)    |
| Guided discovery and SMART fields                | Question flow per life area; measurable fields on goals                | Helps people define good goals; feeds the coach                          | Coach function; new migration   | pgTAP for the migration; browser flow              | Yes (scope)    |
| Use accepted weekly-review suggestions           | Coach and plan generation read accepted adjustments                    | Otherwise accepting a suggestion has no effect                           | Coach function                  | Function test with a seeded accepted adjustment    | No             |
| XP and level screen                              | Show history, level progress, daily caps                               | Rewards need to be understandable                                        | XP ledger (done)                | Browser flow; Jest                                 | No             |
| Habit detail, Today integration, habit-task link | Calendar, edit, show due habits on Today                               | Habits currently live only on their tab                                  | Habits (done)                   | Browser flow; pgTAP if a link column is added      | No             |
| Remove placeholder routes                        | Delete `missions` and `progress` placeholders or build them            | Dead "coming soon" screens look unfinished                               | Scope decision                  | Navigation tests                                   | Yes (scope)    |
| Server push notifications (optional)             | Token storage, scheduler, sender                                       | Reminders reach phones that are off the app                              | Hosted backend; Expo push setup | Device test; function tests                        | Yes            |

### 2. UI/UX and animations

| Item                                  | What needs to be done                                                    | Why it matters                                         | Depends on      | How we verify                                     | Your approval? |
| ------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------ | --------------- | ------------------------------------------------- | -------------- |
| Dark mode review                      | Check every screen and the mood gradients in dark mode                   | Dark mode is supported but not systematically reviewed | None            | Screenshots at 390 px, light and dark             | No             |
| Onboarding re-verification            | 390 px and reduced-motion checks (requested earlier, never done)         | First impression; accessibility                        | None            | Browser run; Jest                                 | No             |
| Empty, loading and error states       | Audit every list and screen                                              | Consistency                                            | None            | Checklist per screen                              | No             |
| Animation performance on real devices | Confirm 60 fps on a mid-range phone, reduced motion honoured             | Animations are a core selling point                    | Real devices    | Profiling; manual run with "remove animations" on | No             |
| Tab icons on native                   | Decide whether the native tab bar may differ from the in-app icon family | Visual consistency                                     | Design decision | Visual review on devices                          | Yes (design)   |

### 3. AI and Gemini verification

| Item                           | What needs to be done                                                          | Why it matters                                         | Depends on        | How we verify                                                      | Your approval? |
| ------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------ | ----------------- | ------------------------------------------------------------------ | -------------- |
| Real Gemini run, locally       | Use your key and model name in a git-ignored local file                        | The coach has never spoken to the real model           | **Your key**      | `test:coach` plus manual conversations; log review for key leakage | Yes (key)      |
| Prompt and safety evaluation   | Build a fixed set of messages (including crisis phrasing in several languages) | Crisis detection is pattern-based and English-weighted | Real key          | Evaluation report; every crisis case gets the fixed reply          | No             |
| Cost and quota decision        | Confirm 40/day and 6/minute, max tokens, billing alerts                        | Prevents surprise cost and abuse                       | Real key; billing | Usage report from a test day                                       | Yes (spend)    |
| Fix date handling in the coach | Use the person's time zone for "today" and "last 7 days"                       | Off-by-one-day context for many time zones             | None              | Function tests with non-UTC users                                  | No             |
| Data-sharing disclosure        | Final wording of the privacy controls and policy                               | Opted-in data is sent to Google                        | Legal review      | Review sign-off                                                    | Yes (legal)    |

### 4. Database and backend

| Item                     | What needs to be done                                                                        | Why it matters                  | Depends on            | How we verify                      | Your approval?     |
| ------------------------ | -------------------------------------------------------------------------------------------- | ------------------------------- | --------------------- | ---------------------------------- | ------------------ |
| Migration review         | Read all 11 migrations once more end to end                                                  | They will run on real data once | None                  | Review notes; `db:test` clean      | No                 |
| Index and query review   | Check list queries and policies for scale                                                    | Performance as data grows       | Realistic data volume | `EXPLAIN` on main queries          | No                 |
| Backup and rollback plan | Document restore and the down-steps for each migration                                       | Safe rollout                    | Hosted project        | Rehearsed on a throwaway project   | Yes (hosted)       |
| Remove unused packages   | Decide on `expo-glass-effect` and `@expo/ui`; apply the 14 patch updates in one tested batch | Smaller binary, fewer surprises | Device testing        | Full test run; app runs on devices | Yes (dependencies) |

### 5. Android testing

| Item                  | What needs to be done                                                         | Why it matters                 | Depends on                                 | How we verify                         | Your approval? |
| --------------------- | ----------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------ | ------------------------------------- | -------------- |
| A working test device | Healthy emulator (enough RAM), a lighter system image, or a physical phone    | Nothing has run on Android yet | Your choice; image download needs approval | App launches and signs in on a device | Yes (download) |
| Full walkthrough      | Auth, onboarding, goals, Today, habits, check-in, coach, profile              | Finds platform-specific bugs   | Test device                                | Written checklist with screenshots    | No             |
| Native features       | Sound (silent mode), haptics, reminders (permission, Android 13+), deep links | All mocked so far              | Test device                                | Manual runs; logcat review            | No             |
| Display variations    | Small and large screens, font scale, edge-to-edge, keyboard                   | Layout bugs are common here    | Test device                                | Screenshots                           | No             |

### 6. iOS testing

| Item                      | What needs to be done                                                     | Why it matters                             | Depends on                                                         | How we verify                      | Your approval?         |
| ------------------------- | ------------------------------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------- | ---------------------- |
| A way to run on an iPhone | Expo Go (if it supports SDK 58 for your tester) or a paid-account build   | iOS has never run; no Mac or Apple account | Apple Developer Program ($99/year) for builds; a reachable backend | App launches on an iPhone          | Yes (spend, account)   |
| Full walkthrough          | Same as Android                                                           | Platform differences                       | Device                                                             | Written checklist with screenshots | No                     |
| iOS-specific checks       | Haptics fidelity, silent switch, permission prompts, safe areas, keyboard | Known differences from Android             | Device                                                             | Manual                             | No                     |
| Tester instructions       | Use the draft in `MOBILE_TESTING.md` once a path exists                   | Lets a friend help                         | Backend access for the tester                                      | Tester completes the checklist     | Yes (backend exposure) |

### 7. Security and privacy

| Item                          | What needs to be done                                  | Why it matters                | Depends on        | How we verify                                                                  | Your approval? |
| ----------------------------- | ------------------------------------------------------ | ----------------------------- | ----------------- | ------------------------------------------------------------------------------ | -------------- |
| RLS and function re-audit     | Fresh review plus a second reviewer if possible        | Isolation is the core promise | None              | Findings list; `db:test` and `test:rls`                                        | No             |
| Dependency vulnerability scan | `npm audit` and review                                 | Supply-chain risk             | None              | Report; fixes applied in a tested batch                                        | No             |
| Auth hardening                | CAPTCHA, rate limits, email enumeration, decide on MFA | Abuse prevention              | Hosted project    | `test:auth` plus manual attempts                                               | Yes (hosted)   |
| Secrets review                | Confirm no secret in Git, bundles or logs              | Prevents leaks                | Production export | Search of the production bundle for `service_role`, `sb_secret_`, key prefixes | No             |
| Privacy review of coach data  | What is sent, retention, who can see it                | Sensitive wellbeing data      | Legal             | Review sign-off                                                                | Yes (legal)    |

### 8. Account deletion and data export (B8)

| Item               | What needs to be done                                                                        | Why it matters                                                   | Depends on                   | How we verify                                              | Your approval?  |
| ------------------ | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------- | ---------------------------------------------------------- | --------------- |
| Delete my account  | **Built locally**: Edge Function with the admin API, confirmation screen in Profile, tests   | Required by app stores and privacy law; cascades remove all data | Edge Function pattern (done) | pgTAP cascade proof, end-to-end script, Jest; browser flow | Local part done |
| Export my data     | **Built locally**: function returning all the person's rows as JSON, share sheet or download | Privacy law (access and portability)                             | None                         | End-to-end script, Jest                                    | Local part done |
| Deletion on hosted | Deploy and smoke-test                                                                        | Same as above, in production                                     | Hosted rollout               | Delete a test account in production                        | Yes (hosted)    |

### 9. Performance and accessibility

| Item                         | What needs to be done                                     | Why it matters                                   | Depends on | How we verify                          | Your approval? |
| ---------------------------- | --------------------------------------------------------- | ------------------------------------------------ | ---------- | -------------------------------------- | -------------- |
| Screen reader pass           | TalkBack and VoiceOver through every flow                 | Labels exist in Jest but are untested on devices | Devices    | Checklist; fixes                       | No             |
| Text scaling and contrast    | Largest font settings, WCAG contrast of every colour pair | Readability                                      | None       | Screenshots; contrast table            | No             |
| Reduced motion on devices    | System "remove animations" setting                        | Safety and comfort                               | Devices    | Manual                                 | No             |
| Startup and list performance | Cold-start time, memory, low-end phone                    | Feel and battery                                 | Devices    | Profiling numbers recorded in the repo | No             |

### 10. Documentation and legal requirements

| Item                                     | What needs to be done                                              | Why it matters                             | Depends on    | How we verify                     | Your approval? |
| ---------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------ | ------------- | --------------------------------- | -------------- |
| Privacy policy and terms of use          | Write, review and host them; link from the app and store listing   | Required by stores and law                 | Legal owner   | Published URLs; linked in the app | Yes (legal)    |
| Medical and AI disclaimers               | Final wording in the app, listing and policy                       | The coach is not therapy or medical advice | Legal         | Review sign-off                   | Yes (legal)    |
| Support contact and data-request process | A monitored address and a process for access and deletion requests | Legal and trust                            | Your decision | Test request handled              | Yes            |
| Keep these docs current                  | Update with every milestone                                        | Maintainability                            | None          | Review in each pull request       | No             |

### 11. Hosted deployment

| Item                            | What needs to be done                                        | Why it matters                     | Depends on       | How we verify                              | Your approval? |
| ------------------------------- | ------------------------------------------------------------ | ---------------------------------- | ---------------- | ------------------------------------------ | -------------- |
| Create the hosted project       | Project, region, owner access, billing                       | There is no live backend           | Your account     | Project reachable; keys stored safely      | Yes            |
| Dry run and migration           | `db push --dry-run` reviewed, then the approved push         | Irreversible on real data          | Project; backups | Migration list matches the repository      | **Yes**        |
| Auth configuration              | URLs, templates, SMTP, rate limits, CAPTCHA                  | Auth emails and abuse protection   | Project          | `test:auth` equivalent against the project | Yes            |
| Secrets and function deployment | Set `GEMINI_API_KEY` and `GEMINI_MODEL`, deploy `coach-chat` | The coach cannot work without them | Key; project     | Smoke test; no key in logs                 | **Yes**        |
| Monitoring and alerts           | Error logging, usage and cost alerts                         | Operate safely                     | Project          | Test alert fires                           | Yes            |

### 12. Play Store and App Store preparation

| Item                         | What needs to be done                                                        | Why it matters           | Depends on            | How we verify                    | Your approval? |
| ---------------------------- | ---------------------------------------------------------------------------- | ------------------------ | --------------------- | -------------------------------- | -------------- |
| Developer accounts           | Apple Developer Program (about $99/year), Google Play Console (one-time fee) | Needed to publish        | Your identity/billing | Accounts active                  | **Yes**        |
| App identity and assets      | Final name, icon, splash, screenshots, feature graphic, descriptions         | Listing quality          | Design; legal         | Preview in each console          | Yes            |
| Production builds            | EAS project, signing, `preview` then `production` profiles                   | The real installable app | Accounts; hosted URLs | Install and run the build        | Yes            |
| Privacy and compliance forms | App Privacy details, Data Safety form, age rating, export compliance         | Store requirement        | Privacy policy        | Forms submitted without warnings | Yes            |
| Internal testing tracks      | TestFlight and Play internal testing                                         | Safe first exposure      | Builds                | Testers complete the checklist   | Yes            |

### 13. Final QA and release

| Item                          | What needs to be done                                                          | Why it matters                      | Depends on       | How we verify                                          | Your approval?    |
| ----------------------------- | ------------------------------------------------------------------------------ | ----------------------------------- | ---------------- | ------------------------------------------------------ | ----------------- |
| Full regression               | Jest, pgTAP, RLS, auth, coach checks plus device walkthrough on both platforms | Confidence before users             | All of the above | All green; checklist signed                            | No                |
| Release candidate             | Freeze, tag, build                                                             | Reproducible release                | Regression       | Tag exists; build installs                             | Yes               |
| Submission                    | Submit to both stores                                                          | Public release                      | Everything above | Review status                                          | **Yes, explicit** |
| Staged rollout and monitoring | Release gradually, watch errors and cost                                       | Limits damage if something is wrong | Monitoring       | Dashboards reviewed daily for the first week           | Yes               |
| Hand-over                     | Docs, access list, runbooks                                                    | Maintainability                     | None             | A new developer follows `DEVELOPMENT_SETUP.md` unaided | No                |
