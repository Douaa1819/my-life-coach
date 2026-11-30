# Hosted Supabase rollout checklist (NOT EXECUTED)

**Nothing in this file has been run.** No command here may be run against the hosted project until the product owner approves that specific step in writing. The Gemini secret already stored in the hosted project is not permission for anything else.

See also [`PRODUCTION.md`](PRODUCTION.md) for the preparation checklists.

## What would be rolled out

| Item                                                                                                                            | Local status                                             | Hosted status                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Migrations (all files in `supabase/migrations/`, ordered by timestamp, including `mood_emotion` and `service_role_text_checks`) | applied and tested locally with pgTAP                    | unknown, assume not applied; verify read-only first                                    |
| Edge Function `coach-chat`                                                                                                      | tested against a mock Gemini and the local stack         | not deployed                                                                           |
| Secrets `GEMINI_API_KEY`                                                                                                        | n/a                                                      | stated by the owner as set; value never viewed                                         |
| Secret `GEMINI_MODEL` (no default in code)                                                                                      | n/a                                                      | **must exist**, otherwise the function should refuse to call a model; not verified     |
| Edge Functions `delete-account`, `export-my-data` and migration `account_export_limit`                                          | built; pgTAP, Jest and an end-to-end script pass locally | not deployed; no new secrets (the platform provides the service-role key to functions) |

## Prerequisites (before anyone asks to deploy)

1. Real-Gemini local test passed ([`LOCAL_GEMINI_TESTING.md`](LOCAL_GEMINI_TESTING.md)), including the crisis path and privacy toggles.
2. Gemini plan and data terms checked and recorded `[VERIFY]` (see the AI disclosure draft).
3. A budget cap or alert on the Google side.
4. Decide hosted auth settings: email confirmation on, password rules, redirect URLs, rate limits, SMTP for real email (the default sender is heavily limited).
5. Backups and retention understood (plan tier).
6. Rollback plan agreed (below).
7. B8 account deletion and export deployed and smoke-tested (required for stores); the public deletion page (`public-pages/`) filled in and approved.
8. Privacy Policy and Terms reviewed by a qualified person.

## Order of operations with approval gates

**Rule: every gate below is a stop sign.** The assistant prepares the exact command and its expected effect, then waits for the product owner to write "approved: Gate N" in chat. One approval covers that gate only, never the next one, never a retry with different arguments. If anything unexpected appears, stop and report. Nothing is run against the hosted project before Gate 1.

| Gate | Action (hosted)                                                                               | What the assistant shows first                                        | Reversible?                       | Stop and ask if                                           |
| ---- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- | --------------------------------- | --------------------------------------------------------- |
| 0    | Prerequisites above complete (no hosted contact)                                              | Checklist with each item ticked and evidence                          | n/a                               | any item is open                                          |
| 1    | **Read-only inspection:** list applied migrations and secret names only                       | The exact read-only commands; confirmation that no values are printed | yes (read only)                   | secret values would be shown; schema differs unexpectedly |
| 2    | **Backup check:** confirm a recent backup exists                                              | Where it is checked (dashboard) and what "recent" means               | yes                               | no backup, or retention unknown                           |
| 3    | **Apply migrations** in timestamp order (additive; review the `mood` constraint)              | Read-only diff of hosted vs local, the migration list, rollback note  | **forward-fix only**              | diff shows hosted-only changes or drift                   |
| 4    | **Confirm secrets** `GEMINI_MODEL` (name is a product decision) and `GEMINI_API_KEY` exist    | Names only, never values; the model name to set, if missing           | yes (rotate)                      | model name undecided; budget alert missing                |
| 5    | **Deploy `coach-chat`** (JWT verification on)                                                 | Function name, project ref, version being deployed (commit id)        | yes (redeploy or delete)          | project ref is not the intended one                       |
| 6    | **Deploy `delete-account` and `export-my-data`** (JWT on, no new secrets)                     | Same as Gate 5 plus the migration status from Gate 3                  | yes (delete the function)         | Gate 3 not done                                           |
| 7    | **Smoke test** with one throwaway account, then delete it through the app's own deletion flow | The test script, the account email to be used, what is checked        | the account is deleted afterwards | any check fails; stop, do not retry blindly               |
| 8    | **Publish the public deletion page** (`public-pages/`)                                        | Final reviewed page, host, URL                                        | yes (unpublish)                   | legal review or `[PLACEHOLDER]` items still open          |
| 9    | **Mobile build** against the hosted URL and the public anon key only                          | `eas.json` profile, env names (never values), build target            | n/a                               | any service-role or Gemini key would enter the build      |
| 10   | **Store submission** (Play and App Store)                                                     | Listing text, privacy answers, deletion URL, review notes             | no                                | any legal draft is unreviewed                             |

Paid or irreversible items (Google billing changes, custom SMTP, paid Supabase tier, store fees, store submission) need a separate explicit approval that names the cost.

What the assistant will never do without a gate: connect to the hosted project, run `supabase link`, `db push`, `functions deploy`, `secrets set`, or print any secret value.

## Risks

| Risk                              | Mitigation                                                                        |
| --------------------------------- | --------------------------------------------------------------------------------- |
| Hosted schema differs from local  | read-only diff before applying; never edit applied migrations                     |
| Missing `GEMINI_MODEL`            | function must fail closed with a friendly message; check before deploy            |
| Cost surprise                     | per-user limits (40/day, 6/min) already server-side; add Google-side budget alert |
| Email deliverability              | custom SMTP before public testers                                                 |
| Data in backups after deletion    | disclose in the privacy policy                                                    |
| Wrong environment keys in a build | build profiles per environment; code review of `eas.json`                         |

## Rollback

- Functions: redeploy the previous version or delete the function; the app degrades gracefully ("coach unavailable").
- Migrations: forward-fix with a new migration; do not edit applied ones. Restore from backup only as a last resort.
- Secrets: rotate in the Google console and update the Supabase secret.

## Free Tier restriction (applies to every AI gate above)

Until the owner approves a privacy-preserving paid tier in writing, **no real user's conversation may reach Gemini.** The Free Tier lets Google use and human-review submitted content and its terms prohibit sensitive or personal data and require paid services for users in the EEA, Switzerland and the UK (`[VERIFY]`). Consequences:

- Gates 4 to 6 (secrets and function deployments) may deploy `coach-chat` and the future `goal-conversation` only in test mode: `GEMINI_TIER=free_dev` with an allow-list of test accounts (`DISCOVERY_TEST_USER_IDS`), and `coach-chat` likewise gated before it is exposed to anyone other than the owner.
- **Confirmed by the owner (2026-11-30): the existing hosted `GEMINI_API_KEY` belongs to a Google AI Studio Free Tier project.** It is treated as Free Tier: real-user Gemini access stays blocked, and no secret or billing setting is changed without a gate and written approval.
- Gate 9 (mobile build for real users) and Gate 10 (store submission) are blocked until `GEMINI_TIER=paid_approved` is approved, with a named model and budget cap, and the Privacy Policy and AI disclosure are reviewed. No billing is changed or upgraded without explicit written approval.
