# Privacy Policy (DRAFT, not reviewed, not legal advice)

Last updated: `[DATE]`. Controller: `[PLACEHOLDER: company or individual name, address]`. Contact: `[PLACEHOLDER: privacy email]`.

> `[VERIFY]` Which laws apply (for example GDPR, UK GDPR, CCPA/CPRA, Moroccan Law 09-08, store requirements) depends on where the company is and where users live. A lawyer must decide the legal bases, the required wording and the rights listed.

## 1. What this app is

AI Coach is a personal planning and wellbeing-habit app with a friendly mascot called Pebble. It is **not** a medical or therapy service.

## 2. What we collect and why

| Data                                                                                                      | Why                                             | Where it lives               |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------- |
| Email address and password (the password is stored only as a hash by our authentication provider)         | create and secure your account                  | Supabase Auth                |
| Display name, time zone                                                                                   | personalise the app, decide what "today" is     | our database                 |
| Onboarding answers and preferences                                                                        | tailor the plan and tone                        | our database                 |
| Goals, plan items, tasks, habits and completions                                                          | the core features                               | our database                 |
| Daily check-ins: mood face and score, energy, stress, sleep quality, effort versus results, optional note | your own reflection, weekly review, suggestions | our database                 |
| XP and achievements                                                                                       | motivation features                             | our database                 |
| Reminder preferences                                                                                      | schedule local reminders on your device         | our database and your device |
| Coach settings, conversations and usage counters                                                          | the AI coach and its daily limits               | our database                 |
| Sound, vibration and reduced-motion preferences                                                           | comfort                                         | your device only             |

Check-in data about mood, stress and sleep is **sensitive** because it relates to wellbeing. `[VERIFY]` whether it counts as "health data" or a special category in the relevant laws, and what that requires (explicit consent, extra safeguards).

We do not currently use advertising, behavioural tracking, analytics or crash-reporting tools. `[VERIFY]` before release.

## 3. The AI coach and Google

The coach is optional. When you send a message, our server sends your message to Google's Gemini API to generate a reply. We also send the following **only if you switched it on in Coach privacy settings** (all are off by default): your goals, your tasks and habits, your recent check-ins. Your email and display name are never sent unless you type them into a message. See [`AI_USAGE_AND_LIMITATIONS.md`](AI_USAGE_AND_LIMITATIONS.md). Google's handling of that data depends on the plan we use. `[VERIFY]` Google's current terms for the Gemini API plan (including whether inputs may be used to improve models and how long they are retained) and state it here accurately.

## 4. Who else handles your data

| Provider            | Role                                                 | Needs verification                                |
| ------------------- | ---------------------------------------------------- | ------------------------------------------------- |
| Supabase            | database, authentication, server functions           | region, data processing agreement, sub-processors |
| Google (Gemini API) | generates coach replies, only when you use the coach | plan terms, region, retention                     |
| Apple / Google Play | app distribution                                     | their own policies                                |
| Expo / EAS          | build and delivery tooling                           | whether any user data reaches them                |

We do not sell your data.

## 5. How long we keep it

While your account exists. Account deletion and data export are **built in the app but not yet live** (they must be deployed first) (see [`DATA_COLLECTION_AND_DELETION.md`](DATA_COLLECTION_AND_DELETION.md)). `[VERIFY]` Do not publish this policy until they are live or the policy clearly states how to request deletion by email. Backups may keep deleted data for a limited time. `[VERIFY]` backup retention.

## 6. Security

Data is protected by encryption in transit, per-user access rules enforced in the database, and server-side secrets. No system is perfectly secure. `[VERIFY]` encryption-at-rest claims against the hosting plan before stating them.

## 7. Your rights

Depending on where you live you may have rights to access, correct, delete, export, restrict or object, and to withdraw consent. `[VERIFY]` the exact list and response times with counsel. Contact: `[PLACEHOLDER]`.

## 8. Children

The app is not intended for children. Minimum age: `[PLACEHOLDER: 13 / 16 / 18]`. `[VERIFY]` the right age per region and what the app must do to enforce it (the app currently has no age check).

## 9. International transfers

Data may be processed in countries other than yours. `[VERIFY]` the Supabase region and Google processing locations and the transfer mechanism.

## 10. Changes

We will tell you about material changes in the app before they apply. `[VERIFY]` mechanism.
