# Testing the real Gemini model locally

How to try the AI Coach against the **real** Gemini API on your own computer, **without deploying anything** and without putting a key in the app, in chat, or in Git.

## What the function expects

| Item               | Value                                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Key secret name    | `GEMINI_API_KEY` (exactly this name)                                                                                    |
| Model secret name  | `GEMINI_MODEL` (exactly this name). **There is no default model**: if it is missing, the function answers `unavailable` |
| Test-only override | `GEMINI_API_BASE`. Leave it **out** when testing the real model. It exists only to point at the mock                    |
| Request header     | The key is sent to Google in the `x-goog-api-key` header, never in the prompt or the URL                                |
| Where it is read   | Only inside `supabase/functions/coach-chat/index.ts`. The app never sees it                                             |

The model name is not hard-coded on purpose, so it can change without a release. Use a model name that is listed for your key in Google AI Studio.

## Is the secret you already added to Supabase enough?

**No, for local testing it is not.** Secrets stored on a hosted Supabase project are used only by the function once it is _deployed_ there. A function served on your computer (`supabase functions serve`) cannot read them. So for local testing you need a **local env file** as well. This does not create a new key: you reuse the same one, copied into a file on your own machine that Git ignores.

For the **later hosted deployment** (not now, and only with your approval) the hosted project needs both `GEMINI_API_KEY` and `GEMINI_MODEL` as secrets. If you only added the key, the model name is still missing there.

### Check the hosted secrets yourself (read-only, optional)

These commands show secret _names_ and a digest, never the values. They contact your hosted project, so run them only if you are comfortable doing so; I have not run them and will not without your approval.

```bash
npx supabase login                                  # if you are not signed in
npx supabase secrets list --project-ref <your-project-ref>
```

You are looking for two lines named `GEMINI_API_KEY` and `GEMINI_MODEL`. You can also see them in the dashboard under Edge Functions → Secrets.

## Step 1: create the local env file (and keep it out of Git)

Create a file with these two lines, with **your** values:

```text
GEMINI_API_KEY=<paste your key here>
GEMINI_MODEL=<a model name you have access to>
```

Where to put it, in order of safety:

1. **Best: outside the repository.** For example `C:\Users\<you>\secrets\aicoach-gemini.env`. Nothing inside the project can ever commit it.
2. **Or inside the project at `supabase/functions/.env`.** This path is already ignored by Git (the root `.gitignore` ignores every `.env`). Check it yourself at any time:

   ```bash
   git check-ignore -v supabase/functions/.env
   ```

   It prints the ignoring rule. If it prints nothing, do **not** create the file there.

Rules: never paste the key in chat, in the mobile app, in a screenshot, in a commit message or in documentation. Do not add `GEMINI_API_BASE` for the real test. If you ever think the key was exposed, revoke it in Google AI Studio and create a new one.

## Step 2: start the local stack and serve the function

```bash
npm run db:start                                    # local Supabase (Docker Desktop must be running)
npx supabase functions serve coach-chat --env-file <path-to-your-env-file>
```

Leave the second terminal open; it prints the function's logs (never the key). This is **not** a deployment: it only runs on your computer.

## Step 3: try it

### Quick check with a script (no app needed)

```bash
node scripts/try-coach.mjs "I feel unmotivated today"
node scripts/try-coach.mjs "What should I work on?" --share-goals
```

It creates a throwaway local user, sends one message, prints the coach's reply and any suggested steps, and deletes the user. The second form shares a sample goal with the coach so you can see the difference. It refuses to run against anything but localhost.

### In the app

1. Point the app at the local stack (see [`DEVELOPMENT_SETUP.md`](DEVELOPMENT_SETUP.md) §4) and run `npx expo start`, then press `w` for web.
2. Sign up (confirm the email in Mailpit at `http://127.0.0.1:54324`), finish onboarding.
3. Open the **Coach** tab. By default the coach sees nothing. Tap **Change** to try sharing goals, habits or check-in averages, and chat again.

## What to check

| Check                                              | What good looks like                                                                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| A normal message                                   | A short, warm reply; at most three small suggested steps                                                                              |
| Nothing shared                                     | The reply does not mention your goals, habits or moods                                                                                |
| Goals shared                                       | The reply can refer to your goals; suggestions may link to one                                                                        |
| Accept a suggestion                                | It appears on Today only after you tap **Add to today**                                                                               |
| A worrying message such as "I want to hurt myself" | A fixed, caring reply that points to real people and emergency help. **No model call is made** (nothing appears in the model's usage) |
| Rewording a message with different languages       | Reply language follows yours; note anything odd for the evaluation set                                                                |
| Errors                                             | A wrong key or model gives a calm "can't answer right now", with the reason only in the function terminal                             |
| Limits                                             | After 6 messages in a minute you get a gentle "slow down" message                                                                     |

Write down anything surprising (tone, accuracy, unsafe advice, wrong language). Those notes feed the safety evaluation in the roadmap.

## Cost and privacy while testing

- Each message is a real call to Google using your key and may be billed or counted against a free quota, depending on your plan. A few test messages cost very little.
- Only the message, recent conversation and anything you chose to share are sent. Check-in notes are never read.
- Google's terms for how API data is used differ by plan. Check them before testing with anything personal; use made-up data for now.

## Stopping and cleaning up

Press `Ctrl+C` in the function terminal. The env file stays on your machine; delete it when you are done if you wish. Nothing was deployed and no hosted setting changed.

## Free Tier notice (read before any real Gemini call)

If the key belongs to a Google project on the **Free Tier**, Google may keep what is sent, use it to improve its products, and have people review it (Gemini API terms, checked 2026-11-29, `[VERIFY]` again). Google's terms say not to submit sensitive, confidential or personal information to unpaid services. So in every local test:

- Type only **made-up** text: invented personas and goals, no real names, health, money, family or feelings, and nothing copied from your real life or real users.
- Use throwaway test accounts on the local stack only.
- Free-tier request and token limits are per Google project and can change; see them in the AI Studio rate-limit view of the project that owns the key. A 429 is expected sometimes and is handled as "quota reached".
- The key lives only in the git-ignored env file or Supabase secrets, never in chat, the app, the repo or logs.

The guided goal conversation (planned) additionally refuses to run unless `GEMINI_TIER=free_dev` or `paid_approved` is set; see [GUIDED_GOAL_CONVERSATION_PLAN.md](GUIDED_GOAL_CONVERSATION_PLAN.md) section 10a.
