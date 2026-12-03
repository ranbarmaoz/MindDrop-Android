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
