# Meeting AI — Android app

A small Android shell around the live site (https://meeting-ai-seven.vercel.app) that adds what
a browser tab cannot do: **keep recording and transcribing with the screen off or another app in
front**.

- The WebView loads the live site (`server.url` in `capacitor.config.json`), so web deploys reach
  the app without reinstalling. `www/offline.html` is the bundled fallback when the site can't load.
- A native foreground service (`BackgroundRecorder` plugin) does the recording and the live
  transcription. The web app picks it automatically (`stt-android.js`, engine `android-service`)
  whenever it runs inside the app; browsers are unaffected.
- No API key is ever in the app: the service gets a short-lived secret from
  `POST /api/realtime-token`, exactly like the web.

## How it works

```
page (stt-android.js) ──start/stop/getFinals/listRuns/readRun──▶ BackgroundRecorderPlugin
        ▲   events: final · interim · state · level                     │ intent
        │                                                                ▼
        └──────────── RecorderHub ◀──────────────────────── RecorderService (foreground, type=microphone)
                                                             AudioRecord 24 kHz mono PCM16, 100 ms chunks
                                                              ├─▶ RealtimeTranscriber → wss://api.openai.com/v1/realtime?intent=transcription
                                                              │     (same session.update as stt-cloud.js; server VAD 700 ms)
                                                              └─▶ AacEncoder → bgrec/<meetingId>/run-<t>.m4a (fragmented MP4, AAC 32 kbps)
```

- **Lines survive the background.** Every final is appended to `bgrec/<meetingId>/finals.jsonl`
  with a sequence number *before* the page is told. Transcript lines keep that number (`nseq`);
  whenever the page becomes visible (or sees a gap, or reloads and resumes the meeting) it pulls
  everything after the highest number it has. Nothing is deleted on delivery, so a frozen or
  reloaded WebView cannot lose lines.
- **Right timestamps.** A final carries the wall-clock time its speech started
  (`speech_started.audio_start_ms` mapped back to capture time), not when it reached the page.
- **Reconnects.** Backoff 1–5 s, then every 30 s, and immediately when the network comes back.
  The last 30 s of audio are kept and replayed (at most the last 15 s) from the start of the first
  unfinished utterance, so a Wi-Fi ↔ LTE switch loses (almost) nothing. If tokens are minted but
  the socket keeps failing (a firewall blocking `wss://api.openai.com`), retries slow to every
  2–5 min and reuse a still-unused secret; after three 429s from `/api/realtime-token` it waits
  for the server's `retryAfter`. Sessions are rotated before the server's 60 min limit at a quiet
  moment (`adb logcat -s BgRecorder` logs the `expires_at` each session reports; values under
  20 min are treated as the secret's expiry and ignored). A missing server key is the only fatal
  error.
- **Killed by the OS.** If the phone kills the app mid-meeting (Samsung *sleeping apps*, low
  memory), Android redelivers the start and the same session resumes (lines keep their numbers).
  Where Android refuses that background restart (Android 14+ microphone rules), a
  "녹음이 중단되었습니다" notification asks the owner to open the app; the page also shows a toast
  that part of the meeting may be missing when it notices the service is gone.
- **Recording for diarization.** One file per run (pause/resume = new run). After a pause or at
  the end the page copies the runs into its IndexedDB recording (`audio-recorder.js` parts) and
  deletes them natively; `diarize.js` cuts fragmented MP4 without decoding (`audio-split.js`).
  Sessions left on the device are removed after 14 days.
- Notification: "Meeting AI · 녹음 중" with a running clock (a SystemUI chronometer, re-posted
  only when the connection state changes), tap to open, **종료** to stop (the page then pauses
  the meeting; resume in the app). Partial wake lock while recording.
- **No backups.** `allowBackup="false"` plus `data_extraction_rules.xml` keep transcripts and
  recordings out of Google backup and device-to-device transfers (Smart Switch).

## Build the APK (Windows)

Needs JDK 21 and the Android SDK (platform 36, build-tools 36). Paths below are this machine's.

```sh
export JAVA_HOME=C:/Users/330jk/AppData/Local/dev-tools/jdk-21.0.12.1+1
export ANDROID_HOME=C:/Users/330jk/AppData/Local/Android/Sdk
cd native
npm install                 # Capacitor 8 (only for this folder; the web app has no new deps)
npx cap sync android        # copies www/ + config into the Android project
cd android
./gradlew.bat assembleRelease
# → native/android/app/build/outputs/apk/release/app-release.apk
```

### Signing

The release key is **not** in the repo:

- keystore: `C:/Users/330jk/AppData/Local/dev-tools/meetingai-release.jks` (alias `meetingai`)
- passwords: `C:/Users/330jk/AppData/Local/dev-tools/meetingai-release.txt`

Gradle reads them from `native/android/local.properties` (gitignored):

```properties
sdk.dir=C\:/Users/330jk/AppData/Local/Android/Sdk
release.storeFile=C\:/Users/330jk/AppData/Local/dev-tools/meetingai-release.jks
release.keyAlias=meetingai
release.storePassword=<from meetingai-release.txt>
release.keyPassword=<from meetingai-release.txt>
```

or from env vars `MEETINGAI_STORE_FILE`, `MEETINGAI_STORE_PASSWORD`, `MEETINGAI_KEY_ALIAS`,
`MEETINGAI_KEY_PASSWORD`. Without them `assembleRelease` produces an unsigned APK.
**Back up the .jks and the password file**: an installed app only accepts updates signed with the
same key. Bump `versionCode` in `app/build.gradle` for each APK you hand out.

### Renaming the app

The display name lives in one place: `app_name` in `android/app/src/main/res/values/strings.xml`
(launcher label, notification). Keep `appName` in `capacitor.config.json` in step. Changing
`appId`/`applicationId` makes it a different app (no update path), so leave `com.jkeen.meetingai`.

## Tests

```sh
cd native/android && ./gradlew.bat testDebugUnitTest
```

JVM tests cover the MP4 writer (and torn-file repair), the finals log, run storage and the
audio→wall-clock timeline. Two opt-in checks use real services/files:

- `OPENAI_KEY_FILE=<key file> SPEECH_PCM=<24 kHz PCM16 mono speech>`: streams to the Realtime API,
  drops the socket mid-sentence, and checks each sentence arrives once with the right start time.
- `AAC_ADTS=<ffmpeg -f adts output> FMP4_OUT=<file.m4a>`: remuxes real AAC; check the result with
  `ffprobe` / `ffmpeg -i out.m4a -f null -` and `splitEncodedAudio` from `audio-split.js`.

The web side is covered by `tests/stt-android.test.js` (fake plugin) in the root `npx vitest run`.

## On the phone (first run)

1. Install the APK (allow "install unknown apps" for the browser/file manager you open it with).
2. Start a recording: allow **microphone** and **notifications**.
3. The app asks once to ignore **battery optimization** — allow it. On Samsung also check
   Settings → Battery → Background usage limits → *Never sleeping apps* → add Meeting AI.
4. Lock the screen: the notification keeps counting and lines appear when you come back.

**The app has its own storage.** Its WebView is separate from Chrome, so the first launch looks
like a fresh install: no meeting history, default settings, not signed in. Sign in (cloud sync)
and re-enter settings / personal API keys once in the app. Meetings recorded in Chrome stay in
Chrome and meetings recorded in the app stay in the app — move them with backup/export → import,
or use cloud sync. Nothing is included in Google backup or Smart Switch, so export or sync before
changing phones.

The web changes (`stt-android.js` and friends) must be deployed to Vercel for the app to use the
background service; until then the app behaves like the website.
