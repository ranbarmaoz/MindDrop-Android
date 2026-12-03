# Architecture and data flow

MindDrop 3.6-beta.1 is a local-first Android application with a bundled WebView frontend, a native scheduling/storage layer, optional local inference and optional account synchronization.

## Boundaries

| Module | Responsibility |
| --- | --- |
| `assets/index.html`, `style.css`, `app.js` | RTL messenger, drafts, overview, timeline, category management, settings, feedback, permission state |
| `parser.js` | Hebrew expressions for dates, times, task content; deterministic time calculations |
| `conversation.js` | Collect, clarify, classify, review and explicit commit for individual/batch tasks |
| `task-query.js` | Validate read-only filters, count/list/summarize real saved tasks |
| `local-ai.js` | Route ambiguous turns, parse structured output, reject invalid model responses; never authorize writes |
| `cleanup.js` | Pure session state/progress for review of overdue and undated tasks |
| `MainActivity.java` | Android WebView/IME, scoped bridge, speech and settings handoffs, undo, orchestration |
| `TaskStore.java`, `CategoryPolicy.java` | Durable account-local preferences, task payloads, dirty revisions, stable category IDs |
| `AlarmScheduler.java`, `AlarmReceiver.java`, `RestoreReceiver.java` | Exact alarm requests, recovery, timestamp/account validation and restoration |
| `AlarmService.java`, `AlarmActivity.java`, `AlarmOverlay.java`, `OverlayStore.java` | Audio, notification, lock-screen and floating controls, acknowledged cards |
| `AlarmPolicy.java`, `AlarmAudioPolicy.java`, `AlarmMute.java`, `AlarmDiagnostics.java` | Timing policy, playback ownership and watchdog, persisted quiet state and diagnostic events |
| `CloudClient.java`, `UpdateProvider.java` | Optional account/session vault, sync and authenticated update validation/installer handoff |
| `LocalAi.kt` | Download integrity, on-device LiteRT-LM model engine |

Paths are relative to `app/src/main/assets/` or `app/src/main/java/com/minddrop/reminder/` as appropriate.

## 1. Capture and commit

```mermaid
stateDiagram-v2
  [*] --> Collect
  Collect --> Clarify: Missing title/details/time
  Clarify --> Classify: Required fields resolved
  Collect --> Classify: Resolved draft
  Classify --> Review: Category and priority supplied
  Review --> Collect: Edit or cancel
  Review --> Commit: Explicit approval
  Commit --> Collect: Report saved rows and alarm state
```

The parser uses the clock and timezone of the device. Relative minutes and hours map to an exact time. A day, month or year without time requests clarification; explicit indifference can choose noon. Undated tasks require the user to accept no alarm. Each item in a batch has its own task ID even at an identical timestamp; missing items, invalid dates, past times or count mismatches are handled in review rather than silently dropped.

Optional local inference can propose structured reminders, clarification, conversational replies or constrained query filters. The adapter validates model output; malformed output and fast-mode deadlines fall back to deterministic behavior. The model cannot save a task or invoke an OS action.

## 2. Task data contract

| Field | Purpose |
| --- | --- |
| `id` | Stable UUID |
| `title`, `details` | User-facing title and expanded text; title 1–1,000 characters, details up to 2,000 for new edits |
| `category` | Built-in ID or a stable self-describing custom ID; `other` is General |
| `priority` | `urgent`, `important`, `low` |
| `dueAt` | Unix epoch milliseconds, or null |
| `remind` | Whether alarm scheduling is requested |
| `status` | `open` or `done` |
| `createdAt`, `updatedAt` | Local creation and modification timestamps |
| `alarmState`, `audioDue`, `audioState` | Device-local runtime state, not part of the cloud payload |

Category moves change category and revision timestamp, not the alarm or task ID. A category deletion atomically moves all matching tasks (including completed ones) to General in a single local preferences write. The General category cannot be deleted. A category registry is account-scoped on the device; custom IDs embedded in synchronized tasks allow another updated client to reconstruct categories. Empty categories and deletion preferences are currently device-local.

## 3. Alarm and presentation lifecycle

```mermaid
sequenceDiagram
    participant Store as TaskStore
    participant Scheduler as AlarmScheduler
    participant OS as Android AlarmManager
    participant Service as AlarmService
    participant UI as Native / in-app control
    Store->>Scheduler: Valid task with alarm
    Scheduler->>OS: Primary exact + recovery request
    OS->>Service: Validated receiver event
    Service->>Store: Persist playback ownership
    Service->>UI: Display title, details and controls
    UI->>Service: Complete / snooze / cancel / quiet
    Service->>Store: Persist state, stop audio
    opt Acknowledged card retained
        UI->>Service: Explicitly dismiss card
    end
```

- Primary scheduling uses Android's exact alarm mechanism and a recovery request. Receivers reject stale account, task or timestamp events. The recovery window for recent missed events is bounded; older missed events remain visible for manual handling.
- Audio ownership is persisted before playback to prevent uncontrolled replay after process restart. The watchdog stops audio after 12 seconds without an attached control surface or 120 seconds total; pending tasks/cards remain available. These limits are intentional safeguards, not notification guarantees.
- On supported devices, the system overlay is available with display-over-other-apps permission; the app also has an in-app presentation and a native lock-screen alarm activity/notification. Snooze and completion can retain an acknowledged card until manually dismissed.
- The quiet switch immediately silences active playback/vibration, removes notification/overlay presentation and cancels pending scheduling; future events are scheduled again on resume. No old due events replay. It does not mute other applications.
- Work, home and Shabbat contexts are view filters, not alarm-suppression policies.

Android, device manufacturer settings, battery/power state, permission revocation, force-stop and audio settings may affect delivery. See the [acceptance checklist](testing-and-release.md).

## 4. Data ownership and sync

```mermaid
flowchart TD
  G["Guest store"] -->|Explicit import| L["Authenticated local store"]
  L --> D["Dirty revision queue / tombstones"]
  D -->|Authenticated upsert| S["Supabase tasks"]
  S -->|Owner-scoped read| L
  A["Encrypted session vault"] --> D
  L --> N["Local alarm scheduling"]
```

Each account has a separate local task store. Signed-out tasks remain in the guest store until explicit import; logout/account switch pauses outgoing alarms and restores eligible incoming alarms. Foreground sync uploads dirty records and deletion tombstones, acknowledges matching revisions and applies remote rows while preserving compatible alarm state. A concurrent edit is last successful write rather than a field-by-field merge. Chat history, theme and some category configuration remain local. Cloud Auth and database RLS are independent of optional local inference.

## 5. Validation boundaries

- Only bundled UI may call the Android bridge; external WebView navigation is blocked.
- Scope changes invalidate pending operations and old account-specific UI state.
- User text is rendered as text rather than injected HTML in task components.
- The session vault uses Android Keystore-backed AES-GCM. Task data remains ordinary app-private local storage, not application-level end-to-end encrypted.
- The authenticated updater validates size, SHA-256, package identifier, greater version and signing certificates before handing off to Android's package installer.

Read [privacy and security](privacy-and-security.md) for data disclosure and operating limitations.
