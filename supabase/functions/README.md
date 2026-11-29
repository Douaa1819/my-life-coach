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
