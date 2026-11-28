# AI Personal Coach: project overview

_For anyone who wants to understand the product without reading code. Everything below describes what exists in the repository today; things that are planned but not built are clearly labelled._

## What it is

AI Personal Coach is a mobile app (Android and iPhone, with a web version used for development) that helps a person turn what they want from life into small, doable steps, one day at a time. It pairs a friendly purple mascot called **Pebble** with a coach powered by AI, and it is built around one idea: **progress should feel kind, not stressful.**

## The problem it solves

Most people do not fail at goals because they lack motivation. They fail because:

- a big goal ("get fit", "change careers") does not tell you what to do **today**;
- to-do apps pile up tasks and quietly turn into a list of things you have fallen behind on;
- streaks and reminders can create guilt, so people stop opening the app at all;
- on a hard day (tired, stressed, overwhelmed) most tools simply ask for _more_.

AI Personal Coach is designed to do the opposite: start from the person, keep the daily step small, celebrate what was done, and quietly make the plan lighter when life gets heavy.

## Vision and mission

- **Vision:** a calm, encouraging companion that helps people make steady progress on what matters to them, without pressure.
- **Mission:** make a long-term goal feel reachable by shrinking it to the next right step, and make the person feel supported while taking it.

## Who it is for

Adults who want to grow in areas such as health, career, learning, money, relationships or personal development, and who have tried planners or habit apps and found them either too rigid or too guilt-inducing. It is not a medical, therapy or financial-advice product, and says so.

## What the app does today

| Area                 | What a person can do                                                                                                                                                                                                                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Getting started**  | Create an account with email, confirm it, and answer a short, friendly questionnaire (which areas matter, how much time per day, coaching style).                                                                                                                                                                    |
| **Goals**            | Add, edit, pause, complete or delete goals in six life areas (health, career, learning, money, relationships, personal growth), each with a time horizon.                                                                                                                                                            |
| **Today**            | See the focus goal, today's small steps, and gentle progress. Add a step, tick it off (with a satisfying animation and optional sound), skip it with no penalty, or undo within ten minutes.                                                                                                                         |
| **Rewards (XP)**     | Earn XP for finished steps, habits and reached goals. The server awards XP, never the phone, so it cannot be faked, and there are daily limits so it stays meaningful.                                                                                                                                               |
| **Habits**           | Track repeating habits (daily, weekdays, a few times a week, or chosen days). Streaks are **tolerant**: each habit has rest days built in, today never counts against you, and there is no "you broke your streak" message.                                                                                          |
| **Mood check-in**    | An optional, playful check-in: pick one of eight expressive faces and watch Pebble react with a warm message, plus optional energy, stress, sleep and effort questions. Skipping costs nothing.                                                                                                                      |
| **Weekly look-back** | Once a week the app looks at how last week went and, if it has enough to say, offers **one** gentle suggestion: lighten up, keep going, or (only if you are not tired or stressed) consider a little more. You can say no.                                                                                           |
| **Reminders**        | Optional phone reminders, **off by default**, never during quiet hours and never more than two a day, with kind wording (no streaks, no "don't forget").                                                                                                                                                             |
| **AI Coach**         | Chat with Pebble. The coach sees nothing about your goals, habits or check-ins unless **you** switch that on. It can suggest small steps, which go into your plan only if you accept them. If a message suggests you may be in danger, it gives a fixed, caring reply that points to real people and emergency help. |
| **Privacy controls** | Choose exactly what the coach can see, and delete every conversation.                                                                                                                                                                                                                                                |

Screenshots of the main experiences are in [`screenshots/`](screenshots/).

|                                             |                                          |                                               |
| ------------------------------------------- | ---------------------------------------- | --------------------------------------------- |
| ![Today](screenshots/today-plan-and-xp.png) | ![Habits](screenshots/habits.png)        | ![Coach](screenshots/coach-conversation.png)  |
| Today: focus goal, steps and XP             | Habits with kind streak wording          | The coach proposes small steps you can accept |
| ![Mood: loved](screenshots/mood-loved.png)  | ![Mood: calm](screenshots/mood-calm.png) | ![Mood: down](screenshots/mood-down.png)      |
| Mood scene: loved                           | Mood scene: calm                         | Mood scene: down (comfort, not a task)        |

## How a typical day feels

1. **Open the app.** Pebble greets you by name and shows the one goal in focus.
2. **Choose one small step**, or accept one the coach suggested. "Walk for ten minutes" counts.
3. **Tick it off.** A green check grows, a soft sound plays (if you want it), and your XP and level creep up.
4. **Optionally check in.** Tap a face, see Pebble respond. Nothing else is required.
5. **Talk it through** with the coach on a hard day, or skip it entirely.
6. **On Monday** a short look-back may offer to keep next week the same or lighter.

## What makes it different from a normal task manager

- **Kind by design.** Skipping is a normal, penalty-free choice. Streaks forgive rest days. Reminders never guilt.
- **It adapts downwards, not just upwards.** If last week was heavy, it suggests _less_. It never suggests more work when you report being drained or stressed.
- **You decide what the AI knows.** Sharing is opt-in, per category, and can be turned off at any time.
- **Rewards you cannot cheat.** XP is awarded by the server with daily limits, so the numbers mean something.
- **A character, not a spreadsheet.** Pebble reacts to your mood and your wins with small animations that respect "reduce motion" settings.
- **Honest about its limits.** The AI is clearly labelled as an AI coach, not a therapist or doctor.

## Current development status

The product is **well advanced but not release-ready**. In plain terms:

- The core experience described above is **built and has been checked in a web browser** against a private development database on the developer's computer, with more than 1,200 automated checks.
- It has **not yet been tried on a real Android phone or an iPhone**, so how it looks, sounds, vibrates and sends reminders on real devices is unconfirmed.
- The AI coach has been tested with a **stand-in AI**, not the real Gemini service, because the real key has not been provided. The real thing is therefore untested.
- Nothing has been put on the internet yet: there is **no live server**, and the app has **not been submitted to any app store**.
- Some planned features are **not built yet**: deleting your account and downloading your data, the 5-year-to-daily planning ladder in the app, and a guided "discovery" conversation.

See [`PROJECT_PROGRESS.md`](PROJECT_PROGRESS.md) for the feature-by-feature truth and [`ROADMAP_AND_RELEASE_CHECKLIST.md`](ROADMAP_AND_RELEASE_CHECKLIST.md) for what remains.

## What the finished product should look and feel like

- **Look:** soft purple with fresh green for progress, rounded shapes, Nunito typography, plenty of white space, and Pebble as a friendly guide. Premium and playful, never cluttered.
- **Feel:** smooth, small, delightful animations; sounds and haptics that are optional; everything works with animations and sound turned off; clear text sizes and screen-reader labels.
- **Tone:** warm, short, encouraging. Low moods are met with comfort, high moods with shared joy, and no message ever blames or pressures.
- **Trust:** a clear privacy page, in-app control over what the AI sees, working account deletion and data export, and a published privacy policy.
- **Reliability:** works the same on Android and iPhone, fast on ordinary phones, and tested on real devices before every release.
