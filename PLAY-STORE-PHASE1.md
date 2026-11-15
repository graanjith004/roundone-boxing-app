# Phase 1 Play Store pack

## What Phase 1 contains
- Free boxing classes: warm-up, taught technique, cool-down, with a round timer and bell.
- 30-day challenges, technique library with coaching tricks, mindset talks.
- Form Check: film yourself and compare with the demo (nothing is uploaded).
- Activity, badges, Gold Sparks, water tracker, reminders, equipment choices.
- Live Mentor: WhatsApp, call and Instagram buttons for the Limitless Boxing coaches.

Switched off for Phase 1 (code is kept): paid plans and Plus locks, AI Round Review, Live Coach, Boxing Score.
Switches: `PAID_PLANS` and `AI_FEATURES` in `src/config.ts`.

## Store listing (copy and edit)
**App name (30 characters max):** Boxing Tricks for Beginners

**Short description (80 characters max):**
Learn boxing at home: warm-up, right technique, tricks, and cool-down. Free.

**Full description:**
Learn to box the right way, at home, with no equipment.

Every class starts with a warm-up, teaches one technique step by step with the tricks coaches use, then finishes with a cool-down. A round timer and bell keep you on pace.

- Beginner-friendly classes: stance, jab, cross, footwork, combos
- 30-day challenges that build your routine
- Technique library with common mistakes and how to fix them
- Form Check: film yourself and compare with the demo
- Mindset talks for confidence and focus
- Activity chart, badges and Gold Sparks for finishing rounds properly
- Reminders for training and water
- Live Mentor: reach real boxing coaches on WhatsApp, phone or Instagram

This app gives general training guidance, not medical advice. Check with a doctor before starting, and stop if anything hurts.

**Category:** Health & Fitness
**Contact email / website:** [fill in]
**Privacy policy URL:** [the hosted link of PRIVACY-POLICY.md]

## Data safety form (suggested answers, check them yourself)
- Does the app collect or share user data? **No.** Everything stays on the device.
- Camera / microphone / photos: used on the device only for Form Check; not collected or shared.
- Ads: none. Account creation: none. In-app purchases: none in Phase 1.
- Data deletion: not applicable, nothing is sent to a server.

## Content rating
Answer the questionnaire honestly: no violence beyond sport training (shadow boxing, no fighting content), no user-generated content, no purchases.

## Assets you still need to upload
- Feature graphic 1024 x 500, phone screenshots (at least 2), app icon is already in the project.

## How to build and release (you run these; they need your Expo login)
1. `npx eas-cli@latest login`
2. Test build you can install directly: `npx eas-cli@latest build --platform android --profile preview`
3. Production build for Play: `npx eas-cli@latest build --platform android --profile production`
4. Play Console: create the app, upload the production `.aab` to the **Internal testing** track first, add yourself and a few friends as testers, and test for a few days.
5. Only then promote to Production. New personal Play accounts may need a closed test with 12 testers for 14 days before Production; check what Play Console shows for your account.
