# Guided goal conversation: implementation plan and UX flow

**Status: PLAN ONLY (revision 2, owner decisions D1 to D6 recorded). Nothing here is built. Implementation starts only after the product owner approves this revised plan, in particular the exact wording in section 4.**

## 1. Goal

Help someone who does not know how to phrase a goal end up with a clear, realistic one by answering a few short, kind questions with Pebble, instead of facing an empty form. The result is an ordinary goal (the existing `goals` row) with a few optional "make it concrete" fields, and an optional first small step that is added to today only if the person says so.

## 2. Decisions (approved by the product owner)

| #   | Decision                                                                                                                                                                                                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **No AI in this flow.** Fixed script, no Gemini calls. The architecture stays ready for an optional AI phrasing step later (a separate approval).                                                                          |
| D2  | **Server-side drafts** protected by RLS. The person can resume, delete or abandon a draft. A retention rule applies and drafts vanish when the account is deleted.                                                         |
| D3  | **Privacy first.** Raw answers are deleted after the goal is created. Only what the saved goal needs is kept. An explicit, explained opt-in can keep the original answers, and they can be deleted later.                  |
| D4  | Seven-step structure approved in principle. Wording, answer types, required fields and skip/edit behaviour shown below for approval before any code. Nothing sensitive or difficult may block progress. Warm, simple tone. |
| D5  | Guided discovery is the **recommended default for the first goal in onboarding**; the quick form stays clearly available and the guided flow can be skipped.                                                               |
| D6  | After saving, an optional **"Add to today"** action. A task is never created without the person's confirmation.                                                                                                            |

## 3. Principles

- Calm, kind, never pushy. No guilt, no pressure, no judgement. Pebble asks, the person decides.
- Nothing blocks progress. Only one thing is truly required: a name for the goal (a goal cannot exist without one). Everything else can be skipped, and the person can always go back and change an answer.
- No text leaves the person's own account. No Gemini, no third party, nothing logged.
- No fake data. Example chips are suggestions that are stored only if the person taps them.
- Reduced motion respected; every step works with keyboard and screen reader.
- Crisis wording in free text gets the same fixed kind reply as the coach (shared `detectCrisis`, no model call), with the choice to continue or leave.

## 4. The seven questions (exact wording for approval)

General layout of every step: Pebble at the top with a short line, the question as a heading, the answer area, then three buttons: **Continue** (primary), **Skip** (quiet text button, on every step except Step 2), **Back**. A progress line "Step 3 of 7". A close button (×) that opens "Save this for later, or leave it?" (see section 5).

A small first screen explains the flow before Step 1 and is itself skippable (see D5 in section 6):

> **Let's find your goal together**
> A few gentle questions, about three minutes. Skip anything you'd rather not answer. There are no wrong answers, and you can change everything at the end.
> Your answers stay in your account and are not sent to any AI.
> [Start] [Use the quick form instead]

### Step 1 of 7: the area

- **Pebble:** "Let's start wherever feels right."
- **Question:** "Which part of your life would you like to take care of?"
- **Answer type:** one tap on six area cards (existing categories: Health & fitness, Career, Learning, Money, Relationships, Personal growth) plus a seventh card **"Not sure yet"**.
- **Required:** no. Skipping or "Not sure yet" saves the goal under Personal growth (changeable on the review screen).
- **Skip label:** "Not sure yet" (no separate Skip button on this step).

### Step 2 of 7: the wish (the only required step)

- **Pebble:** "Big or small, it all counts."
- **Question:** "What would you like to be different? Say it in your own words."
- **Answer type:** short text (up to 120 characters, this becomes the goal's name), with three tappable example chips for the chosen area (existing `goalSuggestions`; "Not sure yet" shows general ones such as "Feel calmer", "Be more organised", "Do something just for me").
- **Helper text:** "A few words is plenty. You can reword it later."
- **Required:** yes. **Continue** stays disabled until there is at least one character, with the hint "Write a few words to continue, or pick an example." This step has no Skip because the goal needs a name. **"Use the quick form instead"** is offered here for anyone stuck.

### Step 3 of 7: why it matters

- **Pebble:** "Your reason is what keeps a goal going."
- **Question:** "Why does this matter to you? Only if you feel like sharing."
- **Answer type:** longer text (up to 300 characters), optional.
- **Helper text:** "This is just for you. It never has to be perfect."
- **Required:** no. Skip: "Skip for now".

### Step 4 of 7: how you will know

- **Pebble:** "A picture of 'done' makes the first step clearer."
- **Question:** "How will you know you're getting there? What would you notice?"
- **Answer type:** text (up to 200 characters), optional, plus an optional number and unit pair (for example 5 and "km") shown under "Want to count something?". Number and unit must be given together or not at all.
- **Helper text:** "It can be a feeling, a habit or a number. Whatever fits."
- **Required:** no. Skip: "Skip for now".

### Step 5 of 7: where you are today

- **Pebble:** "No judgement here, just a starting point."
- **Question:** "Where are you with this today?"
- **Answer type:** text (up to 300 characters), optional, plus three soft chips: "Just thinking about it", "I've tried before", "I'm already on my way".
- **Helper text:** "Every start is a good start."
- **Required:** no. Skip: "I'd rather not say".

### Step 6 of 7: timing and time

- **Pebble:** "Let's keep this realistic."
- **Question:** "When would you like to see a change, and how much time could you give it on a normal day?"
- **Answer type:** two small choices on one screen. Time frame: In 3 months, In 6 months, In a year, In 5 years (existing horizon cards; **In 6 months is preselected**). Time per day: 10, 20, 30, 60 minutes or "It varies" (**"It varies" is preselected**).
- **Helper text:** "A small amount, done often, usually beats a big push."
- **Required:** no, because both have a default. Skip keeps the defaults. The 5-years option stays available.

### Step 7 of 7: what might get in the way, and a tiny first step

- **Pebble:** "Almost there. Thinking ahead takes the pressure off."
- **Question 7a:** "Is anything likely to make this harder?" Chips (multi-select, optional): "Not enough time", "Low energy", "Hard to stay motivated", "Not sure where to start", "Other people's plans", "Something else". Optional free text (up to 200 characters) under "Want to say more?".
- **Question 7b:** "What is one tiny step you could take that takes ten minutes or less?" Text (up to 120 characters), optional, with three chips taken from area examples such as "Write down why this matters", "Put 10 minutes in my calendar", "Tell someone I trust".
- **Helper text:** "Tiny is perfect. You can do the rest later."
- **Required:** no. Skip: "Skip for now". The tiny step is only ever offered as a task after saving (D6).

### Review screen (after Step 7, or earlier via "Review now")

- **Pebble:** "Here is your goal. Change anything you like."
- Shows one warm sentence built only from what the person answered, for example: "In 6 months, I'd like to feel calmer. It matters because I want more energy for my family." Any unanswered part is simply left out (no filler text).
- Each answer is listed as a row with an **Edit** button that jumps to its step and returns here; skipped steps show "Not answered, add it" instead of a blank.
- A short, plain choice about the raw answers (D3), off by default:
  > Keep my original answers in my account (optional). Off: they are deleted as soon as the goal is saved. On: you can read or delete them any time from the goal.
- Buttons: **Save this goal** (primary), **Back**, **Start over** (asks for confirmation), **Discard** (see section 5).

### After saving (D6)

- Calm success moment (existing celebration, subtle, none under reduced motion).
- If a tiny step was written: "Would you like to add your first step to today?" with **Add to today** and **Not now**. Only a tap on **Add to today** creates a task; closing the screen creates nothing.
- Then **View my goal**.

## 5. Skipping, editing, resuming and abandoning

- **Skip** on any step except Step 2. Skipped steps can be added later from the review screen.
- **Back** keeps everything typed. **Edit** on the review screen returns there afterwards.
- **Draft saved automatically** after each step (see section 7). On the next visit a card on the Goals tab says "You have an unfinished goal. Continue where you left off" with **Continue** and **Delete draft**.
- **Close (×):** "Save this for later" (keeps the draft), "Delete what I wrote" (deletes it), "Keep going".
- **Start over** and **Discard** delete the draft after confirmation.
- Leaving offline: the answers typed on the current step are kept in memory; if the draft cannot be saved a quiet message says so and the person can retry. Nothing is lost silently.

## 6. Onboarding (D5)

The first goal step in onboarding offers the guided flow as the recommended choice, with the quick form directly below it and a "Skip for now" that moves on without a goal (as today). `docs/ONBOARDING_UX_SPEC.md` and its tests are updated in the same phase. Returning users find the same two choices under Goals, "New goal". Nothing is removed from the existing quick form.

## 7. Data, privacy, retention

New migration (local only until a hosted gate is approved). Additive and nullable, so existing goals and the quick form keep working.

**On `goals`** (the information necessary for the saved goal, all optional, 1 to 300 characters, clean text): `why`, `success_note`, `starting_point`, `obstacle`; `measure_target` and `measure_unit` (both or neither).

**New table `goal_drafts`** (one open draft per person; replaces the earlier `discovery_answers` design):

| Column                                   | Notes                                                                                                |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `id`, `user_id`                          | `user_id` references `auth.users` **on delete cascade**; unique per person while `status = 'draft'`  |
| `answers`                                | `jsonb`; a trigger accepts only the fixed question keys, with length limits and the clean-text check |
| `current_step`                           | 1 to 8                                                                                               |
| `status`                                 | `draft`, or `kept` (original answers retained after the goal was created, opt-in only)               |
| `goal_id`                                | set only when `kept`; cascades if the goal is deleted                                                |
| `created_at`, `updated_at`, `expires_at` | `expires_at` = last change + 30 days for drafts; **null for `kept`**                                 |

- **RLS:** select, insert, update, delete on own rows only; `anon` nothing. Expired drafts are hidden by the select policy and removed by cleanup.
- **Retention:** an unfinished draft expires **30 days after its last change** (proposed; owner may change). Expired drafts are purged opportunistically by a `security definer` function (own rows only) called when the app loads the draft, and the hosted plan will add a scheduled purge (documented in the rollout checklist, separate gate). Hidden-by-policy guarantees they are never shown after expiry even before the purge runs.
- **Creating the goal:** one RPC `create_goal_from_draft(draft_id, keep_answers boolean default false)` that, in a single transaction, creates the goal with the concrete fields and then **deletes the draft** (or marks it `kept` and clears `expires_at` when the person opted in). If anything fails nothing is half-saved. The final write goes through the same constraints and XP rules as the quick form.
- **Keeping answers (opt-in):** shown on the goal detail as "Your original answers" with **Delete these answers**; deleting a goal or the account removes them.
- **Account deletion and export:** `goal_drafts` cascades on account deletion, is added to the `EXPORT_TABLES` inventory and to the export, and the existing pgTAP inventory test and `test:account` are extended (the inventory test fails if the table is missing from either).
- **No AI:** no function call, no network request other than the person's own Supabase rows. Nothing about this flow is logged.
- **Future AI step (not built):** the answers shape and the review sentence builder are isolated modules, so a later, separately approved "Help me phrase this" could take the same answers as input under the coach privacy switches.

## 8. Client structure (no code written yet)

```
src/features/goals/discovery/
  discovery.script.ts      steps, question keys, exact copy, area examples (pure data)
  discovery.schema.ts      Zod: each answer, whole draft, mapping to the goal fields
  discovery.state.ts       reducer: step, answers, back/skip/edit, review sentence (pure, unit tested)
  discovery.api.ts         load/save/delete draft, create_goal_from_draft, delete kept answers
  use-discovery.ts         TanStack Query hooks (debounced autosave)
  screens/discovery-intro-screen.tsx, discovery-step-screen.tsx, discovery-review-screen.tsx
  components/question-card, step-progress, pebble-prompt, draft-card
src/app/goals/discover.tsx  (route only)
```

Reuses the category and horizon constants, Pebble and motion components, the celebration component, the existing task creation for "Add to today" (called only after the tap), and goal cache invalidation.

## 9. Delivery phases (each approved before it starts)

| Phase | Scope                                                                                                                   | Hosted impact |
| ----- | ----------------------------------------------------------------------------------------------------------------------- | ------------- |
| G1    | Migration (`goals` columns, `goal_drafts`, RPCs, purge function), pgTAP, regenerated types, export and deletion updates | none (local)  |
| G2    | Script, schema, reducer, API, hooks, unit tests                                                                         | none          |
| G3    | Screens, goal-list draft card, review, keep-answers option, "Add to today", accessibility, reduced motion               | none          |
| G4    | Onboarding integration and `ONBOARDING_UX_SPEC.md` update                                                               | none          |
| G5    | Browser verification at 390 and 1280 px, light and dark, reduced motion, keyboard; docs; report                         | none          |
| later | Optional AI phrasing, separate plan and approval; hosted deployment through the rollout gates                           | gated         |

## 10. Tests

- **Reducer:** forward, back, skip (every step except 2), edit from review and return, resume at the saved step, review sentence for every combination of optional answers, nothing invented for skipped answers.
- **Schemas:** lengths, blank and whitespace-only text, number without unit and the reverse, unknown question key, defaults (area, 6 months, "It varies").
- **Components (RNTL):** every step renders its exact copy; Continue disabled only on Step 2 when empty; Skip present everywhere else; draft card resume and delete; close dialog three outcomes; review edit; keep-answers switch off by default; save success and failure (answers kept); crisis phrase path; "Add to today" creates a task only after the tap and "Not now" creates nothing.
- **pgTAP:** column checks, answers trigger, RLS isolation between two people, expiry hiding and purge, `create_goal_from_draft` atomicity (draft gone after success, nothing saved on failure, `kept` path, cannot use another person's draft), cascade on account delete, export inventory.
- **`test:account`:** export contains drafts and kept answers; deletion removes them.
- **Browser:** full run to a saved goal and an optional task; skip-everything run (only Step 2) works; resume after reload; delete draft; light and dark, 390 and 1280 px, reduced motion; no console errors, no overflow; only real data.
- **Accessibility:** focus order, labels, contrast in both themes, large text.

## 11. Risks

| Risk                                      | Mitigation                                                                                    |
| ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| Feels like a long form                    | One question per screen, only one required answer, Skip everywhere, about three minutes       |
| Sensitive answers (health, money, family) | Nothing required, "I'd rather not say", no AI, deleted after saving unless the person opts in |
| Stale drafts pile up                      | 30-day expiry, hidden by policy, purged; scheduled purge planned for hosted (gated)           |
| Half-saved goal                           | Single transactional RPC                                                                      |
| Onboarding drop-off                       | Quick form one tap away; flow skippable                                                       |
| Scope creep                               | Out of scope below                                                                            |

## 12. Out of scope

AI phrasing, planning ladder, milestones, habit creation from the conversation, push notifications, any hosted deployment, changes to account deletion beyond including the new data.

## 13. Open items for approval of this revision

- **Wording:** are the seven questions, helper texts and example chips in section 4 right? Any question to soften, reword or remove?
- **Required fields:** only Step 2 (the goal's name). Defaults for area (Personal growth), time frame (6 months) and daily time ("It varies") when skipped. Agreed?
- **Retention:** 30 days after the last change for unfinished drafts. Agreed, or a different period?
- **Kept answers:** opt-in switch lives on the review screen and is off by default. Agreed?
- **Replaces** the earlier `discovery_answers` design with `goal_drafts` (one open draft per person, answers in one validated JSON field). Agreed?
