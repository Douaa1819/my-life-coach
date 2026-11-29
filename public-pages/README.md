# Public pages (NOT PUBLISHED)

Static pages prepared for future store requirements. **Nothing here is hosted or published.** They are plain HTML with no scripts, no trackers and no external requests, so any static host can serve them later.

| Page                                                         | Purpose                                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [`account-deletion/index.html`](account-deletion/index.html) | How to delete an account and data, how to ask if you cannot use the app, what is deleted and what is not. Google Play asks for a public deletion URL; Apple expects in-app deletion. `[VERIFY]` the current store rules before submitting. |

Before publishing (needs the product owner's approval):

1. Fill every `[PLACEHOLDER]` (contact email, legal entity, response time, date).
2. Verify every `[VERIFY]` item with a qualified reviewer (see `docs/legal/LEGAL_REVIEW_CHECKLIST.md`).
3. Make sure the email process it describes really exists and is monitored.
4. Remove the draft banner.
5. Host it over HTTPS at a stable URL and enter that URL in the store listings.

The page is intentionally outside `src/app` so the app's web build can never publish it by accident.
