# Changelog

This records the application milestones rather than an exhaustive commit list. Versions are beta releases or development milestones; a source milestone does not imply public APK distribution or physical device certification.

## 3.9.7-beta.1 - 2026-12-07
- Quiet mode silences task audio, vibration and feedback without cancelling scheduled task reminders or hiding visual overlays, full-screen reminders or retained cards. Current-queue silence and persistent quiet mode are separately labelled. Resume never replays previously muted sounds.
- Shorten action feedback to three seconds. Preserve the three quiet-mode check-ins.
- Interpret weekday + next (הבא/הבאה) as the occurrence after the nearest weekday, and weekday + coming (הקרוב/הקרובה) as the nearest one, using one deterministic calendar rule across capture and conversation. Show resolved calendar dates before approval and after quick save.

## 3.9.6-beta.1 - 2026-12-07
- While global quiet mode remains active, schedule silent device notifications at one, two and three hours. Each offers explicit resume or keep muted; no automatic unmute, no task content, no backlog flood, and no scheduling after the third checkpoint. Restore on restart/upgrade and cancel on unmute.
- Keep the LTR mindDrop wordmark and set the Android launcher label to mindDrop. Preserve all 3.9.5 bulk category changes.

## 3.9.5-beta.1 - 2026-12-06
- Add bulk category organization from Bird's-eye view: select a subset or all open tasks in a source category, choose a destination, review and commit together, with a five-minute undo window. Stale selections fail without a partial move; alarms and all other fields remain unchanged.
- Isolate the left-to-right mindDrop wordmark and highlight only the capital D. The official name, app ID and installer filename remain unchanged.

## 3.9.4-beta.1 - 2026-12-06
- Share the installed, signed single APK as MindDrop.apk from settings or the launcher shortcut, via a narrowly scoped read-only URI grant. Split installations use the public download link instead. Android's built-in package sharing may still use its internal base.apk name.

## 3.9.3-beta.1 - 2026-12-06
- Four device-local alarm tones with a bounded preview, stopped by quiet mode or a real alarm.
- Clear first-use example and persistent how-it-works help, including alarm reliability, safety and local AI/sync disclosures.
- Share a permanent public installer URL that redirects only to the latest published, signed APK. The underlying update bucket and task data remain private.

## 3.9.2-beta.1 - 2026-12-05
- Introduce the completed four-piece puzzle brand with lavender, mint and a check mark. Apply it to the in-app header, native adaptive launcher icon and repository artwork.
- Preserve the existing application ID, account data, reminders and signed update channel.

## 3.9.1-beta.1 - 2026-12-05
- Retain all 3.9 capture-choice, Hebrew parsing and mandatory-alarm behavior.
- Add a private Storage-backed APK update channel for packages up to 50 MB, with a concise in-app update banner, download progress, streaming SHA-256 verification and matching application ID, version and signing certificate enforcement.
- Keep the legacy Base64 release table unchanged so older clients never see unsupported packages. One manual bootstrap installation is required. On-device validation of the new channel remains necessary.

## 3.9-beta.1 - 2026-12-05
- Recognize scheduled tasks and task lists without a trigger phrase. Always offer quick save or detailed classification before writing.
- Quick save defaults to Other and Important/not urgent. Both capture paths require a future alarm. Missing hours default to noon or the next available hour today; elapsed implicit times propose tomorrow, while explicitly elapsed dates require editing before save.
- Deterministic parser first, optional local model normalizes ambiguous literal Hebrew date phrases as proposals, never commits.
- Add capture-choice regression tests for the requested examples and both alarm-enabled paths.

## 3.8-beta.1 - 2026-12-05
- Explicit Hebrew command "שמירה מהירה" saves one or up to 50 tasks directly, offline, without AI or approval dialogue.
- Defaults to today, category other (now displayed as אחר), important/non-urgent; missing time means no alarm. Explicit elapsed times retain their date/time but are not armed.
- Flexible numeric and Hebrew date spellings, compact clocks, shared dates and optional explicit per-item metadata. Validate the entire batch before saving; preserve existing drafts and report native write/alarm failures.
- Add parser and composer integration tests and an in-app help example.

## 3.7.2-beta.1 — 2026-12-04
- Fix the confirmed native startup crash on opening the alarm screen/custom reschedule from the floating card: an early system-bar controller lookup could dereference an uninitialized DecorView. Use a dedicated alarm theme instead of requesting the controller during launch.
- Add a source-level regression test for the alarm window initialization invariant. On-device acceptance is still required.

## 3.7.1-beta.1 — 2026-12-04
- Replace nested custom-delay dialogs and spinner with a single native editor, preserve its input through presentation broadcasts, validate exact date/time, and handle action errors without losing the reminder.
- Added local diagnostic events for opening the delay editor and failed controls. Physical-device reproduction is still required to confirm the reported crash is resolved.

## 3.7-beta.1 — 2026-12-04
- Grouped capture proposes categories, priorities and details; edit any item or resolve missing times together before one approval.
- In-flow rotating tips and a compact help launcher with editable examples.
- SOS keyword and task switch, persistent special visual treatment in chat, timeline, alarm screens and notifications; quiet mode remains authoritative.
- Custom rescheduling directly from alarm surfaces: minutes through years, or exact date and time. Stale dialogs cannot change another task.

## 3.6-beta.1 — 2026-12-03
- Custom categories with emoji, task transfers and protected General category.
- Atomic category deletion reassigns tasks without changing dates, status or alarm runtime.
- Category-aware conversation, filtering and live queries.
- Explicit cleanup completion/delete confirmation, with existing recent-action undo.

## 3.5-beta.1
- Persistent emergency quiet mode shared by scheduling, audio, notifications, overlay and feedback.
- Resume reschedules future events only, without replaying old alarms.

## 3.4
- Persistent native floating reminder and in-app fallback; retained acknowledged cards for snooze/completion.
- Playback ownership, visible-surface watchdog, bounded sound/vibration and mute controls.
- Separate open versus completed query counts and follow-up correction.

## 3.3
- Primary exact scheduling and bounded recovery request.
- Scope/timestamp validation, diagnostics journal and device settings access.

## 3.2
- Fast deterministic chat path, optional local AI for ambiguous turns, explicit classification/priority.
- AI on/off switch; validated task-query tool and read-only real-data counts.
- Improved batch declaration and classification flow.

## 3.1
- Guided Clear Your Head (ניקוי ראש) review, progress and finish summary.
- Completion, deletion, rescheduling, skip, undo, feedback sounds and haptic cues.

## 3.0
- Optional verified on-device Gemma via LiteRT-LM, isolated from scheduling.
- Compact messenger layout and inline alarm action panel.

## 2.2
- Confirmed multi-reminder conversation, title/detail validation and expanded reminder controls.
- Independent reminders with the same timestamps; WhatsApp and follow-up handoff.

## 2.1
- Account-scoped local-first storage, Supabase Auth and synchronized task rows.
- Stable signing/update verification and safe deletion confirmation.

## 2.0
- Adaptive Hebrew RTL interface, light/dark/system themes, keyboard-aware layout and safer parsing.

## 1.0
- Initial Android native alarm prototype with local task capture and build automation.

See the [Git history](https://github.com/ranbarmaoz/MindDrop-Android/commits/main/) for exact changes.
