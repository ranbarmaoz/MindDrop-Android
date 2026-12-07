<div align="center">
  <img src="docs/assets/minddrop-banner.svg" alt="MindDrop — Less on your mind. More in your life." width="100%">

  # MindDrop

  **A local-first, Hebrew-first Android reminder and task organizer.**

  [Download the latest signed Android APK](https://is.gd/minddrop)

  [![Android CI](https://github.com/ranbarmaoz/MindDrop-Android/actions/workflows/android.yml/badge.svg?branch=main)](https://github.com/ranbarmaoz/MindDrop-Android/actions/workflows/android.yml)
  ![Version](https://img.shields.io/badge/version-3.9.7--beta.1-7864D8)
  ![Android](https://img.shields.io/badge/Android-8.1%2B-3DDC84?logo=android&logoColor=white)
  ![Java](https://img.shields.io/badge/Java-17-ED8B00)
  ![Kotlin](https://img.shields.io/badge/Kotlin-2.3.21-7F52FF?logo=kotlin&logoColor=white)
  ![Local-first](https://img.shields.io/badge/privacy-local%20first-2A9D8F)

  [Features](#features) · [Architecture](#architecture) · [Getting started](#getting-started) · [Testing](#testing) · [Documentation](#documentation) · [מדריך בעברית](docs/user-guide.he.md)
</div>

## Overview

MindDrop turns a quick message into an actionable reminder. Instead of asking users to fill out a form first, it accepts natural Hebrew, clarifies missing information, and offers a choice of quick save with default classification or a detailed review before saving. Recognized reminder requests always include an alarm; absent times receive a proposed default, and elapsed explicit dates require correction. A native Android alarm layer handles scheduled reminders independently of the conversation, with a local task organizer for everything that does not need an alarm.

The project is designed around three principles:

- **Capture first.** Write or dictate an idea in ordinary language; refine it only as much as necessary.
- **Make reminders actionable.** Keep task title, details, timing, category and priority together, with native reminder controls.
- **Keep the user in control.** Explicit confirmation, reversible cleanup, optional inference, private account data and a quiet switch that stops sound and vibration without hiding scheduled task reminders.

## Features

| Area | Capabilities |
| :--- | :--- |
| Conversational capture | Hebrew RTL chat, speech handoff, relative and absolute dates, batches of up to 50 tasks, clarification and review before save, automatic capture with quick-save or classification choice |
| Native reminders | Exact alarm scheduling, recovery path, lock-screen presentation, notifications, sound, snooze and acknowledgement |
| Task organization | Chronological timeline, bird's-eye overview, work/home contexts, three priorities, custom emoji categories and safe category deletion |
| Cleanup | Guided review of overdue or undated tasks; confirmation for completion and deletion; recent-action undo |
| Action items | Editable WhatsApp handoff, follow-up reminder, complete or postpone; sending remains under the user's control |
| Local intelligence | Optional on-device Gemma inference; deterministic fast/offline mode; read-only live task counts and filters |
| Accounts | Optional email/password sign-in, local-first storage, per-account task sync and guest import |
| Accessibility | Light/dark/system themes, RTL layout, keyboard-aware viewport, labelled controls and adaptive dialogs |

> **Beta status:** Earlier Android builds and automated logic/UI tests have passed. Check CI for the current source revision. Physical-device acceptance, especially alarms when locked or under manufacturer battery restrictions, is still required. MindDrop is not an emergency or medical-critical alert system.

## Faster capture (3.7)

- Capture several tasks in one numbered or bulleted list, review proposed categories, priorities and descriptions together, and resolve only missing scheduling information. One explicit approval saves the separate tasks.
- Open the compact chat tips button for copyable command examples. Rotating tips are interface hints, not stored chat messages.
- Include `SOS` in a task to mark it automatically. A distinct badge, subtle animation and native reminder label highlight it. SOS remains visible in quiet mode, without sound or vibration. It does not bypass alarm safety limits or platform permissions.

- Reschedule directly from the alarm: short snooze presets, relative durations (minutes to years), or an exact date and time.

## Architecture

```mermaid
flowchart LR
    U["Hebrew chat / task organizer"] --> P["Deterministic conversation & task queries"]
    U <--> L["Optional local Gemma"]
    L --> P
    P --> R["Review & explicit approval"]
    R --> B["Android WebView bridge"]
    B --> T["Account-scoped TaskStore"]
    T <--> C["Optional Supabase Auth / RLS sync"]
    B --> A["Native AlarmManager"]
    A --> S["Foreground alarm service"]
    S --> V["Lock-screen / floating card / controls"]
    S --> T
    Q["Emergency quiet switch"] --> A
    Q --> S
```

A bundled HTML/CSS/JavaScript interface runs in an Android WebView. Java implements account storage, exact alarms and native device surfaces. Kotlin wraps LiteRT-LM for optional local model inference. The model may return conversational text, validated reminder proposals or read-only query filters; actual task writes and scheduling stay behind deterministic validation and user approval.

Core reminder scheduling, task storage, classification and task queries work without internet. Account sync and the initial optional model download require network access.

See [architecture and data flow](docs/architecture.md) for the component map, input boundaries, data contract and alarm state machine.

## Getting started

### Prerequisites

| Component | Version |
| :--- | :--- |
| Java | JDK 17 |
| Gradle | 8.13 (installed locally; no wrapper currently committed) |
| Android Gradle Plugin | 8.13.2 |
| Kotlin plugin | 2.3.21 |
| Android SDK | compile 36 / target 35 / min 27 |
| Build Tools | 35.0.0 |
| Device ABI | ARM64 (`arm64-v8a`) |
| Node.js | A supported Node.js version with the built-in test runner |

Clone and build:

```bash
git clone https://github.com/ranbarmaoz/MindDrop-Android.git
cd MindDrop-Android

# Configure ANDROID_HOME (or open the project in Android Studio).
TZ=Asia/Jerusalem node --test tests/*.test.cjs
gradle --no-daemon :app:assembleDebug
```

The debug APK is produced at `app/build/outputs/apk/debug/app-debug.apk`. The [Android CI workflow](.github/workflows/android.yml) also builds this APK on pushes to main and manual runs, and retains the output as a workflow artifact.

**Do not install a CI debug APK over an existing signed distribution:** Android requires a matching signing certificate. See [development and deployment](docs/development.md) for prerequisites, private signing and account configuration.

For a separate deployment, configure your own Supabase project using the documented schema and a client publishable key. No server-side secret or production signing key belongs in Git.

### Example workflow

1. Type **תזכיר לי מחר ב-10:00 להשקות את הגינה**.
2. Provide any missing details, category and priority, or explicitly allow the app to choose.
3. Review and approve the proposed reminder.
4. At the scheduled time, acknowledge, snooze or choose an action from the reminder surface.
5. Manage remaining tasks in **ממעוף הציפור** or **ציר הזמן**.

Read the [Hebrew user guide](docs/user-guide.he.md) for setup, permissions and real-device troubleshooting.

## Testing

```bash
# Deterministic parser, model adapter, cleanup and query tools
TZ=Asia/Jerusalem node --test tests/*.test.cjs

# Android-independent alarm scheduling and audio policy
mkdir -p /tmp/minddrop-policy
javac -d /tmp/minddrop-policy \
  app/src/main/java/com/minddrop/reminder/AlarmPolicy.java \
  app/src/main/java/com/minddrop/reminder/AlarmAudioPolicy.java \
  tests/java/AlarmPolicyTest.java
java -cp /tmp/minddrop-policy com.minddrop.reminder.AlarmPolicyTest

# Browser-based mobile UI with simulated native bridge
npm install --no-save --no-package-lock playwright@1.62.1
npx playwright install chromium
TZ=Asia/Jerusalem node tests/ui-smoke.cjs
```

CI compiles the Android runtime, executes policy and language tests, and exercises mobile layouts using a mocked bridge. It does not replace the [physical-device release checklist](docs/testing-and-release.md).

## Documentation

| Document | What it covers |
| :--- | :--- |
| [Architecture](docs/architecture.md) | Component boundaries, task schema, reminder lifecycle, sync and model integration |
| [Developer guide](docs/development.md) | Toolchain, local build, independent backend setup, APK signing |
| [Testing & release](docs/testing-and-release.md) | Automated tests, device acceptance, release checklist and update limitations |
| [Privacy & security](docs/privacy-and-security.md) | Data flows, permissions, access control, known limitations |
| [מדריך למשתמש](docs/user-guide.he.md) | מדריך בעברית להתקנה, יצירת משימות, התראות וניהול קטגוריות |
| [Changelog](CHANGELOG.md) | Milestones and changes by application version |
| [Contributing](CONTRIBUTING.md) · [Security reporting](SECURITY.md) | Development and responsible disclosure |
| [Third-party notices](THIRD_PARTY_NOTICES.md) | Font, model and dependency notices |

## Project layout

```text
MindDrop-Android/
├── app/
│   ├── build.gradle
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── assets/          # Chat, task UI, parser and query modules
│       ├── java/           # Android runtime, storage, alarms, local inference
│       └── res/            # App icon, theme and alarm/feedback audio
├── backend/                # Account-scoped SQL schema and migration
├── tests/                  # Node, JVM policy tests, Playwright
├── docs/                   # Architecture, setup, testing and user guides
└── .github/workflows/      # Android build and UI CI
```

## Roadmap

- Validate alarm delivery and playback behavior on physical Android devices across lock-screen, reboot, battery and permission changes.
- Validate the storage-backed signed upgrade path on physical Android devices.
- Improve cross-device category registry sync and conflict reconciliation.
- Benchmark optional on-device inference and improve Hebrew conversation coverage.
- Review store-distribution requirements, account onboarding and public release readiness.

## Maintainer

**Ran Bar-Maoz** · [@ranbarmaoz](https://github.com/ranbarmaoz)

Source visibility does not by itself grant a software reuse license. A project license has not yet been selected. Third-party components retain their respective terms; see [notices](THIRD_PARTY_NOTICES.md).
