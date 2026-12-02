# Development setup

How another developer gets the project running, from a fresh clone to every quality check. Commands are shown for a Windows PowerShell or Git Bash terminal; they are the same on macOS and Linux unless noted. **No real secrets appear here and none are needed to run the project locally.**

## 1. Prerequisites

| Tool                       | Needed for                                     | Notes                                                                                             |
| -------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Node.js **22.13 or newer** | Everything                                     | React Native 0.88 and Expo 58 require it. Check with `node -v`. Use `nvm` or `fnm` to switch.     |
| npm                        | Dependencies and scripts                       | Comes with Node. The repository uses `package-lock.json`.                                         |
| Git                        | Cloning                                        | A `.gitattributes` file keeps LF line endings on every platform.                                  |
| Docker Desktop             | Local Supabase, database tests, Edge Functions | Must be running before any `db:*` command. Give it a few GB of memory.                            |
| Android Studio             | Android emulator (optional)                    | Needs a machine with plenty of free RAM; see Troubleshooting.                                     |
| A Mac with Xcode           | iOS simulator (optional)                       | iOS cannot be run from Windows or Linux. A physical iPhone can use Expo Go if it supports SDK 58. |

The Supabase CLI is a dev dependency; use it through `npx supabase ...`.

## 2. Clone and install

```bash
git clone https://github.com/Douaa1819/my-life-coach.git
cd my-life-coach
git checkout feat/home-goals     # until it is merged into master
npm ci
```

`npm ci` installs exactly what `package-lock.json` specifies. Do not run `npx expo install --fix` without a deliberate dependency upgrade.

## 3. Configure environment variables

```bash
cp .env.example .env             # Windows PowerShell: copy .env.example .env
```

`.env` is ignored by Git. The app reads exactly two variables:

| Variable                               | What to put there                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| `EXPO_PUBLIC_SUPABASE_URL`             | The Supabase API URL. Locally: `http://127.0.0.1:54321` (see §4 for emulators and phones). |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The **publishable** key (starts with `sb_publishable_`; the legacy anon key also works).   |

Rules and gotchas:

- The variable must be named exactly `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. A name such as `EXPO_PUBLIC_SUPABASE_KEY` makes the app show "App configuration is incomplete".
- Every `EXPO_PUBLIC_*` value is inlined into the app bundle at start-up. Put only public values here, and restart Expo after editing `.env`.
- **Never** put a `sb_secret_` key, a `service_role` JWT or any Gemini key in `.env` or anywhere in the app. The app refuses to start with a secret Supabase key.
- Shell environment values take precedence over `.env`, which is handy for pointing one run at a different address without editing the file.

Get the local values once Supabase is running (§4): `npx supabase status` prints the API URL and the publishable key.

## 4. Start the local Supabase stack

```bash
npm run db:start      # needs Docker Desktop running
```

This starts Postgres, Auth, REST, Studio and the Edge Function runtime, and applies every file in `supabase/migrations/` to a fresh database.

| Service            | Address                  |
| ------------------ | ------------------------ |
| API                | `http://127.0.0.1:54321` |
| Database           | `127.0.0.1:54322`        |
| Studio (dashboard) | `http://127.0.0.1:54323` |
| Mailpit (emails)   | `http://127.0.0.1:54324` |

Sign-up emails (verification, password reset) are delivered to **Mailpit**, not to real inboxes. Open it to click the confirmation link.

Useful commands:

```bash
npx supabase status            # URLs and keys of the running local stack
npm run db:stop                # stop the stack
npm run db:reset               # recreate the local database from the migrations (deletes local data)
npx supabase migration up      # apply new migrations to an existing local database
npm run db:types               # regenerate src/lib/supabase/database.types.ts after a migration
```

**Pointing the app at the local stack:**

| Where the app runs     | `EXPO_PUBLIC_SUPABASE_URL`                                 |
| ---------------------- | ---------------------------------------------------------- |
| Web browser on your PC | `http://127.0.0.1:54321`                                   |
| Android emulator       | `http://10.0.2.2:54321` (the emulator's alias for your PC) |
| Physical phone         | `http://<your PC's LAN IP>:54321` (same Wi-Fi)             |

Plain `http` is accepted only in development builds; production builds require `https`.

**Testing password-reset and confirmation emails on a phone over Wi-Fi (Expo Go).** Local emails build their links from the Auth service's own address, which is `127.0.0.1` by default and cannot be opened from a phone. Two local-only changes make it work. Do **not** commit either: they contain your PC's private address.

1. In `supabase/config.toml`, under `[auth]`, set `external_url = "http://<your PC's LAN IP>:54321/auth/v1"` and restart the stack (`npx supabase stop`, then `npx supabase start`). Email links then point at that address. Read them in Mailpit (`http://<your PC's LAN IP>:54324`) on the phone.
2. Auth refuses to redirect to a URL whose host is a bare IP address, even with `exp://**` in `additional_redirect_urls`, and falls back to the app scheme (`aicoach://`), which Expo Go cannot open. Give the Expo URL a host name instead: start Expo with `REACT_NATIVE_PACKAGER_HOSTNAME=<your PC's LAN IP>.nip.io` (PowerShell: `$env:REACT_NATIVE_PACKAGER_HOSTNAME="<your PC's LAN IP>.nip.io"; npx expo start -c --port 8082`). The phone must be able to resolve that name (it needs normal internet DNS). The redirect then becomes `exp://<your PC's LAN IP>.nip.io:8082/--/reset-password`, which the existing `exp://**` entry accepts.

Never put a recovery or confirmation link in a chat, an issue or a log: it carries a one-time token.

## 5. Run the tests and quality checks

| Command                  | What it checks                                                                                                                   | Needs Docker/Supabase |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | :-------------------: |
| `npm run typecheck`      | TypeScript (`tsc --noEmit`)                                                                                                      |          no           |
| `npm run lint`           | ESLint through `expo lint`                                                                                                       |          no           |
| `npm run format:check`   | Prettier (`npm run format` fixes)                                                                                                |          no           |
| `npm test`               | Jest unit and component tests (602 at the time of writing)                                                                       |          no           |
| `npm run test:ci`        | Jest with coverage                                                                                                               |          no           |
| `npm run verify`         | typecheck + lint + format check + `test:ci` (the same gate as CI)                                                                |          no           |
| `npm run db:test`        | pgTAP database tests: RLS, constraints, triggers, XP, streaks (560)                                                              |        **yes**        |
| `npm run test:rls`       | Two real users try to read and change each other's data via the REST API                                                         |        **yes**        |
| `npm run test:auth`      | Sign-up, verification, reset and link handling                                                                                   |        **yes**        |
| `npm run test:coach`     | AI Coach function end to end with a mock model (needs the steps below)                                                           |        **yes**        |
| `npm run test:account`   | Account export and deletion end to end (`npx supabase functions serve`)                                                          |        **yes**        |
| `npm run test:discovery` | Guided goal conversation end to end with a MOCK Gemini (`functions serve goal-conversation`, see `supabase/functions/README.md`) |        **yes**        |

The first five commands also run in CI on every pull request. The last four need Docker and are run locally.

### Running the AI Coach checks (no real key needed)

```bash
# terminal 1: a stand-in for the Gemini API
node scripts/mock-gemini.mjs

# create a small env file OUTSIDE the repository (or the git-ignored supabase/functions/.env):
#   GEMINI_API_KEY=local-test-key-not-real
#   GEMINI_MODEL=mock-model
#   GEMINI_API_BASE=http://host.docker.internal:9911/v1beta

# terminal 2: serve the function locally (this is not a deployment)
npx supabase functions serve coach-chat --env-file <path-to-that-file>

# terminal 3
npm run test:coach
```

To try the **real** Gemini API locally, put your own key and model name in that env file instead (remove `GEMINI_API_BASE`). Never commit the file. See [`../supabase/functions/README.md`](../supabase/functions/README.md).

## 6. Run the app

```bash
npx expo start
```

Press `w` for the web version, or scan the QR code with Expo Go. `EXPO_PUBLIC_*` values are read when Metro starts, so restart it after changing `.env`.

### Web

The quickest loop. Open the printed URL in Chrome and use a narrow window (about 390 px wide) to see the phone layout. The web build is a development target: reminders explain that they are mobile-only, and sound uses Web Audio.

### Android

1. Install Android Studio, create an emulator (Pixel, a recent system image) or enable USB debugging on a phone.
2. Install **Expo Go** on the device and check that it supports SDK 58 (Expo Go supports one SDK at a time), or build a development client.
3. Set `EXPO_PUBLIC_SUPABASE_URL` as in §4, run `npx expo start`, press `a`, or open `exp://10.0.2.2:8081` in Expo Go on the emulator (use `adb reverse tcp:8081 tcp:8081` if Expo Go cannot reach Metro).
4. Verify a bundle compiles without a device: request `http://localhost:8081/node_modules/expo-router/entry.bundle?platform=android&dev=true` from a running Metro and expect HTTP 200.

Native sound, haptics and reminders need a real device or emulator to verify; the Jest tests mock them.

### iOS

- **Simulator:** needs a Mac with Xcode. `npx expo start`, press `i`.
- **Physical iPhone:** Expo Go may work if the App Store build supports SDK 58 (the tester should open it and check). A standalone build requires a paid Apple Developer Program account; there is no free route for a custom build. The phone also needs a reachable backend (your PC's LAN IP, or a hosted project once one exists).
- JavaScript bundle check without a device: use `platform=ios` in the URL above.
- iOS has not been run for this project; see [`MOBILE_TESTING.md`](MOBILE_TESTING.md) for status and tester instructions.

### Native builds

There are no `ios/` or `android/` folders; native projects are generated at build time. `eas.json` defines `preview` and `production` profiles, but no Expo account or EAS project exists yet. Do not run a build without the owner's approval.

## 7. Day-to-day workflow

1. Create a branch from `master`, never work on `master` directly.
2. Make changes in small commits. Keep route files thin; put screens, hooks and logic in `src/features/<feature>/`.
3. For database changes: add a new file in `supabase/migrations/` (never edit an applied one), add pgTAP tests in `supabase/tests/database/`, run `npm run db:test`, `npm run test:rls`, then `npm run db:types`.
4. Run `npm run verify` and the database checks before pushing.
5. Open a pull request into `master`. Do not apply migrations or deploy functions to any hosted project without the owner's explicit approval.

## 8. Troubleshooting

| Symptom                                                         | Likely cause and fix                                                                                                        |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| "App configuration is incomplete"                               | A variable is missing or misnamed. Use `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Restart Expo. |
| `db:*` commands fail with a Docker error                        | Docker Desktop is not running or still starting.                                                                            |
| Typecheck fails on `@/global.css`                               | Pull the latest branch; `src/types/css.d.ts` declares it. (Expo also generates the declaration on first start.)             |
| Prettier flags every file on Windows                            | Line endings. `.gitattributes` fixes new clones; for an old clone run `git add --renormalize .`.                            |
| Metro runs out of memory on the first start                     | Set `NODE_OPTIONS=--max-old-space-size=4096` before `npx expo start`. A warm cache needs far less.                          |
| Web page is blank on the first load                             | Metro is still bundling; wait a minute and reload.                                                                          |
| Android emulator freezes or "System UI isn't responding"        | Too little free RAM. Close other apps, lower the emulator RAM, or use a physical phone.                                     |
| Expo Go "Something went wrong" on Android                       | Check Metro is reachable (`adb reverse tcp:8081 tcp:8081`) and the Supabase URL uses `10.0.2.2`.                            |
| `functions serve` fails with a `docker.env` error               | Another `functions serve` is still running. Stop it, then start one.                                                        |
| Coach check returns `unavailable`                               | The mock server or env file is not set up (see §5), or the function is not being served.                                    |
| Jest form tests time out on a slow machine                      | The default timeout is already 20 s; close other heavy applications.                                                        |
| Typed routes show `/index` instead of `/` on Windows            | A generator quirk; the root href is cast once in `src/components/navigation/tab-routes.ts` (`rootHref`).                    |
| `npx expo-doctor` reports one failed check                      | Expected: a few SDK 58 packages are a patch or minor behind. Do not run `npx expo install --fix` without a planned upgrade. |
| Expo Go shows `Failed to download remote update` on an emulator | Metro never received the request. Run `npx expo start --localhost`, then `adb reverse tcp:8081 tcp:8081`.                   |
