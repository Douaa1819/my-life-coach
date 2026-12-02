# Mockup parity plan: from the current app to the approved screens

_Status: analysis and plan only. No code was changed. Based on the code on `feat/mood-visual-upgrade` and the approved mockups (private canvas "AI Coach Mockups"). Nothing here has been tested on a phone yet; Q3 is not approved. Estimates are mine and rough._

## 1. What the code does today, compared with the mockups

Legend: **Match** = the code already does what the mockup shows. **Partial** = the screen exists but differs. **Missing** = nothing exists.

### Navigation

| Item                                            | State     | Notes                                                                                                                                                                            |
| ----------------------------------------------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Five tabs: Today, Goals, Habits, Coach, Profile | **Match** | Native tabs, same labels and icons (`app-tabs.tsx`, `tab-routes.ts`). No tab is hidden.                                                                                          |
| To-do page (Today, Upcoming, Done)              | Missing   | `/missions` is a "coming soon" placeholder and nothing links to it.                                                                                                              |
| Task detail sheet                               | Missing   |                                                                                                                                                                                  |
| New goal entry with two choices                 | Missing   | "Add a goal" opens the full form directly.                                                                                                                                       |
| `/progress`                                     | Missing   | Placeholder, not linked.                                                                                                                                                         |
| Password reset route                            | **Match** | `/reset-password` exists, is open to email links whatever the session, and the access rules send a recovery session there. It only lacks the confirmation field (see section 3). |

### Screens

| Screen            | Current implementation                                                                                                                                                     | Mockup                                                                                                                                              | Gap                                                                                                               |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **Today**         | Header, focus goal card, weekly look-back card, inline task list ("Today's plan"), check-in card, other goals. If the person has no goal, only an "add a goal" invitation. | Avatar header, Pebble message, today's progress, one main action, a short "Up next" preview, link to the To-do page, discreet check-in row.         | Partial. Layout is the older, denser design. A new person with no goal never sees the plan section.               |
| **Goals**         | Title, "Add a goal" button, four scrolling status chips, goals grouped by horizon, cards with icon, title, area, horizon chip and status chip.                             | Segmented control with counts, "In focus" lead card, cards with area chip, a real progress bar only when steps exist, Resume on paused cards.       | Partial. Progress needs real data (steps linked to a goal), which no screen computes yet.                         |
| **Goal form**     | Title, notes, area cards, horizon cards, deadline typed as text (`YYYY-MM-DD`).                                                                                            | Examples and guidance, a calendar date picker restricted to the horizon.                                                                            | Partial. No date picker; deadline not limited to the horizon.                                                     |
| **Habits**        | Real screen: header with level chip, habit cards, an add form of up to six fields, an empty state with Pebble.                                                             | Summary strip, big check, flame, week dots, an add form with two questions.                                                                         | Partial. It already shows its real screen, with or without habits. The redesign is visual and the form is longer. |
| **Coach**         | Privacy panel at the top, then the conversation or starter prompts. Errors say "We couldn't open your conversation" or "Your coach can't answer right now".                | A calm "Coming soon" page while the AI is not open; Pebble and the conversation first when it opens; privacy behind a link.                         | Missing. The "coming soon" page does not exist, and the privacy panel is on the first screen.                     |
| **Profile**       | Initial in a circle, name form, reminders, sound and vibration as two switches, "Download or delete my data", sign out.                                                    | Avatar choice (Pebble, Pebble Girl), Appearance (Light, Dark, Follow my phone), one sounds and haptics control with a preview, no visible download. | Partial. Avatar, appearance choice, language, single control, and hiding the download are missing.                |
| **Onboarding**    | Ten screens and nine questions.                                                                                                                                            | Welcome, optional first name, one wish, "Here's what I understood", first step.                                                                     | Partial. Needs backend changes first (not approved).                                                              |
| **Pebble**        | Eight moods.                                                                                                                                                               | Six more moods and the butterfly variant.                                                                                                           | Missing: curious, cheer, focused, calm, surprised, caring, and Pebble Girl.                                       |
| **Design system** | Soft purple tokens, Nunito, light and dark themes following the phone.                                                                                                     | Same tokens.                                                                                                                                        | **Match.** Manual Light/Dark setting is missing.                                                                  |
| **Components**    | Card, Button, Chip, ProgressBar, SectionHeader, Pebble, AnimatedCheck, state views.                                                                                        | Plus date picker, segmented control, task row, plan row, avatar, flame badge, XP reward.                                                            | Missing: all seven.                                                                                               |

## 2. Gaps by type

**Design:** Today layout, Goals segmented control and lead card, goal form date picker and examples, Habits redesign, Profile (avatar, appearance, single sounds control), Pebble moods and Pebble Girl, seven missing components.

**Navigation:** To-do page, task detail sheet, two-choice New goal entry, Coach "coming soon", removal or replacement of the two placeholder routes.

**Backend:**

- Simplified onboarding: the save function still requires focus areas, a category, a horizon, daily minutes and a coach tone, and a first name of 1 to 50 characters. **Not approved, no change made.**
- Real goal progress needs a rule for what counts as a "step" linked to a goal.
- Language, appearance and avatar choices need somewhere to be stored (local first, or a profile column). **Not decided.**

**Authentication and email links:** see section 3.

## 3. Password reset and email links

**What the code already does.** Forgot password sends the request with a redirect to the app's `reset-password` route; the screen redeems the link (PKCE code, token hash or tokens), shows the new password form, calls `updateUser`, and signs the person in. It handles expired, invalid and offline links. The access rules and navigation guard send a recovery session to the right screen.

**Confirmed gaps.**

1. No **Confirm new password** field.
2. No approved mockup of this flow exists. One must be drawn and approved before the screen is changed.
3. No test file covers the reset screen itself (only link parsing, state and access rules).

**Why the link failed on your phone (most likely, not proven).** The app was pointed at the hosted project, whose Auth settings probably do not allow the app's `exp://` or `aicoach://` addresses, so the email link had nowhere to go.

**For local Wi-Fi tests.** Local emails build their links from the Auth service's own address, which defaults to `127.0.0.1`, unreachable from a phone. The fix is a local-only setting (`external_url` pointing at the PC's LAN address) in `supabase/config.toml`, then a restart of local Supabase. **Not approved yet.** A manual alternative: open the email on the PC and replace `127.0.0.1` by the PC's address when opening the link on the phone.

**Other checks.**

- **Finding (2026-12-02, tested locally):** in Expo Go the app's redirect address is built from the Metro address, and Auth refuses a redirect whose host is a bare IP address, even when `exp://**` or the exact IP pattern is in the allow-list. It then falls back to the site URL (`aicoach://`), which Expo Go cannot open. A host name works with the existing `exp://**` entry: start Expo with `REACT_NATIVE_PACKAGER_HOSTNAME=<PC LAN IP>.nip.io` (see docs/DEVELOPMENT_SETUP.md). This needs the phone to resolve that name; it has not been tried on a phone yet.
- PKCE needs the link opened on the phone that requested the reset.
- Production: the allow-list on the hosted project must contain the production scheme only, and a web landing page needs a domain.
- A recovery link shared in chat earlier must be treated as exposed; tests use a freshly generated link, and tokens are never logged.

## 4. Plan

Each phase ends with Jest, typecheck, lint and Prettier, then a test on the phone over Wi-Fi with Expo Go. No phase is "done" before you have tested it.

### Phase 0: connection (waiting for you)

Change `.env` yourself to the local URL and local publishable key, restart Expo (`npx expo start -c --port 8082`), create a test account. Then re-test Today, Habits, Goals Active/Paused and Coach to separate backend causes from interface causes. Estimate: half a day.

### Phase 1: password reset, Coach page, Today empty state (option A)

| Task                                                                      | Files                                                                                 | Tests                                                                                                                              | Estimate |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Password reset mockup (for approval)                                      | canvas only                                                                           | none                                                                                                                               | 0.5 day  |
| Confirm field, show/hide, validation, success, expired and invalid states | `reset-password-screen.tsx`, `auth.schema.ts`, `auth-errors.ts`, `password-field.tsx` | New screen test; schema tests (mismatch, weak, valid); expired, invalid and offline link cases; end-to-end with a fresh local link | 1.5 days |
| Local email links reachable by phone                                      | `supabase/config.toml` (local, needs your approval)                                   | Manual: request, open on phone, reset, sign in                                                                                     | 0.5 day  |
| Coach "coming soon" page, privacy behind a link                           | `coach-screen.tsx`, `coach-privacy.tsx`, `coach.schema.ts`                            | Screen test for each state (coming soon, loading, offline, error)                                                                  | 1 day    |
| Today shows the plan section with or without a goal                       | `home-screen.tsx`, `tasks-section.tsx`, `today-states.tsx`                            | Tests: no goal, goal without steps, steps, load error                                                                              | 1 day    |
| Clearer load errors (Habits, Today, Coach)                                | `habits-screen.tsx`, `data-access-error.ts`, state views                              | Tests for network, server, signed-out messages. A developer-only log of the error code is optional.                                | 0.5 day  |

Acceptance for the reset flow: request, email arrives, the link opens the app on the phone, new password and confirmation are validated, the password changes, the old one fails, the new one signs in. A used or expired link shows the "request a new link" state.

### Phase 2: core screens match the mockups

Today redesign with the To-do page and task sheet; Goals segmented control and lead card; goal form examples and date picker; Habits redesign and two-question form; Profile (appearance, single sounds control, avatar, hide download). New components: date picker, segmented control, task row, plan row, avatar. Pebble moods. Estimate: about 8 to 10 days.

### Phase 3: simplified onboarding, G3, languages (needs your approval, backend decisions)

Backend changes for onboarding (separate approval and rollback plan), the two-choice New goal entry, G3 screens, English, French and Arabic with right-to-left layout (new localization and Arabic font dependencies to approve), crash reporting, store assets. Estimate: several weeks.

## 5. Decisions needed

1. Approve Phase 1 as the next step, and the mockup for the password reset first.
2. Approve (or not) the local-only `external_url` change in `supabase/config.toml`.
3. Confirm Phase 0: you change `.env`, restart Expo, create the account, and tell me when it is done.
4. Where to store the appearance, language and avatar choices (on the phone only, or on the account).

## 6. Proposed storage for appearance, language and avatar (not implemented, no migration run)

Decision recorded: store these choices on the user account, with a local cache. This section is a proposal for approval. It belongs to Phase 2 (appearance and avatar) and Phase 3 (language).

### The proposal

Add three columns to `public.profiles`, in one small additive migration:

| Column       | Type | Allowed values            | Default  | Meaning                                |
| ------------ | ---- | ------------------------- | -------- | -------------------------------------- |
| `appearance` | text | `system`, `light`, `dark` | `system` | Follow my phone, Light or Dark         |
| `language`   | text | `en`, `fr`, `ar`, or null | null     | Null means follow the phone's language |
| `avatar`     | text | `pebble`, `pebble_girl`   | `pebble` | The original Pebble or Pebble Girl     |

- **Validation:** `CHECK` constraints on each column. No free text, no personal data.
- **Access:** extend the existing column grant: `grant update (appearance, language, avatar) on public.profiles to authenticated`. The existing "update own profile" policy keeps each person to their own row. Other columns stay ungranted.
- **Why columns and not one JSON column:** the database can enforce the allowed values, and the generated types stay precise.
- **Not stored on the account:** sounds and haptics stay on the device (they already are).

### Local cache

- The app already keeps device settings in secure storage (`src/lib/sound/preference-storage.ts`). The same pattern would hold the last known appearance, language and avatar.
- **At launch**, the cached values are used for the first screen, so there is no flash of the wrong theme or language, and they are used while signed out (welcome and sign-in).
- **After sign-in**, the account values replace the cache. A change made in Profile is saved to the account and the cache together; if the network fails, the cache keeps it and the account is updated at the next successful save.
- **Before an account exists** (language chosen on the first screen), the choice lives only in the cache and is written to the profile when the account is created.
- **Conflicts:** the last saved choice wins. Nothing else is merged.

### Migration impact and rollback

- **Impact:** additive and defaulted, so existing rows and the existing app keep working. No data migration. Applied locally first, regenerate `database.types.ts`, then the generated types and the profile schema (`profile.schema.ts`) get the three fields.
- **Rollback:** drop the three columns (only preference values are lost). On a hosted project the policy is forward-fix, with a dry run first and your approval.
- **Export and deletion:** the profile row is already part of "Download my data" and is removed with the account. The export code must be checked to confirm the new columns are included.

### Tests and acceptance

- **Database (pgTAP):** defaults apply to existing and new profiles; invalid values are rejected; a person can update only their own three columns; other columns and other people's rows are still refused; anonymous access is refused.
- **App (Jest):** the profile schema accepts the three fields; the cache is read before the account; the account overrides the cache after sign-in; a failed save keeps the cached value; switching language or appearance changes the screen without losing data.
- **Phone:** change each setting, restart the app, and confirm it is restored, signed in and signed out.

### Decisions needed

1. Approve the three columns and their allowed values.
2. Confirm `language` null (follow the phone) as the default for new accounts.
3. Confirm the last-saved-wins rule.
