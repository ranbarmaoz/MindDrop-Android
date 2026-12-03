# MindDrop Android — native alarm prototype

## Status
This is the complete Android **source project**, not a compiled APK. The Hebrew date parser has passed its Node.js tests. Java/Android compilation, installation and real-device alarm tests are still pending. The app is an independent local Android application; it does not connect to or change the previous hosted MindDrop website, calendar or third-party notification service.

## Design
- Hebrew RTL conversational capture, optional Android speech recognition, visual overview and chronological timeline. 
- Three priority levels and editable categories; contexts filter the view only. An explicitly scheduled alarm remains scheduled regardless of work/home/Shabbat filters.
- Offline, rule-based Hebrew date and time interpretation, not a general-purpose language model. Relative minutes/hours use the device clock; days/weeks/months/years ask for a time when absent. "לא משנה" selects noon on the relevant date. Unrecognized or ambiguous phrasing may require correction.
- Device-only task persistence. No account or cloud sync. Speech recognition is delegated to Android and may depend on the installed recognizer or its network access.
- Native AlarmManager.setAlarmClock triggers a foreground alarm service with a looping ringtone, vibration, notification and full-screen alarm activity. Stop, snooze, complete and cancel are available. The app distinguishes stored tasks from scheduled alarms and flags missing permissions.
- Future alarms are restored after reboot once the user unlocks the device. Missed alarms are marked, not retroactively silently rescheduled.

## Build
Requires JDK 17, Gradle 8.9, Android SDK Platform 35 and Build Tools 35.0.0. Android Gradle Plugin 8.7.3. Minimum Android API 27; target API 35.
1. Install tools and configure ANDROID_HOME or open the project in Android Studio.
2. From the project directory run:
   ```sh
   TZ=Asia/Jerusalem node --test tests/parser.test.cjs
   gradle --no-daemon :app:assembleDebug
   ```
3. The debug APK should be generated at `app/build/outputs/apk/debug/app-debug.apk`.
4. A private GitHub repository can run the included GitHub Actions workflow on main or manually to build a downloadable debug APK. The workflow itself has not yet run. Subsequent releases need a stable signing key for reliable updates.

## Real-device acceptance checklist (required before relying on reminders)
1. Install the APK on the intended Android device. Allow notifications, exact alarms, and full-screen alarm notifications; verify alarm volume and device-specific background restrictions.
2. Set "תזכיר לי עוד שתי דקות לבדוק את הצלצול". Confirm that the app displays the scheduled state and exact date/time.
3. Leave the app, lock the phone and test the continuous ringing without reopening the app.
4. Test stop, snooze, cancel, and simultaneous reminders.
5. Test a work task in Shabbat mode; the alarm should still ring.
6. Test a future reminder following reboot and unlock, and a reminder with exact-alarm permission revoked.
7. Check with silent mode and Do Not Disturb. Android and manufacturer restrictions, alarm volume, force-stop, disabled permissions, device power loss and other settings can prevent delivery or sound. Never claim guaranteed behavior without these tests.

The app provides local Android notifications rather than remote push messages. Core scheduling and storage do not require a server.

## v2 beta
- New Calm Technology interface: light / dark / system, fixed navigation, responsive dialog sizing, compact assistant bubbles.
- The Android parent view handles system overlays and IME insets to measure WebView content correctly.
- Greetings and unrelated text do not create tasks; genuine missing details trigger one question, with explicit undated capture.
- Additional UI smoke tests use Chromium with a simulated native bridge. These are not real-device or alarm tests.
- This beta installs beside the first APK as `com.minddrop.reminder.v2`, preserving original tasks and alarms instead of requiring deletion. Data is local to each installation; migrate manually if needed.
- The initial APK used a one-off CI debug signature. Future v2+ APKs should use a persistent private development signing key, kept outside Git.

## v2.1 beta (account and in-app update integration)
- A fresh dedicated Supabase project uses only its public publishable API key in the Android client. SQL schema is in `backend/schema.sql`; authenticated task rows are scoped to the verified user's ID with RLS, and signed release metadata and APK copies are read-only for authenticated users.
- Email/password account auth validates the confirmed email and keeps refresh/access tokens encrypted using Android Keystore. No password is stored. Email confirmation is required. Default Supabase SMTP only delivers to project team addresses; custom SMTP and email redirect configuration are required before broader distribution. Google login and passwordless login are not configured. The user must finish email verification in their browser then return and sign in.
- Local-first per-account task storage, explicit migration from the old guest store, offline dirty queue, per-task upsert and deletion tombstones. Background alarms do not depend on network. Foreground sync every 30 seconds; account switch/logout pauses outgoing alarms and restores incoming alarms. Concurrent edits use last successful write; chat history and theme remain on the device. No silent cloud import.
- In-app update check, authenticated release download, SHA-256, exact application ID/version and signing certificate validation before invoking the Android installer. The package remains `com.minddrop.reminder.v2`; sign each future release with the same private development key. An Android user must approve package installation. Test this flow on real devices and use a dedicated release storage service for larger APKs.
- Custom confirmation dialog fixes Android WebView JavaScript confirm suppression. Deletion removes the task, cancels the scheduled alarm, syncs a deletion tombstone and is independent of completion.
- Test signup, sign-in, offline/online sync, recovery from expired credentials, import, logout, two-device conflict and APK updates with real accounts and physical Android devices before broad rollout. No real-device verification is implied by compilation or browser smoke tests.

## MindDrop 2.2 - conversation and alarm actions

- Hebrew chat now follows a local collect / clarify / review / confirm state machine. The app saves nothing from chat before affirmative review. Accepts numbered lists (up to 50 items), or an announced number of tasks delivered across messages. A shared date is inherited unless an item specifies a date. Count mismatches, invalid dates and elapsed times require clarification. Each task is separate, even when two share a timestamp. The confirmation summary reports saved tasks and actual scheduling status; failed saves remain in the draft.
- New tasks require a title and user-supplied details; the date and time are required for an alarm. The user can explicitly reuse titles as details, choose noon, or save an undated task with no alarm. Older tasks without details keep their original data. The local parser is rules-based, not a hosted LLM; unfamiliar phrasing can require clarification.
- Alarm screen and expandable notification show title and details. Actions include done, snooze or choose new date/time, stop sound, cancel reminder, and Action Item (editable WhatsApp share draft, new follow-up reminder, mark done, postpone). WhatsApp opens only after confirmation; the recipient and sending are always controlled by the user. Multiple alarms at the same time are queued individually and the next one remains ringing until handled.
- Browser tests mock the native bridge. Android compilation and parser tests do not substitute for physical-phone tests, particularly locked-screen alarms, alarm permissions and WhatsApp handoff.

## MindDrop 3.0 - local AI, conversational UI and action feedback

MindDrop integrates Google LiteRT-LM Android 0.16.1 and the open-weights Gemma 4 E2B model. On-device inference is optional: tap the AI setup button and authorize a one-time 2.59 GB Wi-Fi-only download. The file is downloaded from the pinned official LiteRT Community Hugging Face revision 6e5c4f1e395deb959c494953478fa5cec4b8008f and verified against SHA-256 181938105e0eefd105961417e8da75903eacda102c4fce9ce90f50b97139a63c and 2,588,147,712 bytes. The large model is NOT bundled into the APK. The Android app's CPU inference keeps prompts local, costs no API tokens, and is isolated from reminder scheduling; the existing optional Supabase account sync is separate. No API key or paid service is needed.

The model provides Hebrew conversational replies and structured reminder proposals, not direct side effects. Date/time calculations, numbered lists, explicit confirmation/cancel, and exact alarms remain deterministic. Invalid or unavailable model replies fall back explicitly to the basic parser. The model cannot authorize writes or invent a date/time when the requested expression is absent from the original text. One-time download requires network and free storage; actual latency and Hebrew quality on the Xiaomi 15T Pro require physical-device acceptance tests. ARM64 APK is intended for this user's Android phone.

The conversation screen uses original MindDrop colors, compact message bubbles, timestamps, day dividers, a typing indicator, scrollable history and a multiline composer. Completion is available directly on task cards and timeline, and successful completion/deletion provide separate original audio cues and a prominent visual indicator. Action Item is now an inline alarm-screen panel, not a disappearing dialog; external WhatsApp/follow-up actions respect lock-screen authentication and stop the alarm only when the hand-off succeeds.

Tests: parser and AI adapter use synthetic data, UI smoke uses a mocked native bridge, and Android CI compiles the actual runtime. These do not prove physical-device inference, locked-screen behavior or audio playback.

### 3.1 - Clear your head (ניקוי ראש)
A focused review inside the existing Overview tab, with a shortcut from Timeline. By default it shows overdue and undated open tasks allowed by the selected life context, oldest overdue first. Users may start an all-open session instead. Decisions are completion, confirmed deletion, a new date (with optional exact alarm, checked for scheduling success), or skip. Skipping has no side effects. A progress bar tracks reviewed tasks separately from real changes. Closing the screen retains the in-memory session; the finish summary shows exactly what happened.

The most recent successful completion, confirmed deletion or rescheduling can be undone within five minutes while the app remains open. Native restoration is scoped to the account, rejects stale changes, preserves the task UUID and chat history, and restores the original future alarm only when appropriate. Haptic cues follow Android settings; separate original sounds distinguish deletion and completion. No game currency, background notifications, or automatic deletion. UI and language tests use synthetic data and mocked bridge; device-specific alarm, sound, and model behavior still require real-device verification.

### 3.2 - Fast, interrogative messenger
Routine conversation and time calculations take a 500 ms presentation beat instead of blocking on the on-device model. Fast mode uses the model only for ambiguous or conversational turns, with a 2.2 s deadline; the optional deep mode permits a longer model response and can be switched back to fast. Model performance is hardware-dependent. Replies in all modes use a typing indicator. A draft cannot be committed before category and priority are explicitly supplied, except when the user says to improvise; batch classification supports common values or individual choices. Missing schedules and details still require clarification. Task queries use a read-only, scope-checked snapshot of actual saved tasks. The model may emit validated query filters, never fabricated counts or database commands. Compact original messenger layout retains MindDrop identity and existing navigation.

The chat header includes a persistent, per-account AI on/off switch. Off bypasses all new language-model inference and removes the artificial typing delay, while retaining the local task parser, classification, live task queries, confirmation and alarms. If inference is already in progress, its result is ignored and the local fallback is used without waiting. The native worker may finish in the background.

## 3.3 - alarm delivery reliability
Exact alarms are the central purpose of MindDrop. API 33+ uses USE_EXACT_ALARM; earlier Android 12/12L retains SCHEDULE_EXACT_ALARM. Sound scheduling no longer depends on notification permission, while notifications, full-screen display and alarm stream volume are checked separately. Explicitly acknowledge, snooze, or cancel; opening an Action Item snoozes for five minutes, not falsely completes. A scheduled primary exact alarm is backed by an exact idle-allowed recovery alarm. Recovery validates account, task ID, current time, and timestamp; active playback is not duplicated. Restoring an interrupted ringing task or a recent scheduled alarm re-arms it; older missed tasks remain visible rather than firing indefinitely in retrospect. The native foreground service loops audio and keeps the task in the pending queue until explicit action. A device-local journal shows scheduling, actual receiver delivery, playback startup and failures, without title or details. HyperOS help links directly to OS application settings. Device restrictions, denied notification/fullscreen permissions, audio settings and force-stop can still affect delivery; no guarantee is made until tested on the physical Xiaomi.

### 3.4 floating reminders
- The Android foreground alarm service manages sound independently from the persistent floating reminder card. Grant the **display over other apps** permission in Settings. A readable in-app reminder with title, details and actions is always available while a reminder is active, including when the system overlay is blocked. The locked screen uses the native alarm screen/notification, subject to Android settings.
- Snooze or completion stops the current alarm but keeps a separate, account-scoped acknowledged card until explicitly removed. Cancel removes the alert, not the underlying task. A later alarm supersedes the same task's snoozed card.
- Diagnostics distinguish alarm delivery, sound, overlay attachment/permission errors and acknowledgement. UI smoke tests simulate a foreground alarm and manual dismissal; they do not replace physical Android/HyperOS testing.
- Task-count corrections and follow-ups use current local tasks, with separate completed and open counts.

**Safety**: playback ownership is recorded before the player starts. A process restart may recover a pending card but never repeats its claimed sound. A user can mute all currently pending alarms without completing or deleting tasks. A non-looping short audio clip must be explicitly replayed by a live callback; vibration is finite too. The watchdog silences the queue after 12 seconds without an attached control surface or 120 seconds total, leaving the cards in place. This is a deliberate safety trade-off, and a physical-device test remains necessary because Android can suppress overlay visibility.

### 3.5 emergency quiet mode
A device-local persisted switch is available under the header and in Settings, and can be activated from an active alert. It immediately releases all active audio players/vibrations, removes app notifications and overlays, and cancels scheduled/backup alarms while preserving tasks. Receiver, scheduler, service, retained cards, and feedback all enforce the same quiet flag; overdue events at or before the last resume cutoff never replay. Only future reminder times are rescheduled when quiet mode is disabled. System-level sounds from other apps are unaffected.

### 3.6 - personal categories and safer cleanup
- Cleanup completion and deletion require a separate confirmation; cancellation leaves the task unchanged and the existing undo remains available.
- Emoji categories can be created and deleted (General is protected); any deletion atomically reassigns all open/completed tasks to General, preserving their IDs and alarm runtime.
- Task category transfers modify only category and revision timestamp; they do not invoke the alarm scheduler.
- Category choices and task queries use the active registry. Registry settings are account-scoped on the device. Custom category IDs carried by synced tasks reconstruct the category on another updated device; empty categories and category-deletion preferences are currently device-local.
