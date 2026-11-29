# Data collection and deletion (DRAFT, not reviewed, not legal advice)

## What is stored and where

See the table in [`PRIVACY_POLICY.md`](PRIVACY_POLICY.md) section 2. All personal rows are protected by row-level security so one account cannot read another's. Personal tables are linked to the account with cascading deletes, so deleting the account removes them (proved by an automated database test).

## On your device only

Sound, vibration and motion preferences; scheduled local reminders. Signing out or uninstalling the app removes them.

## Download your data (built, not yet live)

In the app: Profile, then "Download or delete my data", then "Download my data". You get one readable JSON file with your account details, goals, plans, tasks, habits, check-ins (including notes), reviews, XP, reminder choices and coach conversations. It is made only when you ask, is not kept by us, and you choose where it goes. It does not include your password hash or sign-in tokens. One download is allowed every 10 minutes. Until the feature is deployed: `[PLACEHOLDER: manual request by email, response time]`. `[VERIFY]` legal response-time requirements.

## Delete your account (built, not yet live)

In the app: the same screen, "Delete my account". You read what will be deleted, type your email, enter your password again, and confirm. The account is deleted immediately and every device is signed out. Details: [`../B8_ACCOUNT_DELETION_AND_EXPORT_PLAN.md`](../B8_ACCOUNT_DELETION_AND_EXPORT_PLAN.md). If you cannot use the app, see the draft public page [`../../public-pages/account-deletion/index.html`](../../public-pages/account-deletion/index.html) (email request, `[PLACEHOLDER]` process not yet operational).

What cannot be undone or recalled:

- deletion is permanent and immediate in the live database;
- text already sent to Google for coach replies is governed by Google's terms (`[VERIFY]` retention);
- encrypted backups may keep copies until they expire; they are not used to restore a deleted account (`[VERIFY]` the period for the hosting plan). We do not claim backups are erased instantly;
- legally required retention: none known (no payments). `[VERIFY]` with counsel, including security or abuse logs.

## Retention

Data is kept while the account exists. `[VERIFY]` whether inactive accounts should be removed automatically (not implemented).

## Requests

`[PLACEHOLDER: contact and process]`
