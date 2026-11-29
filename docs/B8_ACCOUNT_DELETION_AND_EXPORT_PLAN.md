# B8: Account deletion and data export, implementation plan

**Status: built and tested LOCALLY on `feat/mood-visual-upgrade`. Not deployed.** Nothing here touches the hosted Supabase project; deploying the two functions and the migration is a separate approval.

## What was built (approved decisions)

- **Immediate, permanent deletion** after explicit confirmation (no grace period).
- **JSON export plus a shareable file**: `expo-sharing` (approved) and its companion `expo-file-system` (needed to write the file into the app's private cache; both are Expo SDK 58 modules supported in Expo Go). On the web the file is a browser download built in memory. The cache copy is deleted right after sharing.
- Edge Functions `supabase/functions/delete-account` and `supabase/functions/export-my-data`, pure rules in `supabase/functions/_shared/account-core.ts`, migration `20261129100000_account_export_limit.sql` (export rate-limit log only).
- Screen "Your data" (`src/features/account`, route `/account-data`, linked from Profile).
- **Re-authentication:** the person types their email and their password again; the app signs in with the password (refreshing `last_sign_in_at`) and the server accepts a deletion only if that sign-in was within 10 minutes and the typed email matches. The password goes only to the sign-in service.
- **Sessions:** all sessions are revoked (`admin.signOut(token, 'global')`), then the auth user is deleted. An already-issued access token may stay cryptographically valid for up to its expiry (about an hour) but the user no longer exists, so every call with it fails (verified: 401).
- **Tests:** pgTAP `account_deletion.test.sql` (23 assertions: inventory complete, all foreign keys cascade, two-person isolation, limiter privileges and behaviour), Jest (`account-core`, `account.api`, screen, export file, auth state), and `npm run test:account`, an end-to-end script against the local stack (24 checks).
- **Public deletion page:** `public-pages/account-deletion/index.html`, a draft, not published.

### Retention and backups (what we can and cannot promise)

- Live database: rows are removed in the same transaction as the auth user.
- **Backups:** the hosting provider keeps encrypted backups for a period that depends on the plan. Deleted data can persist there until they expire. We do not claim backups are erased instantly. `[VERIFY]` the period.
- **Google (AI coach):** text already sent to the model is governed by Google's terms and cannot be recalled by us. `[VERIFY]`
- **Legally required retention:** none known today (no payments or invoices). `[VERIFY]` with counsel, including security or abuse logs.

---

_The sections below are the original plan, kept for reference._

Why it matters: the app stores personal and wellbeing-related data (goals, mood, stress, sleep, notes, coach conversations). People must be able to take a copy and to leave completely. App stores also expect in-app account deletion for apps with sign-up. The privacy drafts in [`legal/`](legal/) currently have to say "not yet available", which should not ship.

## 1. Data inventory (what exists today)

All 18 tables hold a user id. 17 foreign keys reference `auth.users` or `public.profiles` with `on delete cascade`, so deleting the auth user already removes the rows; the plan verifies this with a test instead of assuming it.

| Table                                              | Content                                                     | Export     | Deleted by cascade |
| -------------------------------------------------- | ----------------------------------------------------------- | ---------- | ------------------ |
| `profiles`                                         | display name, time zone                                     | yes        | yes                |
| `user_preferences`                                 | onboarding answers, preferences                             | yes        | yes                |
| `goals`, `plan_items`, `tasks`                     | goals and their plan                                        | yes        | yes                |
| `habits`, `habit_checkins`                         | habits and completions                                      | yes        | yes                |
| `daily_checkins`                                   | mood emotion and score, energy, stress, sleep, effort, note | yes        | yes                |
| `weekly_reviews`, `plan_adjustments`               | review text and suggested changes                           | yes        | yes                |
| `xp_ledger`                                        | XP events                                                   | yes        | yes                |
| `xp_rules`                                         | global rules, not personal                                  | no         | n/a                |
| `notification_preferences`                         | reminder choices                                            | yes        | yes                |
| `coach_settings`                                   | what the person allows the coach to see                     | yes        | yes                |
| `coach_conversations`, `coach_messages`            | coach chat history                                          | yes        | yes                |
| `coach_usage`                                      | daily counters                                              | yes        | yes                |
| `coach_suggestions`                                | suggested actions                                           | yes        | yes                |
| Supabase Auth (`auth.users`, sessions, identities) | email, password hash, sessions                              | email only | by the admin API   |

Not stored by the server, so not covered by either feature: device-local sound/vibration preferences and local notification schedules (cleared by signing out and removing the app; the delete flow also cancels scheduled local reminders on the device).

Cannot be recalled: text already sent to Google Gemini during coach use. It is governed by Google's terms for the API plan in use. The delete screen must say so honestly. `[VERIFY]` with the plan's data terms.

## 2. Export: "Download my data"

- **Mechanism:** an Edge Function `export-my-data`, authenticated with the user's JWT (never the service role for reading; use the caller's client so RLS applies). It returns one JSON document, versioned (`"schemaVersion": 1`), containing every row from the tables marked "Export", in camelCase, with ISO dates.
- **Delivery on device:** write to the app cache and open the system share sheet (`expo-sharing` is not installed; check `npx expo install` need and ask before adding. Alternative with no new dependency: `Share.share({ message })` for small exports, with a file option only after approval).
- **Rate limit:** one export per 10 minutes per user (reuse the `coach_try_consume` pattern with a new counter, or a small `export_requests` table). Prevents abuse of a heavy query.
- **Size:** a few thousand rows at most for a normal user; stream is not needed. Cap with a clear error.
- **Not included:** other users' data (impossible by RLS), the password hash, session tokens.
- **Never logged:** function logs contain counts and timings only, never content.

## 3. Deletion: "Delete my account"

- **Mechanism:** Edge Function `delete-account`. It verifies the caller's JWT, requires a typed confirmation in the request body (the user's email) and a recent sign-in, then calls `auth.admin.deleteUser(userId)` with the service role. The cascade removes all rows. The service-role key lives only in the function environment.
- **Recent sign-in:** require the session to have been issued within 10 minutes (check `iat`/`session` claims); otherwise return `reauth_required` and the app asks the person to sign in again. Never ask for or store the password in the app beyond the normal sign-in screen.
- **UX:** Settings, "Your data" section, two clear actions: "Download my data" and "Delete my account". The delete screen lists what goes away (everything above), says it is permanent, offers to export first, says Gemini-held text cannot be recalled, and requires typing the email. Plain, calm tone; no guilt; Pebble does not guilt-trip.
- **After success:** sign out locally, clear the TanStack Query cache, cancel scheduled local notifications, remove secure-store session, return to the welcome screen.
- **Failure:** the operation is atomic at the Auth level; if the function fails, nothing is partially deleted from the client's view and the person can retry. Show a retry message, never "deleted" unless the function returned success.
- **Backups:** Supabase retains point-in-time backups for a period set by plan. The privacy policy must state that deleted data can persist in backups until they expire. `[VERIFY]` the hosted plan's retention before release.
- **Abuse and safety:** deletion is irreversible by design. No soft-delete window in v1 (keeps the promise simple). Consider a 7-day grace window later; decision for the product owner.

## 4. Tests (local)

- pgTAP: deleting a user leaves zero rows in every personal table (loop over all 17 FKs); other users' rows are untouched; `xp_rules` untouched.
- Function tests (same pure-core pattern as `coach-core.ts`): refuses without JWT, without matching email, with an old session; export contains only the caller's rows; second export within the window is rate limited; no secrets or content in logs.
- Two-user integration script against the local stack (like `try-coach.mjs`): A exports (gets only A), A deletes, B is intact, A can no longer sign in.
- Jest UI: confirm gating (button disabled until the email matches), error and reauth states, success clears cache and signs out, reduced motion respected.
- Manual: Android emulator pass; iOS code-level audit as before.

## 5. Work breakdown and estimate

| Step | Work                                                         | Estimate |
| ---- | ------------------------------------------------------------ | -------- |
| 1    | Data-inventory test (cascade proof) in pgTAP                 | 0.5 day  |
| 2    | `export-my-data` function, core, tests                       | 1 day    |
| 3    | `delete-account` function, core, tests                       | 1 day    |
| 4    | Settings "Your data" UI, confirm flow, local cleanup         | 1.5 days |
| 5    | Docs (DATABASE, TECHNICAL, SECURITY, privacy drafts updated) | 0.5 day  |
| 6    | Browser and Android verification                             | 0.5 day  |

About 5 days, all local. No new dependency expected; file-based export may want `expo-sharing` (needs approval).

## 6. Hosted rollout (not authorised, listed for planning)

Deploying both functions to the hosted project, setting nothing new except that `SUPABASE_SERVICE_ROLE_KEY` is already provided to hosted functions by the platform. No new secret. See [`HOSTED_ROLLOUT_CHECKLIST.md`](HOSTED_ROLLOUT_CHECKLIST.md). Each deployment needs your explicit approval at the time.

## 7. Decisions needed from you

1. Deletion immediate and final (recommended for v1), or a 7-day grace period?
2. Export format: JSON only (recommended), or also a readable PDF/CSV later?
3. May the file-based export add `expo-sharing`, or use the built-in share sheet with text only?
4. Should deletion also be offered on the web, outside the app (store policies often expect a web URL)? `[VERIFY]` current store requirements.

## Future tables

The planned `goal_drafts` table (guided goal conversation) must cascade on account deletion and be added to `EXPORT_TABLES` and the export; the `account_deletion` pgTAP inventory test fails until it is. See [GUIDED_GOAL_CONVERSATION_PLAN.md](GUIDED_GOAL_CONVERSATION_PLAN.md).
