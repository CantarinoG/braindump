# braindump

Dump unorganized thoughts by text or voice. An AI (Gemini) rewords them and files them as **Tasks**, **Ideas** or **Others**: it nests details under existing items, marks things done when you say so, and asks you when it's unsure.

- **Web**: React + Vite, deployed to GitHub Pages.
- **Android**: the same web app wrapped with Capacitor, built entirely in Docker.
- **Backend**: Supabase (auth, Postgres with row level security, storage for voice, an edge function that talks to Gemini).

## How it works

1. You type or record a thought. It's saved as an `entry`, and voice goes to a private storage bucket.
2. The `braindump-process-entry` edge function sends it to Gemini along with your current items. Gemini answers with actions: `create`, `add_detail`, `complete`, `drop`, `reopen` or `update`.
3. If Gemini isn't confident, the entry becomes a **review card** with options, and one tap applies one.
4. Entries that fail (offline, rate limit) are retried automatically the next time the app is opened or focused.
5. The phone and Linux apps keep a copy of your projects, history and recent dumps on the device, so you can read them without a connection. Typed dumps wait on the device and are sent later; other changes need a connection. Signing out erases the copy. It never includes your Gemini key.

## Setup

### 1. Supabase

braindump shares one Supabase project, and so one login, with [Habitlock](https://github.com/CantarinoG/habitlock). Everything it owns is kept apart: tables in the `braindump` schema, recordings in the `braindump-captures` bucket, and the `braindump-process-entry` function. It also works in a project of its own.

1. Create a free project at [supabase.com](https://supabase.com), or use the one you have.
2. Run `supabase/migrations/20261224000000_braindump.sql` in the SQL editor.
3. Under **Integrations → Data API → Settings**, add `braindump` to **Exposed schemas**.
4. Deploy the function. The CLI runs through `npx`, so nothing gets installed:
   ```bash
   npx supabase login
   npx supabase functions deploy braindump-process-entry --project-ref <your-project-ref>
   ```
5. Under **Authentication → URL configuration**, add your GitHub Pages URL to the redirect URLs. To skip email confirmation, turn off **Confirm email** under Authentication → Providers → Email.

### 2. Web app

```bash
cp .env.example .env   # fill in the project URL and publishable key (Project Settings → API Keys)
npm install
npm run dev
```

GitHub Pages deploys on every push to `main`. In the repo settings, set **Pages → Source: GitHub Actions** and add the repository **variables** `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

### 3. Android

You only need Docker:

```bash
./build-apk.sh        # APK in android/app/build/outputs/apk/debug/
./install.sh          # build and install on a USB-connected phone (USB debugging on)
```

The build image (`docker/Dockerfile`) contains JDK 21, the Android SDK and Node. The Gradle and npm caches live in the `braindump-gradle-cache` Docker volume.

#### Releases

Every push to `main` builds a signed APK and publishes it as a GitHub release (`.github/workflows/android-release.yml`). The latest one is always at `https://github.com/<owner>/<repo>/releases/latest/download/braindump.apk`. Each release has a higher version code, so it installs as an update over the previous one.

One-time setup: run `scripts/setup-signing.sh`. It creates the signing key, stores it as repo secrets, keeps a backup in `~/.local/share/braindump-signing/`, and starts the first release. Keep that backup: Android only installs an update if it's signed with the same key as the installed app.

Locally built APKs from `./build-apk.sh` use a different (debug) key, so switching between them and release APKs means uninstalling the app first.

#### Home screen widget and shortcut

Add the **braindump** widget to your home screen. Tap 🎤 and it records in the background, without opening the app. Tap ■ (or **Stop & send** in the notification) to send it. Long-pressing the app icon gives a **Voice dump** shortcut that does the same.

- The widget shares the app's login. supabase-js stores its session in native storage (`NativeSessionPlugin` / `SessionStore`), so the app and the widget always use the latest refresh token.
- Recordings are 16 kHz mono WAV, recorded by a microphone foreground service (`RecordService`). An invisible activity (`QuickRecordActivity`) starts it, which Android 14+ requires and which also asks for permissions on first use.
- If you're offline, the recording is kept on the phone. It's uploaded the next time you record or open the app.

### 4. Linux desktop (.deb)

A tray app that records or takes a typed dump from anywhere, through commands you bind to keys yourself.

```sh
cd desktop && npm ci && npm run dist   # needs ../.env for the Supabase URL/key
sudo apt install ./release/braindump_*_amd64.deb
```

Start it once and sign in (`braindump`). After that it lives in the tray; closing the window only hides it.

| Command | What it does |
| --- | --- |
| `braindump --press` / `--release` | Bind to one key's press and release: tap to start/stop, or hold to talk and let go to send |
| `braindump --record` | Toggle recording |
| `braindump --stop` / `--cancel` | Send / throw away the current recording |
| `braindump --text` | Open the box to type a dump (Enter sends, Esc closes) |
| `braindump --show` / `--quit` | Open the app / exit |
| `braindump --hidden` | Start in the tray without opening the window |

Commands reach the running app over a socket in `$XDG_RUNTIME_DIR`, so key bindings react instantly.

**Sway** (`~/.config/sway/config`):

```
exec braindump --hidden
bindsym --no-repeat $mod+Alt+r exec braindump --press
bindsym --release $mod+Alt+r exec braindump --release
bindsym $mod+Alt+t exec braindump --text
for_window [title="^braindump · "] floating enable, sticky enable, move position center
no_focus [title="^braindump · recording$"]
```

`--no-repeat` matters: without it a held key keeps re-sending the press. On desktops that only run a command on key press (GNOME, KDE custom shortcuts), bind `braindump --record` instead (tap to start, tap to send).

## Settings in the app

- **AI language**: same as your input, or always Portuguese / English / Spanish. It also sets the UI language.
- **Gemini model**: any model id. "Load available models" lists what your key can use, so a discontinued model is easy to replace. The default is `gemini-flash-latest`.
- **Gemini API key**: required. Each user pastes their own free key from [Google AI Studio](https://aistudio.google.com/apikey); there is no shared server key.

## Local development with a local Supabase

```bash
npx supabase start                 # runs Postgres/Auth/Storage in Docker and applies migrations
npx supabase functions serve       # add your Gemini key in the app's Settings
```

Point `.env` at `http://127.0.0.1:54321` with the anon key printed by `supabase start`.
