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

## Order of operations (each step needs its own approval)

1. **Read-only inspection:** list applied migrations and existing secret names (not values). Approval needed because it connects to the hosted project.
2. **Backup:** confirm a recent backup exists before any schema change.
3. **Migrations:** apply in timestamp order. They are additive; the `mood` constraint change is the one to review (it enforces the emotion-to-score mapping on new rows; rows without an emotion stay valid).
4. **Secrets:** confirm `GEMINI_MODEL` is set; the model name is a product decision.
5. **Deploy `coach-chat`:** JWT verification on (default).
6. **Smoke test** with a throwaway account on the hosted project, then delete that account.
7. **Mobile build** pointing at the hosted URL and the public anon key only. Never the service role key, never the Gemini key.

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
