# Legal review checklist (before any public release)

A qualified reviewer should confirm each item. Unchecked means unverified.

- [ ] Legal entity, address, contact and governing law filled in
- [ ] Which privacy laws apply, legal bases, rights list and response times
- [ ] Whether mood, stress and sleep data is "health" or special-category data and what consent and safeguards that needs
- [ ] Minimum age, age gate and children's rules per target country (the app has no age check today)
- [ ] Google Gemini API plan: data retention, model-training use, region, processing agreement
- [ ] Supabase: region, data processing agreement, sub-processors, backup retention, encryption statements
- [ ] International transfer mechanism
- [ ] Account deletion and export deployed, tested on the hosted project and described accurately (B8); backup-retention wording checked
- [ ] Store requirements: Apple App Privacy labels, Google Play Data safety form, in-app and web deletion URL
- [ ] Wellbeing and medical disclaimer wording; regulation of wellness apps and AI companions in target regions
- [ ] Crisis resources per region and wording reviewed by a qualified person
- [ ] AI-interaction notice requirements (for example EU AI Act transparency)
- [ ] Notification rules (consent, quiet hours, health-related content)
- [ ] Liability limits and warranty disclaimers valid for consumers
- [ ] Cookie and tracking rules if a website is ever added (none today)
- [ ] Re-check "no analytics, ads or trackers" against the final build and every added dependency
- [ ] Accessibility statement obligations
- [ ] Consent screens actually exist in the app (account creation, first coach message); today they do not
