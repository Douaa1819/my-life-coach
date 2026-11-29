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
