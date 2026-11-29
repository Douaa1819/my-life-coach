# Legal drafts (FIRST DRAFTS, NOT LEGAL ADVICE)

These are working drafts written from what the app actually does in the repository today. **They are not reviewed by a lawyer, they do not claim compliance with any law, and they must not be published until a qualified person has reviewed them.** The product owner is the final approver.

Conventions:

- `[VERIFY]` marks a statement that needs legal or factual verification before release.
- `[PLACEHOLDER]` marks information that does not exist yet (company name, address, contact email, governing law).
- Anything described as "planned" is not built. The drafts say so on purpose.

| Draft                                | File                                                                 |
| ------------------------------------ | -------------------------------------------------------------------- |
| Privacy Policy                       | [`PRIVACY_POLICY.md`](PRIVACY_POLICY.md)                             |
| Terms of Service                     | [`TERMS_OF_SERVICE.md`](TERMS_OF_SERVICE.md)                         |
| AI usage and limitations             | [`AI_USAGE_AND_LIMITATIONS.md`](AI_USAGE_AND_LIMITATIONS.md)         |
| Data collection and deletion         | [`DATA_COLLECTION_AND_DELETION.md`](DATA_COLLECTION_AND_DELETION.md) |
| Consent and notification disclosures | [`CONSENT_AND_NOTIFICATIONS.md`](CONSENT_AND_NOTIFICATIONS.md)       |
| What a reviewer must check           | [`LEGAL_REVIEW_CHECKLIST.md`](LEGAL_REVIEW_CHECKLIST.md)             |

## Facts these drafts are based on (from the code)

- Accounts use email and password through Supabase Auth. The app stores display name, time zone, onboarding preferences, goals, plan items, tasks, habits and completions, daily check-ins (mood face and score, energy, stress, sleep, effort, optional note), weekly reviews, XP, reminder preferences, coach settings, coach conversations and usage counters.
- No analytics, advertising, tracking or crash-reporting service is included in the app today (checked in `package.json` and `src`). `[VERIFY]` again before each release.
- The AI coach runs only in a server function. The Gemini key is never in the app. Goals, tasks, habits and check-ins are sent to the model **only** if the person turned the matching switch on; all switches start off.
- If a message looks like a crisis, the server answers with fixed support text and does not call the model.
- Reminders are local notifications on the device; no push service is used.
- Account deletion and data export are **built and tested locally but not deployed** (see the B8 plan). Until they are deployed to the hosted project they do not exist for real users.
