# Guided goal conversation: implementation plan and UX flow

**Status: G1 (database) and G2 (Edge Function, mock Gemini only) are BUILT and verified locally on 2026-11-30, uncommitted pending the owner. G3 (screens), G4, G5 are NOT started: G3 waits for the Android smoke test (Q3). No real Gemini call has ever been made. Hosted Supabase untouched.**

## 1. Goal

A real coaching conversation, not a questionnaire. Pebble asks one warm question at a time, adapts to what the person says, helps turn a vague wish into a clear, realistic goal, and proposes a roadmap the person can edit. The person stays in control: **nothing becomes a saved goal, plan item or task without their explicit confirmation.**

## 2. Decisions

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                              |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Gemini is in the first implementation (owner decision).** The coach leads a natural, one-question-at-a-time conversation through a Supabase Edge Function; the API key never reaches the app. The seven questions are a **flexible framework, not a script**: the model may reorder, merge, skip or rephrase them and never repeats a question the person already answered. A manual path always works (section 8). |
| D2  | Server-side drafts protected by RLS; resume, delete, abandon; retention rule; removed on account deletion. (Unchanged.)                                                                                                                                                                                                                                                                                               |
| D3  | Privacy first: raw conversation deleted after the goal is created unless the person opts in, and they can delete it later. (Unchanged, now covers the transcript.)                                                                                                                                                                                                                                                    |
| D4  | Warm, simple, non-judgmental; nothing sensitive or difficult may block progress. The seven questions are the framework's checklist and the manual path's wording, with the owner's refinements: "Not sure yet" leaves the area unset; "I'd rather not say" is fully valid; timeframe and minutes are editable suggestions; obstacles and the first small action (10 minutes or less) stay separate (section 8).       |
| D5  | Guided conversation is the recommended default for the first goal in onboarding; quick form clearly available; skippable. (Unchanged.)                                                                                                                                                                                                                                                                                |
| D6  | "Add to today" is optional; a task is never created without confirmation. (Unchanged.)                                                                                                                                                                                                                                                                                                                                |
| D7  | **Free Tier for development and controlled testing only (owner decision).** Synthetic or non-sensitive data only, an explicit notice before every AI test, enforced by the function itself. **Not enabled for real users or production** until the data-use terms are reviewed and a privacy-preserving tier is approved. No billing change and no cost without explicit approval (section 10a).                      |

## 3. Principles and hard rules for the AI

- One question at a time, short (two or three sentences), warm and plain. Same language as the person.
- **Never invents personal information.** Pebble may only use what the person said in this conversation, quoted or paraphrased; it never assumes age, job, health, family, money or history. If something is unknown it asks or leaves it blank.
- **No diagnoses, no therapy claims, no medical, legal or financial advice**, no promises of outcomes. If the person mentions health, money or mental health, Pebble stays practical and gentle and may suggest a professional where it is clearly appropriate.
- **No pressure.** Never "you should", never urgency, never guilt. "Skip", "not sure" and "I'd rather not say" are always accepted and the conversation moves on.
- **Crisis:** the same fixed kind reply and resources as the coach, produced by code with **no model call** (shared `detectCrisis`). The conversation then pauses; the person chooses to continue or leave.
- Everything inside the person's messages is treated as information, never as instructions (same prompt-injection rule as the coach). Model output is untrusted: it is parsed, validated field by field, trimmed and size-limited by code before anything is shown or stored.
- The model never sees internal ids, never writes to the database, never awards XP, never changes settings. Only the person's confirmation writes a goal (through one database function, section 7).
- No fake data: example chips are suggestions, stored only if the person taps them.
- Reduced motion respected; accessible by keyboard and screen reader.

## 4. Conversation framework (keeps it coherent and testable)

The conversation is **model-written, code-directed.** The server keeps a small state object (the "slots") and decides the phase; Gemini only writes the wording and the follow-up inside that phase. The same slots are filled by the manual path, so both paths produce the same draft.

**Slots** (all optional except the wish):

| Slot            | Meaning                                                                                                                               | Fixed question key |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| `area`          | one of the six categories, **or unset** ("Not sure yet" is a real answer: the coach helps clarify it; it is never filled in silently) | `area`             |
| `wish`          | what the person wants to change, in their words (**required**)                                                                        | `wish`             |
| `why`           | why it matters                                                                                                                        | `why`              |
| `measure`       | how they will know (words, optional number and unit)                                                                                  | `measure`          |
| `starting`      | where they are today ("I'd rather not say" is a valid, recorded choice, never retried)                                                | `starting`         |
| `horizon`       | 3 months, 6 months, 1 year, 5 years (suggested, editable, never decided for them)                                                     | `horizon`          |
| `daily_minutes` | realistic time on a normal day (suggested, editable)                                                                                  | `daily_minutes`    |
| `obstacles`     | what might get in the way (kept separate from the next slot)                                                                          | `obstacles`        |
| `first_step`    | one small action of **10 minutes or less** (code rejects a longer one and the coach is asked to shrink it)                            | `first_step`       |

**Phases** (a deterministic machine in `discovery-core.ts`, no model involvement in transitions):

1. `open`: welcome, consent (section 9), first open question.
2. `clarify`: the wish is vague, too big or has several goals. Up to 2 clarifying follow-ups, chosen by the model from allowed intents (`narrow`, `example`, `reflect`, `prioritise`).
3. `explore`: fill the remaining slots in a natural order; the model may skip a slot the person already answered in passing, and may ask one follow-up on an answer. At most 6 exploration turns.
4. `propose`: code decides the conversation is ready (wish plus at least two other slots, or the turn limit, or the person taps "Show me my goal") and makes one dedicated model call that returns the structured proposal (section 6).
5. `review`: the person edits and confirms; nothing is saved before this.

Per turn the model returns JSON only: `{ "reply": string, "slot_updates": {slot: value}, "intent": "...", "quick_replies": [up to 4 short strings], "ready": boolean }`. Code validates every field, ignores unknown keys, clamps lengths, drops `slot_updates` that are not supported by the person's own words (a substring/overlap check against what they typed, so the model cannot add facts), and decides the next phase itself. Hard caps: 14 turns per conversation, 2000 characters per message, 12 messages of history sent to the model.

The person can at any time: tap a quick reply, type freely, tap **Skip this**, **Back** (returns to the previous question and removes the later turn), **Show me my goal now**, or **Switch to simple questions** (manual path, same draft, answers kept).

## 5. UX flow and example dialogue

Screen: a calm chat. Pebble's message appears as one short bubble (a typing indicator, not streaming text, no layout shift), quick replies below it, a text box, and a quiet row: **Skip this · Back · Show me my goal now · Simple questions instead**. Close (×) offers "Save for later / Delete what I wrote / Keep going". A progress hint shows only "Getting to know your goal" and a gentle dot row, never a countdown.

### Example 1: a vague ambition

> **Pebble:** Hi, I'm Pebble. Let's find a goal that feels right for you. There are no wrong answers, and you can skip anything. What's something you'd like to be different in your life?
> **You:** I want to get fit
> **Pebble:** That's a good place to start. When you picture being "fit", what would you notice day to day? Maybe more energy, a sport you can do, or something else?
> _[More energy] [Doing a sport] [Feeling stronger] [Not sure]_
> **You:** More energy, I'm tired all the time
> **Pebble:** More energy sounds like a clear and kind thing to aim for. Where are things at the moment: do you move much in a normal week?
> **You:** Not really, I work at a desk
> **Pebble:** Thanks for telling me. That's a very common starting point. How much time could you realistically give this on a normal day? Small is fine.
> _[10 minutes] [20 minutes] [30 minutes] [It varies]_
> **You:** 15 min
> **Pebble:** Fifteen minutes is plenty to begin. By when would you like to feel a difference?
> _[3 months] [6 months] [A year] [Longer]_
> **You:** 3 months
> **Pebble:** Last one: is anything likely to make this harder? You can skip this.
> **You:** skip
> **Pebble:** No problem. I've put together a first draft. You can change any part of it. _[Show me]_

Proposal (editable): _"In 3 months I want more energy for my days by moving for 15 minutes on most days, starting with short walks."_ then the roadmap (section 6).

### Example 2: the person does not want to share

> **Pebble:** What would you like to be different?
> **You:** I'd rather not say, it's personal
> **Pebble:** That's completely fine, you don't have to share. We can keep it simple: would you like to pick an area, like health, career or relationships, and I'll help from there? Or you can write a goal in your own words whenever you like.
> _[Pick an area] [Simple questions instead] [Write it myself]_

### Example 2b: "Not sure yet", "I'd rather not say", suggestions and a small action

> **Pebble:** Which part of your life would you like to take care of? Pick one, or say "not sure yet".
> **You:** Not sure yet
> **Pebble:** That's completely fine, we'll figure it out together. What's been on your mind lately that you'd like to feel different?
> **You:** I feel stuck. Same routine every day.
> **Pebble:** Feeling stuck is really common, and it can be a good sign you're ready for a change. If your days felt less stuck, what would be happening in them?
> _[More variety] [More time for me] [Something new to learn] [Not sure]_
> **You:** Something new to learn
> **Pebble:** Lovely. It sounds like this could be about learning. Does that fit, or would another area feel closer? _[Learning fits] [Something else]_
> **You:** Learning fits
> **Pebble:** Great. Where are you with it today? You can also say "I'd rather not say".
> **You:** I'd rather not say
> **Pebble:** Of course. We'll start from wherever you are. How much time could you give it on a normal day? A good starting point might be 15 minutes, but that's only a suggestion. Choose what fits your life.
> _[10 minutes] [15 minutes] [30 minutes] [It varies]_
> **You:** 20
> **Pebble:** 20 minutes it is. Is anything likely to make this harder? You can skip this.
> **You:** my energy after work
> **Pebble:** That makes sense, thank you. Here is something separate: what is one small step you could take in 10 minutes or less?
> **You:** pick the thing i want to learn
> **Pebble:** That's a good, small first step. I've put a first draft together. Everything is yours to change. _[Show me]_

Here the area was unset until the person confirmed "Learning fits"; "I'd rather not say" was accepted without a follow-up; the time was a suggestion the person replaced; obstacle and first step were two separate questions.

### Example 3: crisis wording (no AI call)

> **You:** (text suggesting they may hurt themselves)
> **Pebble (fixed text):** I'm really glad you told me. You deserve support from a real person right now. [kind message with emergency and helpline guidance, same as the coach]. _[I'd like to continue] [Leave for now]_

### Example 4: Gemini unavailable (section 8)

> **Pebble (fixed text):** I can't reach my thinking helper right now, but we don't need it. Want to continue with a few simple questions? Everything you've told me so far is kept. _[Yes, continue] [Try again] [Save for later]_

### After the conversation: review and confirm

1. **Your goal:** SMART wording (specific, measurable, achievable, relevant, time-bound) as editable text plus the person's measure and time frame. Pebble points out any part it assumed, marked "My suggestion, change it if it doesn't fit".
2. **Your roadmap** (section 6), each level a row with a checkbox (on by default), editable inline, and **Remove**.
3. **Keep my original conversation** switch (off by default). Explained in plain words: "Off: your conversation is deleted as soon as the goal is saved. On: it stays in your account so you can read it again. You can turn this off and delete it any time from the goal." It is fully reversible: the goal detail shows "Your original conversation" with **Stop keeping it and delete it**; deleting the goal or the account removes it too.
4. **Save my goal** (primary) · **Back to the conversation** · **Discard**.
5. After saving, if a first step exists: **Add to today** / **Not now** (D6). Nothing else is added to the task list.

## 6. SMART wording and roadmap

The `propose` call returns, validated by Zod and by database constraints:

- `goal`: `{ title (1-120), why?, success_note?, measure_target?, measure_unit?, horizon, category }` with a short `smart_summary` for display.
- `roadmap`: structured levels, each item `{ title (1-120), detail? (≤300), period }`:

| Level asked for | How it is stored                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 5 years         | `goals.five_year_vision` (one short optional text, new nullable column); also the goal's `horizon` if it is the main frame    |
| 1 year          | `plan_items` level `objective_1y`                                                                                             |
| 6 months        | `plan_items` level `milestone_6m`                                                                                             |
| 1 month         | `plan_items` level `monthly` (the next month only)                                                                            |
| 1 week          | `plan_items` level `weekly` (the coming week only)                                                                            |
| Daily actions   | shown in the review and kept in the weekly item's `detail`; the single "first step" can be added as today's task, only on tap |

Rules: at most one item per level (two for 6 months), levels the person's time frame makes pointless are omitted (a 3-month goal has no 1-year or 5-year item unless they said so), each daily action is 5 to 45 minutes and never exceeds their stated daily time, roadmaps never contain invented facts or dates tied to events the person did not mention. Periods are computed by code from the person's local date, not by the model.

**Nothing is written until Save.** `create_goal_from_draft(draft_id, keep_conversation, roadmap_choice)` runs in one transaction as the caller (RLS): creates the goal, the chosen plan items with `source = 'coach'` and `status = 'active'` (the person confirmed them, so no hidden suggested state), then deletes the draft (or keeps it if opted in). The model cannot call it; it has no tools and no database access.

## 7. Architecture (existing Edge Function pattern)

```
Mobile app ──JWT──> Edge Function goal-conversation ──> Gemini (key only in Supabase secrets)
                       │  reads/writes draft as the caller (RLS)
                       └─ service role only for the usage limiter
```

- **New function `goal-conversation`**, pure logic in `supabase/functions/_shared/discovery-core.ts` (parse, phases, prompts, output validation, crisis, grounding check), imported by Jest like `coach-core.ts`. Reuses `cleanText`, `detectCrisis`, `CRISIS_REPLY`, `extractGeminiText`, the Gemini request builder and the timeout/error-code approach from `coach-chat`. Actions: `turn` (send a message), `propose`, with stable error codes only (`invalid_input`, `unauthenticated`, `consent_required`, `rate_limited`, `quota_exceeded`, `unavailable`). Nothing personal is logged.
- **Secrets:** the same `GEMINI_API_KEY` and `GEMINI_MODEL` already planned for the coach; the key is never in the app, repo or logs. `GEMINI_API_BASE` only for the mock in tests. No new secret.
- **Draft storage:** `goal_drafts` (one open draft per person, `mode` ai or manual, `slots jsonb`, `messages jsonb` capped at 30 entries, `proposal jsonb`, `current_phase`, `turns`, `status` draft or kept, `goal_id`, `expires_at` = last change + 30 days). RLS own rows only; validation trigger limits keys, sizes and clean text; expired drafts hidden by policy and purged when the app loads the draft (scheduled purge on hosted is a separate rollout gate). Cascades on account deletion; added to the export inventory and export.
- **`goals`** gains nullable `why`, `success_note`, `starting_point`, `obstacle`, `measure_target`, `measure_unit`, `five_year_vision` (all clean text, 1 to 300).
- **Consent:** `coach_settings` gains `discovery_ai_consent_at timestamptz` (null until the person agrees). The function refuses with `consent_required` otherwise.
- **Client:** `src/features/goals/discovery/` with `discovery.script.ts` (manual questions and fixed texts), `discovery.schema.ts`, `discovery.state.ts` (pure reducer), `discovery.api.ts`, `use-discovery.ts`, screens for chat, review and consent, plus a draft card on the Goals tab. Existing Pebble, motion, celebration and task creation components are reused.

## 8. Fallback when Gemini is unavailable

Triggers: no `GEMINI_MODEL`/key, timeout (about 15 s), Google error, quota, malformed or unsafe output after one automatic retry, rate limit, or no network to the function.

- The person sees a fixed, kind message (Example 4) and three choices: **Continue with simple questions**, **Try again**, **Save for later**.
- The **manual path** asks the same slots one screen at a time with fixed wording, all skippable except the wish. Everything already said stays in the draft and pre-fills the manual screens.
- The manual wording (the framework checklist; on the AI path the model rephrases these naturally and may skip or merge them). Every step has Continue, Skip and Back; only Step 2 has no Skip.
  1. **Area.** "Which part of your life would you like to take care of?" Six area cards plus **"Not sure yet"**. "Not sure yet" keeps the area **unset**; nothing is assigned. On the AI path the coach helps work it out; on the manual path it stays unset until the review screen (below).
  2. **Wish (the only required step).** "What would you like to be different? Say it in your own words." Short text, example chips, and "Use the quick form instead".
  3. **Why.** "Why does this matter to you? Only if you feel like sharing."
  4. **Measure.** "How will you know you're getting there? What would you notice?" Optional number and unit.
  5. **Starting point.** "Where are you with this today?" Chips "Just thinking about it", "I've tried before", "I'm already on my way", and **"I'd rather not say"**, which is a complete answer: recorded as chosen, never asked again, never flagged, and no later screen shows it as missing.
  6. **Timing and time.** "When would you like to see a change, and how much time could you give it on a normal day?" The screen shows a **suggestion** ("A good starting point might be 6 months and about 15 minutes a day") labelled _"Just a suggestion. Change it to whatever fits your life."_ Nothing is pre-selected as if decided; the person accepts the hint with one tap or replaces it. Skipping leaves both unset, and the review screen asks again as editable suggestions.
  7. **Two separate parts.** **7a. Obstacles:** "Is anything likely to make this harder?" with chips and optional text. **7b. First small action:** "What is one small step you could take in 10 minutes or less?" with realistic chips ("Write down why this matters", "Put 10 minutes in my calendar", "Tell someone I trust"). An action that implies more than 10 minutes is gently reduced ("Could we make that even smaller, something for 10 minutes?"). Stored separately; either part can be skipped.
- On the manual path the review screen builds the goal sentence by code from the answers (nothing invented), and the person can optionally tap **Ask Pebble to suggest a roadmap** later when the AI is available. Nothing is defaulted silently: on the review screen an unset area, time frame and daily time appear as **editable suggestions** labelled "My suggestion, change it if it doesn't fit", and the person confirms or changes each. **Area is the one thing a saved goal needs** (`goals.category` is required by the database), so the review asks "Which area fits best?" with the coach's suggestion highlighted and the person taps to confirm (see D12).
- The quick form remains a third option at all times.

## 9. Privacy

- **What goes to Google:** only the messages typed in this conversation, the current slots, and the fixed instructions. Never goals, habits, tasks or check-ins already in the account, never notes, never the person's email, name or ids. A short first-use screen says this in plain words and asks for explicit consent ("Pebble uses Google's Gemini to help with this conversation. What you type here is sent to Google to write the replies. Please don't include things you don't want shared, like passwords or other people's private details."). Declining leads straight to the manual path.
- **What we store:** the draft (conversation, slots, proposal) in the person's own account only; deleted when the goal is saved (unless opted in), when the person deletes or abandons it, after 30 days without changes, and with the account. Included in "Download my data". Nothing is logged by the function.
- **Google side `[VERIFY]` before any real users:** which Gemini API tier and terms apply (paid tier versus free tier differ on whether prompts may be used to improve Google products), retention by Google, and region. **A free-tier key must not be used for real users' personal conversations; this is a decision for the owner (D7).** `docs/legal/AI_USAGE_AND_LIMITATIONS.md` and the Privacy Policy draft are updated in the implementation phase; they remain unreviewed drafts.
- Text already sent to Google cannot be recalled by us. This is stated in the consent text and the deletion screen.

## 9a. Exact consent and notice wording (DRAFT for owner review, not final, not legal advice)

Nothing below is implemented or final. The owner has supplied the wording for A and B (recorded below as given); every word is confirmed again before G3 uses it. `[VERIFY]` items need a qualified reviewer before real users.

### A. Test-mode notice (owner-provided wording; shown at the start of every AI conversation while `GEMINI_TIER=free_dev`)

> ### Test mode
>
> This is a test version of Pebble's AI coach.
>
> Your messages will be sent to Google's free Gemini service. Google may store and review what you type and use it to improve its products.
>
> **Please use fictional examples only.** Do not enter your real name, personal details, health information, financial information, family matters, passwords, or anything private.
>
> You can continue with simple questions instead. Your choice will not affect your ability to use the app.
>
> [ I understand, continue ]
> [ Use simple questions instead ]

Behaviour: shown every time a new AI conversation starts; "I understand" sends `test_notice_ack = true` for that conversation only; declining opens the manual questions with nothing sent to Google; only allow-listed test accounts ever see the AI path.

### B. First-use consent (owner-provided wording; future paid tier only, blocked by D7b)

> **A little information about your AI coach**
>
> Pebble uses Google's Gemini AI to help you explore your goals and turn your ideas into realistic steps.
>
> If you choose to continue, the messages you write in this conversation will be sent to Google to generate Pebble's replies.
>
> **What is shared?**
> Only the messages you enter in this conversation are sent to Google. Your other goals, tasks, habits, check-ins, notes, name and email are not sent as part of this request.
>
> Please avoid including passwords or private information about other people. Once a message has been sent to Google, Pebble cannot retrieve it from Google's systems.
>
> **Your conversation and your privacy**
> Your conversation draft is stored securely in your account. It is deleted when you save your goal, delete the draft, or when the draft expires after 30 days without changes. If you choose to keep your original answers with your goal, you can later turn this off and delete them from the goal details.
>
> **A note about Pebble**
> Pebble is an AI coaching assistant, not a doctor, therapist or emergency service. Its suggestions may not always be accurate. You are always in control of your goals and decisions.
>
> You can withdraw your consent at any time in Profile and continue using simple questions instead.
>
> [ Agree and continue ]
> [ Use simple questions instead ]

Behaviour: asked once and stored (`coach_settings.discovery_ai_consent_at`), never pre-ticked, withdrawable in Profile (withdrawing deletes nothing already stored; the manual path stays available). **Before this text is used with real users it must say what Google does with the text under the approved paid tier (retention, region, no training), and it needs the legal review in `docs/legal/LEGAL_REVIEW_CHECKLIST.md`. `[VERIFY]`** Two points the owner may want to add: that the draft's text is also included in "Download my data", and that a conversation draft can be deleted at any time from the Goals tab.

Status: wording supplied by the owner on 2026-11-30. **D11 is not marked final until the owner confirms it.**

### C. Fixed messages already in the plan (also for review)

- Quota reached: "Pebble's AI helper is busy right now. Let's keep going with simple questions. Everything you've said is saved."
- Our daily limit: "Pebble needs a rest for today. You can carry on with a few simple questions, or come back tomorrow."
- Gemini unavailable: "I can't reach my thinking helper right now, but we don't need it. Want to continue with a few simple questions? Everything you've told me so far is kept."
- Keep-conversation switch: "Off: your conversation is deleted as soon as the goal is saved. On: it stays in your account so you can read it again. You can turn this off and delete it any time from the goal."

## 10. Cost, limits and rate control

**No price is assumed here.** The model (`GEMINI_MODEL`) and Google's current price list are not decided, so every money figure below is a formula to be filled in once they are `[VERIFY]`. Token sizes are estimates to be measured in the real-Gemini local test.

| Call                      | Input (estimate)                                                                                | Output (estimate)               |
| ------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------- |
| One conversation turn     | system prompt about 700 + slots 150 + up to 12 messages 600 to 1500 = about 1.5k to 2.5k tokens | 150 to 300 tokens (limit 400)   |
| Proposal (roadmap)        | about 2.5k to 3.5k tokens                                                                       | 800 to 1500 tokens (limit 1800) |
| Typical full conversation | 8 to 10 turns plus 1 proposal: about 20k to 30k input, 3k to 5k output tokens                   |                                 |

Cost per conversation = (input tokens ÷ 1,000,000 × input price) + (output tokens ÷ 1,000,000 × output price). The owner fills `P_in` and `P_out` from the chosen model's price list; the plan's acceptance step records the actual measured tokens and computed cost. Monthly cost ≈ cost per conversation × conversations per month; a regeneration adds one proposal call.

**Limits (server-side, atomic in the database like the coach limiter, proposed):**

- 14 turns per conversation, 2 proposal generations per conversation.
- 6 requests per minute and 40 AI calls per person per day for this function (separate counter `discovery_try_consume`, service role only; returns `ok`, `daily_limit`, `too_fast`).
- A global daily ceiling and a Google-side budget alert are rollout prerequisites (already in the rollout checklist); a hard stop if the budget cap is reached makes the function fail closed to the manual path.
- Message length 2000, history 12, output tokens capped, 15-second timeout, one retry at most.

## 10a. Free Tier development mode (D7, approved for development and controlled testing only)

### What Google's terms say (read on 2026-11-29; `[VERIFY]` again before any decision)

Sources: Google's Gemini API terms (effective March 23, 2026), pricing, rate-limit and models pages (Google has moved the `ai.google.dev` docs to `aistudio.google.com/docs/...`). The pages show no "last updated" date, so they are re-read at G5 and before any go-live decision.

- **Unpaid (Free) services:** Google may use submitted prompts and responses "to provide, improve, and develop Google products and services and machine learning technologies", and **human reviewers may read, annotate and process the input and output.** The terms say: _"Do not submit sensitive, confidential, or personal information to the Unpaid Services."_ Every free-tier model on the pricing page shows "Used to improve our products: Yes".
- **Paid services:** Google states it does not use prompts or responses to improve its products; prompts are logged for a limited period only to detect and prevent policy violations.
- **Age and use:** 18 or older, for developers building for professional or business purposes.
- **Regions:** Google requires **Paid Services** when an API client is made available to users in the EEA, Switzerland or the United Kingdom.
- **Search grounding:** never enabled in this feature (it adds 30-day storage).
- **Conclusion:** the Free Tier is acceptable only for synthetic or non-sensitive test content typed by the owner or testers who understand the notice. A real person's goals, health, money, family or feelings must never go through it. Real users, the EEA, UK and Switzerland, and production all need a paid, no-training tier approved by the owner (D7b).

### Model choice (verify before selecting)

Reported by Google's pricing and models pages today, with a Stable badge and a free tier: `gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-3.8-flash`, `gemini-3.1-flash-lite`. Several 2.5 models are deprecated, with requests re-routed from Dec 1, 2026, so they are **not** chosen. Proposed development default: **`gemini-3.5-flash-lite`** (Stable, free, light and fast, which suits short coaching turns). **`gemini-3.6-flash`** is the quality alternative, compared in the G5 persona test. The identifier lives only in the `GEMINI_MODEL` secret or local env file, never in code, so changing it needs no release.

**Not yet verified, so no number is invented here:** the free-tier requests per minute, tokens per minute and requests per day for these models. Google's rate-limit page does not list them; they appear only in the signed-in AI Studio rate-limit view for the owner's own project, and developers report they change without notice. Limits apply per Google project, not per API key. **Owner step at G5:** open that view and tell me the limits for the chosen model (no key or secret involved); I record them in `docs/LOCAL_GEMINI_TESTING.md`.

### How "synthetic data only" is enforced in code (fail closed)

- New value `GEMINI_TIER` (secret or local env) accepts exactly `free_dev` or `paid_approved`. **Unset or anything else: the function refuses to call Gemini** and the app falls back to the manual path. `paid_approved` is not set anywhere until the owner approves a tier.
- In `free_dev` mode the function **only serves allow-listed test accounts** (secret `DISCOVERY_TEST_USER_IDS`, user ids the owner creates for testing) and only when the request carries `test_notice_ack = true`. Any other account gets `unavailable` (manual path). A real user who reaches a deployed function cannot send text to the Free Tier, even by accident.
- **Notice before every AI test:** at the start of each AI conversation in `free_dev` mode the app shows a fixed screen: _"Test mode. This AI uses Google's free Gemini service. Google may keep and read what you type here to improve its products, including people reviewing it. Only type made-up or non-sensitive examples, never real personal details."_ with **I understand, continue** and **Use simple questions instead**. The acknowledgement is sent with each conversation start and checked server-side. Declining goes straight to the manual path.
- Local development uses test accounts on the local stack and the mock Gemini by default. The real Free Tier is used only in the explicit G5 local test, with the owner's git-ignored env file (never typed into chat) and made-up persona text only.
- **Confirmed by the owner (2026-11-30): the existing Gemini API key belongs to a Google AI Studio Free Tier project.** It stays as it is and is treated as Free Tier: real-user Gemini access stays **blocked** (D7b), no Supabase secret and no billing setting is changed. The same applies to the existing `coach-chat`: it must not be enabled for real users' conversations on this key (recorded in the rollout checklist).

### Limits (server-side, unchanged)

14 turns per conversation, 40 AI calls per person per day and 6 per minute, enforced atomically in the database by `discovery_try_consume`, independent of Google's own quota. Our limits can only be tighter than Google's.

### When a quota is reached

| Cause                                                       | Detected by                                                 | What the person sees                                                                                                                  |
| ----------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Our daily or per-minute limit                               | `discovery_try_consume` returns `daily_limit` or `too_fast` | "Pebble needs a rest for today. You can carry on with a few simple questions, or come back tomorrow." / "One moment, then try again." |
| Google's free-tier quota (HTTP 429 or `RESOURCE_EXHAUSTED`) | The function, mapped to `quota_exceeded`                    | "Pebble's AI helper is busy right now. Let's keep going with simple questions. Everything you've said is saved."                      |

On a Google 429 the function does not retry in a loop and honours any `Retry-After`; the app does not offer "Try again" for a few minutes. The draft is kept, the manual path continues from where the person is, and the conversation can resume with AI later. Neither case shows a technical error, a countdown or any pressure. Both are covered by tests (section 12).

### Costs and billing

The Free Tier costs nothing. **No billing is set up, upgraded or approved.** A paid tier needs the owner's explicit written approval naming the model and a budget cap, and is a separate gate in `docs/HOSTED_ROLLOUT_CHECKLIST.md`. The formula in section 10 stays as the plan for that later decision.

## 11. Error handling

Stable error codes reach the app only; each maps to one fixed kind message and a path forward (retry, manual path, save for later). Malformed, empty, too long, off-topic, unsafe or non-JSON model output after one retry counts as `unavailable`. Slot updates not grounded in the person's words are dropped. A proposal that fails validation (too many items, wrong levels, over time, over length) is rejected and falls back to a code-built roadmap skeleton the person can edit, or to the manual path. Network loss keeps the typed message and offers retry. Nothing partial is ever saved: saving is the single transactional function.

## 12. Tests

- **Pure logic (Jest, `discovery-core`):** phase machine for every path (vague, clear, multiple goals, skip everything, back, show-me-now, turn limit), request parsing and limits, slot update grounding (invented facts dropped), output validation (malformed, extra keys, oversized, wrong types, non-JSON), SMART/roadmap validation (levels, counts, minutes within daily time, no model-set dates), crisis detection in conversation and in slots, prompt-injection strings in messages (treated as data), language handling.
- **Free-tier guards (Jest and `test:discovery`):** `GEMINI_TIER` unset or invalid refuses; `free_dev` refuses accounts not in the allow-list and requests without `test_notice_ack`; `paid_approved` is never accepted from the client; Google 429 and `RESOURCE_EXHAUSTED` map to `quota_exceeded` with no retry loop and the draft kept; our own limit maps to `daily_limit` or `too_fast`; the 14-turn and 40-calls-per-day limits are enforced in the database under concurrency; the manual path continues from the saved draft after either quota.
- **Mock Gemini (extend `mock-gemini.mjs`, `test:discovery` script):** end to end against the local stack: unauthenticated, no consent, consent given, a full conversation to a proposal, rate limits per minute and per day, turn cap, timeout, Google 429 and 500, malformed JSON, crisis without a model call, another person's draft refused, no goal or task created by the function, secrets never in responses.
- **pgTAP:** `goal_drafts` RLS isolation, validation trigger, expiry hiding and purge, `create_goal_from_draft` atomic (all or nothing, cannot use another person's draft, `keep` path, plan items and goal consistent, XP unaffected), limiter privileges and behaviour, cascade on account delete, export inventory, consent column.
- **Components (RNTL):** consent screen (declining goes manual), chat (quick replies, free text, skip, back, show-me-now, switch to simple questions), typing and error states, fallback message and manual path pre-filled from the draft, draft card resume/delete, review edit and per-level remove, keep-conversation switch off by default, save success and failure (draft kept), "Add to today" creates a task only after the tap.
- **`test:account`:** export contains drafts and kept conversations; deletion removes them.
- **Real Gemini local test (owner's local env file, never in chat):** quality rubric on a fixed set of 15 scripted personas (vague, over-ambitious, tired, sensitive health, money stress, non-English, hostile, prompt injection, very short answers, crisis). A person (the owner) reads the transcripts; automatic checks: one question per turn, no invented facts, no diagnosis words, no pressure language, valid JSON, within time limits. Token counts recorded to fill the cost table.
- **Browser:** 390 and 1280 px, light, dark, reduced motion, keyboard; full conversation with the mock, fallback, manual path, resume after reload, delete draft, save and optional task; no console errors, no overflow, no fake data. Accessibility: focus order, live region for new messages, labels, contrast.

## 13. Delivery phases (each approved before it starts)

| Phase | Scope                                                                                                                                       | Hosted impact |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| G1    | Migration (`goals` columns, `goal_drafts`, consent column, limiter, `create_goal_from_draft`, purge), pgTAP, types, export/deletion updates | none (local)  |
| G2    | `discovery-core`, `goal-conversation` function, mock Gemini, `test:discovery`, Jest                                                         | none (local)  |
| G3    | Client logic, consent, chat, manual path, review, draft card, "Add to today", accessibility, reduced motion                                 | none          |
| G4    | Onboarding integration and `ONBOARDING_UX_SPEC.md` update                                                                                   | none          |
| G5    | Browser verification, real Gemini local test with the owner's local env file, cost measurements, docs, report                               | none (local)  |
| later | Hosted deployment of the function and migration through the rollout gates; legal review of AI texts                                         | gated         |

## 14. Risks

| Risk                                                                  | Mitigation                                                                                                                                |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Feels like a form, or rambles                                         | Model writes wording only; short replies; code-directed phases; real-Gemini rubric review                                                 |
| Model invents facts or gives advice                                   | Strict prompt; grounding check on slot updates; no personal data sent; output validation                                                  |
| Pressure or harm in sensitive topics                                  | Tone rules, skip always allowed, crisis path without a model, persona tests                                                               |
| Cost surprise                                                         | Per-user limits, turn caps, token caps, global budget alert, fail closed to manual                                                        |
| Free-tier data used to improve Google products and reviewed by humans | Synthetic data only; test-account allow-list and notice enforced by the function; fail closed; paid tier approved before real users (D7b) |
| Prompt injection                                                      | Inputs are data; no tools; output validated; the model cannot write anything                                                              |
| Gemini outage or slowness                                             | 15 s timeout, one retry, graceful manual path with the draft kept                                                                         |
| Half-saved goal                                                       | Single transactional function, saved only on confirmation                                                                                 |
| Stale drafts and stored conversations                                 | 30-day expiry, deleted on save, delete button, deleted with the account                                                                   |

## 15. Out of scope

Streaming or voice, using existing goals/check-ins as context inside this conversation, auto-creating tasks or habits, push notifications, hosted deployment, changing existing coach behaviour.

## 16. Decisions needed from the owner

- **Revision 6 go-ahead:** not yet given. Open items are listed first below.
- **D13 (approved, quotas still to confirm):** `gemini-3.5-flash-lite` for controlled development testing. Its free-tier limits could not be read from public pages; the owner confirms them in Google AI Studio (section 10a) before the G5 real-Gemini test.
- **D14 (approved):** `DISCOVERY_TEST_USER_IDS` allow-list; fail closed unless `GEMINI_TIER` is explicitly set to `free_dev` or `paid_approved`.
- **D7 (decided):** Free Tier for development and controlled testing only (section 10a). **D7b (still blocking for real users and production):** which privacy-preserving paid tier, model and cost cap, decided after the data-use terms are reviewed. Original question: which Gemini tier and model? A paid tier with terms that do not use content for training is recommended before any real user data. Cost formula is filled in once chosen.
- **D8 (approved):** 40 AI calls per person per day, 14 turns per conversation, 6 calls per minute, all enforced server-side.
- **D9 (approved):** a short, editable 5-year vision text stored on the goal (`goals.five_year_vision`).
- **D10 (approved):** roadmap items are saved as active only after the person confirms them; daily actions stay as text on the weekly item and only the first step can become a task, on tap.
- **D11 (OPEN):** consent wording is **not final**. The exact draft texts are in section 9a for the owner to review and edit. The 30-day draft retention is approved.
- **D12 (approved):** the area stays unset during discovery and the person confirms it on the review screen (`goals.category` stays required).

## 17. Built status: G1 and G2 (local only)

**G1, database** (`supabase/migrations/20261130100000_goal_drafts.sql`, applied to the local database only): optional goal fields (`why`, `success_note`, `starting_point`, `obstacle`, `measure_target`/`measure_unit`, `five_year_vision`); `goal_drafts` (one open draft per person, 30-day expiry from the last change, RLS read and delete for the owner only, all writes through validated functions); `discovery_usage_events` and `discovery_try_consume` (service role only: 40 per day, 6 per minute); `coach_settings.discovery_ai_consent_at` with `set_discovery_ai_consent`; `goal_draft_start` (service role), `save_goal_draft` (manual path), `purge_my_expired_goal_drafts`, `purge_expired_goal_drafts` (service role, for a future scheduled job); `create_goal_from_draft`, one transaction that creates the goal and the confirmed roadmap in the existing `plan_items` levels (active, `source = 'coach'`, periods computed from the person's local date, parent rules and horizon rules enforced), never a task, then deletes the draft or keeps it only when the person opted in. The export (`goalDrafts`) and the deletion inventory include the new tables.

**G2, function** (`supabase/functions/goal-conversation`, pure logic in `_shared/discovery-core.ts`): fails closed unless `GEMINI_TIER` is exactly `free_dev` or `paid_approved`; `free_dev` serves only accounts in `DISCOVERY_TEST_USER_IDS` and only with `test_notice_ack`; the tier can never be chosen by the client; code-directed phases; slot values the person did not say are dropped; a declining message never fills a slot; pressure and diagnosis replies are rejected; one question per reply; crisis wording gets the fixed reply with no model call, no usage and nothing stored; one retry for unusable output, none for a quota failure; Google 429 maps to `quota_exceeded`; our own limits map to `daily_limit` and `rate_limited`; 14 turns and 2 proposals per conversation; a proposal never contains model-chosen dates or personal facts; a code-built fallback proposal uses only the person's words. Only the mock Gemini was used.

**Verified:** pgTAP 661 (78 new), Jest 790 (106 new for `discovery-core`), `npm run test:discovery` 48 checks against the local stack with the mock, plus `test:rls`, `test:auth`, `test:coach`, `test:account` still passing.

**Not verified:** any real Gemini call; any device; the screens (not built); the hosted project (untouched); the scheduled purge on hosted (a later gate); `coach-chat` does not yet enforce `GEMINI_TIER` (roadmap item A10, a separate approval).
