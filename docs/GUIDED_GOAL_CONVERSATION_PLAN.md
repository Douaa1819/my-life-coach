# Guided goal conversation: implementation plan and UX flow

**Status: PLAN ONLY. Nothing here is built. Implementation starts only after the product owner approves this plan.**

## 1. Goal

Help someone who does not know how to phrase a goal to end up with a clear, realistic one, by answering a few short questions with Pebble, instead of facing an empty form. The result is an ordinary goal (the existing `goals` row) with a few optional "make it concrete" fields, plus an optional first small step.

Success looks like: a person who opens "New goal" with only a vague wish ("get fit") finishes in about three minutes with a goal they could explain to a friend, and a first step small enough to do today.

## 2. Principles (decisions already made elsewhere)

- Calm, kind, never pushy. No guilt, no streak pressure. Pebble asks, the person decides.
- **Works without AI.** The question flow is a fixed script, so it works offline-ish, costs nothing and sends nothing to Google.
- AI is an optional extra, behind the existing coach privacy switches. Nothing about the conversation goes to Gemini unless the person turned that on.
- No fake data, no pre-filled "example" answers saved as if the person said them (placeholders and suggestion chips are fine, stored only when chosen).
- Reduced motion respected; every step usable by keyboard and screen reader.
- The model (if used) can never create or change a goal by itself; only the person's explicit "Save this goal".
- Crisis wording in any free text gets the same fixed kind reply as the coach, with no model call.

## 3. UX flow

Entry: Goals tab, "New goal" shows two options (the form stays, nothing is removed):

1. **Talk it through with Pebble** (new, recommended for first goals)
2. **Quick form** (today's screen)

The conversation is one question per screen, Pebble on top, a progress dots row (7 steps, "Step 3 of 7"), **Back** always available, **Skip** on optional steps, and a close button that asks "Save for later?" if anything was typed.

| #   | Pebble asks                                                      | Answer type                                                                  | Required | Maps to                       |
| --- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------- | ----------------------------- |
| 1   | "What part of life do you want to work on?"                      | Six area cards (existing categories)                                         | yes      | `category`                    |
| 2   | "What would you like to be different?"                           | Free text (max 300) plus 3 tappable examples for the area                    | yes      | draft title                   |
| 3   | "Why does this matter to you?"                                   | Free text (max 300)                                                          | no       | `why`                         |
| 4   | "How will you know you got there?"                               | Free text, optionally a number plus unit (e.g. 5, km)                        | no       | `success_measure`             |
| 5   | "Where are you today?"                                           | Free text (max 300)                                                          | no       | `starting_point`              |
| 6   | "By when, and how much time can you give it?"                    | Horizon cards (existing four) and "minutes per day" (10, 20, 30, 60, custom) | yes      | `horizon`, daily minutes hint |
| 7   | "What might get in the way?" then "What is one tiny first step?" | Chips (no time, energy, motivation, unsure how, other) and free text         | no       | `obstacle`, first step        |

Then a **Review** screen: a short sentence Pebble builds from the answers ("In 6 months I want to run 5 km. It matters because ...") followed by the editable fields. Buttons: **Save this goal**, **Edit** (jumps to the step), **Start over**. Saving creates the goal; if a first step was given, it is offered as an ordinary task for today (person taps "Add to today", nothing is added silently). A short success moment follows (the existing celebration component, subtle).

Edge states: empty required answer (button disabled with a clear hint), very long text (counter), network failure on save (answers kept, retry), leaving mid-way (draft kept, "Continue where you left off" card on the Goals tab), second device (draft is per person and resumable if stored server-side, see decision D2).

### Optional AI step (phase 2, off by default)

On the Review screen, if the person has enabled the coach, a quiet link: "Help me phrase this better". It sends only the answers the person has already agreed to share (same rules as the coach: nothing about check-ins or notes), returns one suggested rewrite of the sentence and up to three smaller first steps as **proposals**. The person accepts, edits or ignores them. Same limits, crisis path and error codes as `coach-chat`.

## 4. Data model (new migration, local first)

Additive, nullable columns on `goals`, so existing goals and the quick form keep working:

| Column                                                 | Type                              | Notes                                                         |
| ------------------------------------------------------ | --------------------------------- | ------------------------------------------------------------- |
| `why`, `success_measure`, `starting_point`, `obstacle` | `text` null, 1 to 300, clean text | Same text checks as other free text (`private.is_clean_text`) |
| `measure_target`, `measure_unit`                       | `numeric` / `text` null           | Optional number plus unit, both or neither                    |

`discovery_answers` (already designed in `BACKEND_PLAN.md`): `id`, `user_id` (cascade), `domain`, `question_key` (from a fixed list), `answer` (max 500), `created_at`. RLS select/insert/delete own, no update. Used for the resumable draft and later for the coach context, **only if** D2 is approved.

Consequences already guarded by existing tests: the `account_deletion` pgTAP inventory test fails until any new personal table is cascading and listed in the export inventory, so the new table cannot ship without being deletable and exportable. The export function and `EXPORT_TABLES` get the new table, the export document schema version stays 1 (additive) unless D5 says otherwise.

## 5. Client structure (no code written yet)

```
src/features/goals/discovery/
  discovery.script.ts      fixed steps, question keys, copy, per-area examples (pure data)
  discovery.schema.ts      Zod: each answer, the whole draft, mapping to a goal insert
  discovery.state.ts       reducer: step, answers, back/skip, review sentence (pure, unit tested)
  discovery.api.ts         save draft, load draft, create goal from draft (supabase, RLS)
  use-discovery.ts         TanStack Query hooks
  screens/discovery-screen.tsx, discovery-review-screen.tsx
  components/question-card, step-dots, pebble-prompt
src/app/goals/discover.tsx (route, no logic)
```

Reuses: category and horizon constants, `goalSuggestions`, Pebble and motion components, the existing create-goal mutation (the final write is the same insert as the form, so XP, validation and RLS stay one path), `use-goals` cache invalidation.

## 6. Safety and privacy

- Free text is trimmed, cleaned (`cleanText`), length-limited on the client, again by the database. Crisis phrases (shared `detectCrisis`) stop the flow with the fixed reply and a way to continue or leave; nothing is stored from that message.
- Phase 1 sends no text off the device except to the person's own Supabase rows. Phase 2 follows coach sharing switches and the AI disclosure draft.
- The AI never receives internal ids and never writes; the person is always the last step.
- Answers are included in "Download my data" and removed by "Delete my account".

## 7. Delivery phases (each separately approved to start)

| Phase | Scope                                                                                          | Hosted impact                                              |
| ----- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| G1    | Migration (goals columns, optional `discovery_answers`), pgTAP, types, export/deletion updates | none (local)                                               |
| G2    | Script, schema, reducer, API, hooks, unit tests                                                | none                                                       |
| G3    | Screens, entry choice, review, draft resume, celebration, accessibility, reduced motion        | none                                                       |
| G4    | Browser verification at 390 and 1280 px, light and dark, reduced motion, keyboard; docs        | none                                                       |
| G5    | (optional) AI phrasing via a new mode of `coach-chat` or a new function, mock-tested first     | needs hosted deploy approval later; real-Gemini local test |

## 8. Tests

- Reducer: forward, back, skip, required steps, resume, review sentence for every combination of optional answers.
- Schemas: lengths, blank and whitespace-only answers, unit-without-number, unknown question key.
- Component (RNTL): each step renders, disabled until valid, back keeps answers, review edit jumps, save success and failure, crisis phrase path, draft resume.
- pgTAP: new columns' constraints, text checks, RLS isolation between two users for `discovery_answers`, delete cascade, inventory test.
- `test:account` extended: export contains the answers, deletion removes them.
- Browser: full run to a saved goal, then appears in Goals and Home with real data only; no console errors, no overflow.
- Accessibility checks: focus order, labels, contrast in both themes.

## 9. Risks

| Risk                                 | Mitigation                                                                         |
| ------------------------------------ | ---------------------------------------------------------------------------------- |
| Feels like a long form               | One question per screen, only 3 required steps, Skip everywhere, about 3 minutes   |
| Generic, unhelpful questions         | Per-area examples; wording reviewed with the owner before G3                       |
| People abandon mid-way               | Draft kept and resumable                                                           |
| AI invents or pressures              | AI optional, proposals only, tone rules from the coach prompt, person decides      |
| Sensitive health or money details    | Plain disclosure on the first screen; nothing leaves the account in phase 1        |
| Scope creep into the planning ladder | Out of scope: creating `plan_items`, milestones or schedules from the conversation |

## 10. Decisions needed from the product owner

- **D1.** Phase 1 without AI (recommended), or include the AI phrasing step from the start?
- **D2.** Keep drafts server-side in `discovery_answers` (resumable across devices, appears in export) or only on the device while the flow is open (simpler, no new table)? Recommended: server-side.
- **D3.** After a goal is saved, keep the answers (feeds the coach later, only if shared) or delete them? Recommended: keep the goal fields, delete the raw answers unless the person chooses to keep them.
- **D4.** Are the seven steps and their wording right? Which should be required?
- **D5.** Should "Talk it through" become the default path for the very first goal in onboarding, or only live on the Goals tab?
- **D6.** First-step handling: offer "Add to today" as a task (recommended) or only show it as a note on the goal?

## 11. Out of scope

Weekly planning ladder, milestones, habit creation from the conversation, push notifications, any hosted deployment, any change to account deletion or export beyond including the new data.
