# Edge Functions

## `coach-chat`: the AI Coach

The app never talks to Gemini. It calls this function, which holds the key as a **secret**
and talks to Gemini itself. Nothing in this folder contains a key.

### Local setup (no deployment)

1. Create `supabase/functions/.env` (git-ignored) with your own values:

   ```
   GEMINI_API_KEY=<your key>
   GEMINI_MODEL=<a Gemini model name you have access to>
   ```

2. Start the local stack (`npm run db:start`) and serve the function locally:

   ```
   npx supabase functions serve coach-chat --env-file supabase/functions/.env
   ```

   The app calls `http://127.0.0.1:54321/functions/v1/coach-chat`.

For testing without a real key, set `GEMINI_API_BASE` to a local mock server that answers the
`generateContent` shape; the function otherwise uses Google's endpoint.

### Rules the function follows

- Verifies the caller's JWT, then reads data **as that person** (row level security applies).
- The coach sees goals, habits or check-in averages **only if the person turned that on**
  (`coach_settings`, all off by default). Check-in notes are never read.
- A message that suggests crisis gets a fixed, kind reply with no model call.
- Limited to 40 requests a day and 6 a minute per person (`coach_try_consume`).
- The model's answer is untrusted: the reply is trimmed, suggestions are validated field by
  field, and they are stored as proposals the person must accept.
- Errors return a stable code only (`invalid_input`, `unauthenticated`, `rate_limited`,
  `quota_exceeded`, `unavailable`); details go to the function log, never to the app.

### Not done here

Deploying is a separate, explicitly approved step (`supabase functions deploy` and
`supabase secrets set`). Nothing in this repository deploys anything.

## `export-my-data` and `delete-account`: your data, your choice (B8)

Both run locally with no secrets (`npx supabase functions serve`), then `npm run test:account`.

- **`export-my-data`**: returns one JSON document with the caller's own rows from 17 personal tables, read **as the caller** (row level security). The service role is used only for the "one export per 10 minutes" counter. The response is `Cache-Control: no-store` and nothing from it is logged. Password hashes, sessions and tokens are never included.
- **`delete-account`**: needs the caller's JWT, the typed account email, and a password sign-in within the last 10 minutes. It signs every session out, then deletes the auth user with the admin API; every personal table references `auth.users` with `on delete cascade`, so the rows go with it. Failures return only a stable code (`invalid_input`, `email_mismatch`, `reauth_required`, `unavailable`) and log no personal data.

Deploying either is a separate approval. See `docs/B8_ACCOUNT_DELETION_AND_EXPORT_PLAN.md` and `docs/HOSTED_ROLLOUT_CHECKLIST.md`.

## `goal-conversation`: the guided goal conversation (G2, local only)

A Gemini-led conversation that helps someone turn a vague wish into a goal. **Not deployed. Only a mock Gemini has been used.** Pure rules are in `_shared/discovery-core.ts`; the plan is `docs/GUIDED_GOAL_CONVERSATION_PLAN.md`.

### Environment (secrets or a local env file; never in the app)

| Variable                  |  Required  | Meaning                                                                                                |
| ------------------------- | :--------: | ------------------------------------------------------------------------------------------------------ |
| `GEMINI_API_KEY`          |    yes     | Google key. Local tests use the fake value `local-test-key-not-real` with the mock.                    |
| `GEMINI_MODEL`            |    yes     | Model name (no default). Planned for development: `gemini-3.5-flash-lite`.                             |
| `GEMINI_TIER`             |    yes     | Exactly `free_dev` or `paid_approved`. **Unset or anything else: the function refuses every request.** |
| `DISCOVERY_TEST_USER_IDS` | `free_dev` | Comma-separated ids of the owner's test accounts. The only accounts served on the Free Tier.           |
| `GEMINI_API_BASE`         |     no     | Only for the local mock (`http://host.docker.internal:9911/v1beta`).                                   |

`GEMINI_PROJECT_ID` is not used. `paid_approved` must not be set anywhere until the owner approves a paid tier.

### Run the checks locally (mock only)

```
node scripts/mock-gemini.mjs
# a local env file outside git with the values above (GEMINI_TIER=free_dev and the two test user ids printed at the top of scripts/verify-discovery.mjs)
npx supabase functions serve goal-conversation --env-file <that file>
npm run test:discovery
```

### Rules the function follows

- Verifies the JWT; the access check (tier, allow-list, test notice or consent) comes before anything else.
- Crisis wording: a fixed reply, no model call, no usage counted, nothing stored.
- Limits: 14 turns and 2 proposals per conversation, 40 AI calls a day and 6 a minute per person (`discovery_try_consume`).
- The model's answer is untrusted: grounded in the person's own words, screened for pressure and diagnosis language, one question per reply, never dates, never a first step over 10 minutes.
- Errors are stable codes (`invalid_input`, `unauthenticated`, `unavailable`, `test_notice_required`, `consent_required`, `rate_limited`, `daily_limit`, `quota_exceeded`, `turn_limit`, `proposal_limit`, `not_ready`) with a fixed kind message. Nothing personal is logged.
- It never creates a goal, plan item or task. Only the person's confirmation (`create_goal_from_draft`) does.
