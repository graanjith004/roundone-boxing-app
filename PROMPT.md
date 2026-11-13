# Prompt: build a boxing workout app

Paste everything below the line into Claude Code. Before you do, create an empty project folder, put the `reference/` folder (13 screenshots) inside it, and start Claude Code in that folder.

---

Build a mobile boxing workout app for me. The screenshots in `./reference/` show a Tai Chi workout app whose structure and flow I like. Read all 13 images first, then build an original app with the same screens and features, but for boxing.

## Rules

- Use the screenshots only as a guide for layout, navigation and features. Do not copy that app's name, logo, photos, videos, wording or legal text. Write all text fresh and give the app its own look.
- App name: **RoundOne** (placeholder, keep it in one config constant so I can rename it).
- Style: dark charcoal background, bold red accent, white text, rounded cards. Energetic, not calm.
- English only for now, but keep all user-facing strings in one file so other languages can be added later.
- No backend, no login, no payments. Store everything on the device.

## Tech

- Expo (latest stable SDK) with expo-router and TypeScript. Check the versioned Expo docs before using any Expo API.
- It must run in Expo Go on Android and in Chrome through `npx expo start --web`.
- Use AsyncStorage for saved data. Only add dependencies that work in Expo Go, and install them with `npx expo install`.

## Screens

Four bottom tabs: **Plan, Discover, Activity, Profile**.

1. **Plan** (`02-plan-top-picks.jpg`)
   - Today's session from the active challenge.
   - "Top Picks" card with swipeable categories: Shadow Boxing, Footwork, Combos, Conditioning. Three workouts in each.
   - "Explore More Workouts" banner that opens Discover.
2. **Discover**
   - All workouts, filterable by category and level (Beginner, Intermediate, Advanced).
   - Tap the heart on a workout to add it to favourites.
3. **Select Challenge** (`03-select-challenge.jpg`)
   - Three 30-day challenges: "Boxing for Beginners", "Boxing for Fat Loss", "Footwork and Defence".
   - One is marked Active. "Apply Changes" switches the active one.
4. **Workout player** (`01-workout-player.jpg`)
   - Large media area at the top, then the exercise name, "1/10 Exercise", a countdown timer, "% Completed", a progress bar, and Prev / Pause / Next.
   - Sound toggle and fullscreen button.
   - Structure boxing sessions as rounds with rest periods between them. Play a bell at the start and end of each round and a 10-second warning beep.
   - I have no videos yet. For each exercise show a simple illustrated placeholder, and load the media from one field in the data file (`media`) so I can swap in real videos later.
   - Finishing a workout shows a summary (time, rounds, estimated calories) and saves it to history.
5. **Activity** (`04-activity.jpg`)
   - Bar chart of minutes trained for the last 7 days, with today highlighted.
   - Achievements row with "See all" and an "X / 13 completed" count.
   - Daily Drink Target card (0/8 glasses) with Add and Reset.
6. **Water tracker** (`05-water-tracker.jpg`)
   - Full screen with an animated water level, percentage, and add / remove glass buttons.
7. **Badges** (`06-badges.jpg`)
   - Trophy header, then badge groups: days active (3, 10, 20, 50, 100), workouts completed, and rounds completed.
   - Earned badges are gold and show the date earned. Locked ones are grey.
8. **Weekly goal** (`07-weekly-goal.jpg`)
   - Options: 2, 3, 5 or 7 days a week, or "At my own pace". Each has a short label. Shown during first launch and editable from Profile.
9. **Profile** (`11`, `12`, `13`)
   - Settings list: Account, Update Water Intake, Language, Audio, Set Workout Reminder, Set Water Reminder, Favourite Workouts, Change Instructor (Male / Female, saved as a preference), Achievements, Rate App.
   - Leave out Premium Status and Restore Purchase. There are no purchases in this version.
   - Reminders use local notifications. On web, show a note that reminders only work on the phone.
10. **Account** (`08-account.jpg`)
    - Name, age, height, weight, and BMI calculated from height and weight. All editable, with input validation.
11. **Language** (`09-language.jpg`) and **Audio preferences** (`10-audio-preferences.jpg`)
    - Language shows English as selected, with the others listed as "coming soon".
    - Audio lets me choose whether guidance plays in the exercise preview or during the exercise.
12. **First launch**
    - Short onboarding: name, age, height, weight, level, weekly goal.

## Content

Write the workout data yourself in one typed data file: at least 12 workouts and about 30 exercises (jab, cross, hook, uppercut, slip, roll, basic combos such as 1-2 and 1-2-3, footwork drills, skipping, core and conditioning). Each exercise needs a name, a duration, two or three short coaching cues, and a level. Fill all three 30-day challenges, including rest days.

Add a short safety note on first launch: warm up first, stop if you feel pain, and check with a doctor before starting if you have a health condition.

## How to work

1. Read the screenshots, then show me a short plan and the folder structure before writing code.
2. Build in this order: navigation and theme, data, Plan and Discover, workout player, Activity with water and badges, Profile and settings, onboarding.
3. After each step, run `npx tsc --noEmit` and the linter and fix what they report.
4. When the app runs, open the web version in Chrome, click through every screen, and fix anything broken. Then tell me exactly how to open it in Expo Go on my phone.
5. Finish with a list of what is done, what is a placeholder, and what I need to supply (videos, final name, icon).
